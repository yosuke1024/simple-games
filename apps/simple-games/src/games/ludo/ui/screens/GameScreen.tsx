/**
 * The Ludo game screen (docs/LUDO_RULES.md §7, §8, §9, §12).
 *
 * **One tap, not two.** The die decides where a pawn goes, so there is no
 * destination to pick: throw, then tap one of the pawns that lit up and it
 * moves. The board sinks everything else, which is the whole of this game's
 * help — the rules made visible, never a suggestion of which pawn is best
 * (§7). There is no hint, no dice boost, and **no undo**: the faces are fixed
 * by the seed before the match starts, so a take-back would either preview a
 * throw or re-roll it (game/session.ts §6).
 *
 * **The screen resolves no rules.** An automatic pass and a forfeited third
 * six are settled inside the engine before the session comes back (§2.1,
 * §2.6); all that arrives here is `lastRoll.kind`, and all this does with it
 * is say so quietly on the status line, the way Reversi announces a pass. The
 * board is drawn from `session.state` and never from the roll event, which
 * carries no board to be tempted by.
 *
 * The chain of CPU beats belongs to the context, not here (state/GameContext.tsx).
 *
 * The clock is not on screen. Neither is anything that counts down (§8).
 */
import { useCallback, useEffect, useState } from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import '@/ui/boards/side-board.css';
import { useBoardReveal } from '@/ui/useBoardReveal';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconRetry } from '@/ui/components/icons';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import { bySeat, YOU } from '../../game';
import { useLudo } from '../../state/GameContext';
import { LudoBoard } from '../components/LudoBoard';
import { LudoDie } from '../components/LudoDie';
import { LudoPlayers } from '../components/LudoPlayers';
import { LudoResultOverlay } from '../components/LudoResultOverlay';
import { seatLabel } from '../components/seatText';

/** How long a quiet notice — an automatic pass, a third six — stays up. */
const NOTICE_MS = 1800;

export function LudoGameScreen() {
  const { session, stats, movable, canRoll, lastResult, roll, movePawn, goHome, startNewGame } =
    useLudo();
  const { t } = useSettings();
  const noticeTimeout = useTransientTimeout();
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  /** What the last throw resolved to, in words, for a beat. */
  const [notice, setNotice] = useState<string | null>(null);

  const onPawn = useCallback(
    (pawn: 0 | 1 | 2 | 3) => {
      if (movePawn(pawn)) {
        sounds.select();
        void haptics.tap();
      }
    },
    [movePawn],
  );

  const onRoll = useCallback(() => {
    if (roll()) {
      sounds.select();
      void haptics.tap();
    }
  }, [roll]);

  // Every throw is one effect run, and re-renders are not throws: `lastRoll` is
  // a fresh object per throw and the same object across the move that answers
  // it (game/session.ts), so its identity is the throw's identity.
  const lastRoll = session?.lastRoll ?? null;
  const boardArea = useBoardReveal(movable.length ? lastRoll : null, '.ld-pawn-live');
  useEffect(() => {
    if (!lastRoll) return;
    const line =
      lastRoll.kind === 'autoPass'
        ? t('ludoAutoPass')
        : lastRoll.kind === 'thirdSix'
          ? t('ludoThirdSix')
          : null;
    if (line === null) {
      setNotice(null);
      return;
    }
    setNotice(line);
    noticeTimeout(() => setNotice(null), NOTICE_MS);
  }, [lastRoll, noticeTimeout, t]);

  const status = session?.status;
  useEffect(() => {
    if (status === 'won') {
      sounds.clear();
      void haptics.clear();
    } else if (status === 'lost' || status === 'noContest') {
      sounds.gameOver();
      void haptics.invalid();
    }
  }, [status]);

  if (!session) return null;

  const state = session.state;
  const matchOver = session.status !== 'playing';
  const yourTurn = !matchOver && state.turn === YOU;

  // A run of sixes belongs to the seat on turn and resets the moment the turn
  // changes seat (game/types.ts), so a non-zero streak on your throw is
  // exactly "a six bought you this one" (§2.1) — worth saying, because
  // otherwise the extra throw looks like the turn never moved on.
  const throwingAgain = yourTurn && state.die === null && state.sixStreak > 0;

  const turnLine = matchOver
    ? ''
    : yourTurn
      ? state.die === null
        ? throwingAgain
          ? t('ludoRollAgain')
          : t('ludoTurnRoll')
        : t('ludoTurnMove', { die: state.die })
      : t('ludoTurnCpu', { n: state.turn });
  const line = notice ? (canRoll ? `${notice} ${turnLine}` : notice) : turnLine;

  return (
    <div
      className="screen game-screen sg-side-screen ld-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={matchOver || confirmNewGame}>
        <header className="game-topbar ld-topbar">
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
            <IconBack />
          </button>
          {/* Use the space between the two controls for the four standings,
              keeping the board and die together even on short phones. */}
          <LudoPlayers
            pawns={state.pawns}
            names={bySeat((seat) => seatLabel(t, seat))}
            turn={matchOver ? null : state.turn}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={t('newGame')}
            onClick={() => setConfirmNewGame(true)}
          >
            <IconRetry />
          </button>
        </header>

        <div className="ld-body ld-solo">
          <div className="sg-side-stage" ref={boardArea}>
            <LudoBoard
              pawns={state.pawns}
              movable={movable}
              playing={!matchOver && !confirmNewGame}
              activeSeat={matchOver ? undefined : state.turn}
              onPawn={onPawn}
            />
          </div>
          <div className="ld-tray">
            <LudoDie
              face={state.die ?? lastRoll?.die ?? null}
              rollSerial={state.rollIndex}
              canRoll={canRoll}
              onRoll={onRoll}
              activeSeat={matchOver ? undefined : state.turn}
            />
            {/* One line, always present, so the board never jumps: what to do
                now, or — for a beat — what the throw that just happened did. */}
            <p className="ld-line" role="status">
              {line}
            </p>
          </div>
        </div>
      </div>
      <BannerSlot />

      <LudoResultOverlay
        session={session}
        lastResult={lastResult}
        stats={stats}
        onRematch={() => startNewGame(session.difficulty)}
        onHome={goHome}
      />

      <ConfirmDialog
        open={confirmNewGame}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setConfirmNewGame(false)}
        onConfirm={() => {
          setConfirmNewGame(false);
          startNewGame(session.difficulty);
        }}
      />
    </div>
  );
}
