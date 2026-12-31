import { useEffect, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconUndo } from '@/ui/components/icons';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import { legalMoves, type Side, type Move } from '../../game/position';
import type { Frame } from '../../game/session';
import { Piece, ShogiBoard, usePieceName } from './ShogiBoard';
import { PieceGuide } from './PieceGuide';
import { describeMove } from './notation';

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
interface Props {
  frame: Frame;
  side: Side;
  ply: number;
  last?: Move;
  visible?: boolean;
  active: boolean;
  over: boolean;
  caption: string;
  opponent?: string;
  onBack?: () => void;
  onMove: (m: Move) => boolean;
  onResign: () => void;
  onUndo?: () => boolean;
  pause?: (paused: boolean) => void;
}

export function ShogiPlay({
  frame,
  side,
  ply,
  last,
  visible = true,
  active,
  over,
  caption,
  opponent,
  onBack,
  onMove,
  onResign,
  onUndo,
  pause,
}: Props) {
  const position = frame.position;
  const [guide, showGuide] = useState(false);
  const { t } = useSettings();
  const pieceName = usePieceName();
  const [selected, select] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<Move | null>(null);
  const [confirmResign, ask] = useState(false);
  const modal = confirmResign || !!promotion || guide;
  useEffect(() => {
    pause?.(confirmResign || guide);
    return () => pause?.(false);
  }, [confirmResign, guide, pause]);
  function back() {
    if (onUndo?.()) {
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
    visible && !over && !modal,
  );
  const moves = selected === null ? [] : legalMoves(position, selected);
  function send(move: Move) {
    setPromotion(null);
    if (!active || !onMove(move)) return;
    select(null);
    if (position.board[move.to]) sounds.match();
    else sounds.select();
    void haptics.tap();
  }
  function choose(square: number) {
    if (!visible || !active || over || modal) return;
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
  const selectedPiece =
    selected === null ? 0 : selected < 0 ? -selected : position.board[selected]!;
  const blocked = selected !== null && !moves.length;
  const label = selectedPiece
    ? pieceName(selectedPiece)
    : last
      ? describeMove(last, position, pieceName)
      : '';
  return (
    <>
      <div
        className="tt-layout"
        inert={!visible || over || modal}
        onKeyDownCapture={preventRepeatActivation}
      >
        <header className="game-topbar">
          {onBack && (
            <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={onBack}>
              <IconBack />
            </button>
          )}
          <div className="tt-caption" role="status">
            {caption}
            <small>
              {side === 1 ? t('shogiFirst') : t('shogiSecond')} · {t('movesLabel')} {ply}
            </small>
          </div>
          {!over && (
            <button
              type="button"
              className="btn btn-ghost sh-resign"
              disabled={!active && !onBack}
              onClick={() => ask(true)}
            >
              {t('shogiResign')}
            </button>
          )}
        </header>
        <div ref={measurePlaySpace} className="tt-stage">
          <ShogiBoard
            frame={frame}
            side={side}
            last={last}
            selected={selected}
            choices={moves}
            onPick={choose}
            opponent={opponent}
          />
        </div>
        <div className="tt-tools">
          {!over && (
            <div className="tt-actions">
              {onBack && (
                <button
                  className="btn btn-secondary sh-undo"
                  type="button"
                  onClick={back}
                  disabled={!onUndo}
                >
                  <IconUndo />
                  {t('undo')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary sh-guide-open"
                aria-haspopup="dialog"
                onClick={() => showGuide(true)}
              >
                {t('shogiGuide')}
              </button>
            </div>
          )}
          <p className="tt-note sh-piece-label" role="status">
            {label}
            {blocked ? ' · ' + t('shogiBlocked') : ''}
          </p>
        </div>
      </div>
      {visible && guide && <PieceGuide selected={selectedPiece} close={() => showGuide(false)} />}
      <ConfirmDialog
        open={visible && confirmResign}
        title={t('shogiResignTitle')}
        confirmLabel={t('shogiResign')}
        cancelLabel={t('cancel')}
        onCancel={() => ask(false)}
        onConfirm={() => {
          ask(false);
          onResign();
        }}
      />
      {visible && promotion ? (
        <Promotion
          kind={Math.abs(position.board[promotion.from]!)}
          choose={(promote) => send({ ...promotion, promote })}
          cancel={() => setPromotion(null)}
        />
      ) : null}
    </>
  );
}
