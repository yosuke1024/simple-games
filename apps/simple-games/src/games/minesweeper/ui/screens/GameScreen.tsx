/**
 * The Minesweeper game screen (docs/MINESWEEPER_RULES.md §3, §6, §7, §12).
 *
 * No clock on screen (§6): the elapsed time is recorded and shown on the result
 * card and in the statistics, so nothing here pushes the player to hurry. What
 * is on screen is board information — how many mines are still unaccounted for.
 *
 * Two actions, both free and unlimited: flag mode, so a long press is never the
 * only way to plant a flag (§3), and Hint (§7) — the keyboard reaches both too,
 * F (issue #115) and H (issue #93). There is no undo button, because there is
 * no undo (§7) — the retry on the result card is the answer, and it costs
 * nothing.
 */
import { useCallback, useEffect, useState } from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconHint, IconRetry } from '@/ui/components/icons';
import { useBoardReveal } from '@/ui/useBoardReveal';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import '@/ui/boards/logic-board.css';
import { preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { colOf, hasStarted, PRESETS, remainingMines, rowOf, type SafeCell } from '../../game';
import { useMinesweeper } from '../../state/GameContext';
import { MinesBoard } from '../components/MinesBoard';
import { MinesResultOverlay } from '../components/MinesResultOverlay';

/** Long enough to read a full sentence twice, in a second language. */
const TOAST_MS = 5000;
type Notice = 'minesFlagModeNote' | 'minesHintFound' | 'minesHintNone';

export function MinesGameScreen() {
  const {
    session,
    prefs,
    lastResult,
    sessionEpoch,
    tap,
    flag,
    chord,
    takeHint,
    setFlagMode,
    goHome,
    restartCurrent,
    startDifficulty,
    startNewBoard,
  } = useMinesweeper();
  const { t } = useSettings();

  const [hint, setHint] = useState<SafeCell | null>(null);
  const minefield = useBoardReveal(hint, '.mines-cell-hint');
  const [toast, setToast] = useState<Notice | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const toastTimeout = useTransientTimeout();

  // A new board is a clean slate.
  useEffect(() => {
    setHint(null);
    setToast(null);
  }, [sessionEpoch]);

  const showToast = useCallback(
    (message: Notice) => {
      setToast(message);
      // Re-showing restarts the clock; unmount cancels it (useTransientTimeout).
      toastTimeout(() => setToast(null), TOAST_MS);
    },
    [toastTimeout],
  );

  const onOpen = useCallback(
    (index: number) => {
      setHint(null);
      setToast(null);
      if (!tap(index)) return;
      sounds.select();
      void haptics.tap();
    },
    [tap],
  );

  const onFlag = useCallback(
    (index: number) => {
      setHint(null);
      setToast(null);
      if (!flag(index)) return;
      sounds.select();
      void haptics.tap();
    },
    [flag],
  );

  const onChord = useCallback(
    (index: number) => {
      setHint(null);
      setToast(null);
      if (!chord(index)) return;
      sounds.match();
      void haptics.match();
    },
    [chord],
  );

  /** Turning flag mode on says what it changed; turning it off needs no words. */
  const onToggleFlagMode = useCallback(() => {
    const next = !prefs.flagMode;
    setFlagMode(next);
    if (next) showToast('minesFlagModeNote');
    else setToast(null);
  }, [prefs.flagMode, setFlagMode, showToast]);

  const onHint = useCallback(() => {
    const next = takeHint();
    if (next === null) {
      setHint(null);
      setToast(null);
      showToast('minesHintNone');
      return;
    }
    setHint(next);
    sounds.select();
    showToast('minesHintFound');
  }, [showToast, takeHint]);

  /* Keyboard as an adapter over the tap handlers above (issue #93): H asks for
     the hint and F toggles flag mode (issue #115), the same one-shot actions
     the two buttons trigger, so key repeat is ignored for both — a held F
     must not flap the mode on every repeat frame. */
  const onKey = (event: KeyboardEvent): boolean => {
    if (session === null) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key === 'h' || event.key === 'H') {
      if (!event.repeat) onHint();
      return true;
    }
    if (event.key === 'f' || event.key === 'F') {
      if (!event.repeat) onToggleFlagMode();
      return true;
    }
    return false;
  };
  useGameKeys(onKey, session !== null && session.status === 'playing' && !confirmRestart);

  if (!session) return null;

  const finished = session.status !== 'playing';
  const started = hasStarted(session);
  // Mines are placed only after the opening tap. Until then the empty
  // placeholder field cannot tell us the selected difficulty's count.
  const minesLeft = started ? remainingMines(session.board) : PRESETS[session.difficulty].mines;

  return (
    <div className="screen game-screen sg-logic-screen" onKeyDownCapture={preventRepeatActivation}>
      <div className="game-content" inert={finished || confirmRestart}>
        <header className="game-topbar game-notice-bar">
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
            <IconBack />
          </button>
          {toast ? (
            <div className="toast" role="status" aria-atomic="true">
              {t(toast)}
              {hint && toast === 'minesHintFound' ? (
                <span className="visually-hidden">
                  {' '}
                  {t(session.board.flagged[hint.index] ? 'minesCellFlagged' : 'minesCellHidden', {
                    row: rowOf(session.board.field.width, hint.index) + 1,
                    col: colOf(session.board.field.width, hint.index) + 1,
                  })}
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="game-status">
            <span className="game-mode">
              {session.mode === 'daily'
                ? t('modeDaily')
                : t(`minesDifficulty_${session.difficulty}`)}
            </span>
            <span className="mines-counter">
              <span className="mines-counter-glyph" aria-hidden="true">
                ⚑
              </span>
              <span className="visually-hidden">{t('minesMinesLeft')}: </span>
              {minesLeft}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('tryAgain')}
            onClick={() => setConfirmRestart(true)}
          >
            <IconRetry />
          </button>
        </header>

        <div className="mines-board-scroll sg-logic-port" ref={minefield}>
          <MinesBoard
            board={session.board}
            hint={hint}
            flagMode={prefs.flagMode}
            onOpen={onOpen}
            onFlag={onFlag}
            onChord={onChord}
          />
        </div>
        {started ? null : <p className="mines-start-hint sg-logic-note">{t('minesTapToStart')}</p>}

        <div className="action-bar">
          <button
            type="button"
            className="action-btn"
            aria-pressed={prefs.flagMode}
            onClick={onToggleFlagMode}
          >
            <span className="action-icon" aria-hidden="true">
              ⚑
            </span>
            {t('minesFlagMode')}
          </button>
          <button type="button" className="action-btn" onClick={onHint}>
            <span className="action-icon" aria-hidden="true">
              <IconHint />
            </span>
            {t('hint')}
          </button>
        </div>
      </div>
      <BannerSlot />

      <MinesResultOverlay
        session={session}
        lastResult={lastResult}
        onRetry={restartCurrent}
        onNewBoard={() => startDifficulty(session.difficulty)}
        onHome={goHome}
      />

      <RestartDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onRetry={restartCurrent}
        newBoard={
          session.mode === 'difficulty'
            ? { label: t('minesNewBoard'), start: () => startNewBoard(session.difficulty) }
            : undefined
        }
      />
    </div>
  );
}
