import { useEffect, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconUndo } from '@/ui/components/icons';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import { useShogi } from '../../state/GameContext';
import { canUndo, current, humanTurn, legalMoves, play, resign, undo, type Move } from '../../game';
import { Piece, ShogiBoard, usePieceName } from '../components/ShogiBoard';
import { ResultOverlay } from '../components/ResultOverlay';

function Promotion({
  kind,
  choose,
  cancel,
}: {
  kind: number;
  choose: (promote: boolean) => void;
  cancel: () => void;
}) {
  const { t } = useSettings();
  const card = useDialogDismiss(cancel);
  return (
    <div className="overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('shogiPromote')}
        ref={card}
        className="dialog sh-promote"
      >
        <div className="sh-flags">
          {[true, false].map((p) => (
            <button
              type="button"
              key={String(p)}
              autoFocus={p}
              className="btn btn-secondary"
              onClick={() => choose(p)}
            >
              <Piece piece={kind + (p ? 8 : 0)} />
              {p ? t('shogiPromote') : t('shogiKeep')}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost" onClick={cancel}>
          {t('cancel')}
        </button>
      </div>
    </div>
  );
}
export function GameScreen() {
  const { session, goHome, commit, setPaused } = useShogi();
  const { t } = useSettings();
  const pieceName = usePieceName();
  const [selected, select] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<Move | null>(null);
  const [confirmResign, ask] = useState(false);
  const over = session?.status !== 'playing';
  useEffect(() => {
    setPaused(confirmResign);
    return () => setPaused(false);
  }, [confirmResign, setPaused]);
  function back() {
    if (session && canUndo(session) && commit(undo(session))) {
      select(null);
      sounds.undo();
    }
  }
  useGameKeys(
    (e) => {
      if (isUndoKey(e)) {
        if (!e.repeat) back();
        return true;
      }
      if (e.key === 'Escape' && selected !== null) {
        select(null);
        return true;
      }
      return false;
    },
    !over && !confirmResign && !promotion,
  );
  if (!session) return null;
  const s = session,
    frame = s.frames[s.frames.length - 1]!,
    position = current(s),
    human = humanTurn(s);
  const moves = selected === null ? [] : legalMoves(position, selected);
  function send(move: Move) {
    setPromotion(null);
    if (!commit(play(s, move))) return;
    select(null);
    if (position.board[move.to]) sounds.match();
    else sounds.select();
    void haptics.tap();
  }
  function choose(square: number) {
    if (over || !human) return;
    if (square === selected) {
      select(null);
      return;
    }
    if (square < 0 || position.board[square]! * position.turn > 0) {
      select(square);
      sounds.select();
      return;
    }
    const picks = moves.filter((m) => m.to === square);
    if (picks.length > 1) {
      setPromotion(picks[0]!);
      return;
    }
    if (picks[0]) send(picks[0]);
    else {
      select(null);
      void haptics.invalid();
    }
  }
  const turn = frame.check
    ? human
      ? t('shogiYourTurnCheck')
      : t('shogiCpuTurnCheck')
    : human
      ? t('shogiYourTurn')
      : t('shogiCpuTurn');
  const selectedPiece =
    selected === null ? 0 : selected < 0 ? -selected : position.board[selected]!;
  return (
    <div
      className="screen game-screen sg-tabletop sh-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmResign || !!promotion}>
        <div className="tt-layout">
          <header className="game-topbar">
            <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
              <IconBack />
            </button>
            <div className="tt-caption" role="status">
              {turn}
              <small>
                {s.config.side === 1 ? t('shogiFirst') : t('shogiSecond')} · {t('movesLabel')}{' '}
                {s.moves.length}
              </small>
            </div>
            <button type="button" className="btn btn-ghost sh-resign" onClick={() => ask(true)}>
              {t('shogiResign')}
            </button>
          </header>
          <div ref={measurePlaySpace} className="tt-stage">
            <ShogiBoard
              frame={frame}
              side={s.config.side}
              last={s.moves[s.moves.length - 1]}
              selected={selected}
              choices={moves}
              onPick={choose}
            />
          </div>
          <div className="tt-tools">
            <div className="tt-actions">
              <div className="sh-piece-label">
                {selectedPiece
                  ? pieceName(selectedPiece)
                  : t(`shogiDifficulty_${s.config.difficulty}`)}
              </div>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={back}
                disabled={!canUndo(s)}
              >
                <IconUndo />
                {t('undo')}
              </button>
            </div>
          </div>
        </div>
      </div>
      <BannerSlot />
      <ConfirmDialog
        open={confirmResign}
        title={t('shogiResignTitle')}
        confirmLabel={t('shogiResign')}
        cancelLabel={t('cancel')}
        onCancel={() => ask(false)}
        onConfirm={() => {
          ask(false);
          commit(resign(s));
        }}
      />
      {promotion ? (
        <Promotion
          kind={Math.abs(position.board[promotion.from]!)}
          choose={(promote) => send({ ...promotion, promote })}
          cancel={() => setPromotion(null)}
        />
      ) : null}
      <ResultOverlay session={s} />
    </div>
  );
}
