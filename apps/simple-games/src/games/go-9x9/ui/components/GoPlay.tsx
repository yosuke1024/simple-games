import { useContext, useEffect, useState } from 'react';
import { BoardHints } from '@/ui/BoardHints';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconUndo } from '@/ui/components/icons';
import { isUndoKey, useGameKeys } from '@/ui/useGameKeys';
import { group, liveTerritory, place, score, PASS, type Side } from '../../game/board';
import { type Frame, MAX_PLIES } from '../../game/session';
import { GoBoard, ScoreTable } from './GoBoard';

interface Props {
  position: Pick<Frame, 'turn' | 'board' | 'blackCaptures' | 'whiteCaptures'>;
  side: Side;
  ply: number;
  last?: number;
  dead: number[];
  count: boolean;
  active: boolean;
  visible?: boolean;
  over?: boolean;
  proposed?: boolean;
  waitingLabel?: string;
  seen?: ReadonlySet<string>;
  ko?: number[];
  onPick: (at: number) => boolean;
  onConfirm: () => void;
  onContinue: () => void;
  onResign: () => void;
  onBack?: () => void;
  onUndo?: () => boolean;
  pause?: (paused: boolean) => void;
}

const empty = new Set<string>();

export function GoPlay({
  position: pos,
  side,
  ply,
  last,
  dead,
  count,
  active,
  visible = true,
  over = false,
  proposed = false,
  waitingLabel,
  seen = empty,
  ko,
  onPick,
  onConfirm,
  onContinue,
  onResign,
  onUndo,
  onBack,
  pause,
}: Props) {
  const { t } = useSettings();
  const [pending, select] = useState<number | null>(null);
  const [notice, warn] = useState<'go9x9Ko' | 'go9x9Suicide' | null>(null);
  const [reading, inspect] = useState<number | null>(null);
  const [confirmResign, ask] = useState(false);
  const solo = !!onBack;
  const canPlay = visible && active && !over;
  useEffect(() => {
    pause?.(confirmResign);
    return () => pause?.(false);
  }, [confirmResign, pause]);
  function clear() {
    select(null);
    warn(null);
    inspect(null);
  }
  function back() {
    if (!count && onUndo?.()) {
      clear();
      sounds.undo();
    }
  }
  useGameKeys(
    (e) => {
      if (isUndoKey(e) && solo) {
        if (!e.repeat) back();
        return true;
      }
      if (e.key === 'Escape' && (pending !== null || reading !== null || notice)) {
        clear();
        return true;
      }
      return false;
    },
    visible && !over && !confirmResign,
  );
  const area = count ? score(pos.board, dead) : undefined;
  const showTerritory = useContext(BoardHints);
  const estimate = showTerritory && !count && !over ? liveTerritory(pos.board) : undefined;
  const chain =
    reading !== null && pos.board[reading] && !count ? group(pos.board, reading) : undefined;
  const preview = pending === null ? null : place(pos.board, pos.turn, pending, seen);
  const taking = preview && typeof preview !== 'string' ? preview.taken : [];
  const inDanger = preview && typeof preview !== 'string' && preview.own.liberties.length === 1;
  function move(at: number) {
    if (!canPlay || confirmResign) return;
    if (count) {
      if (pos.board[at]) onPick(at);
      return;
    }
    if (at !== PASS) {
      if (pos.board[at]) {
        clear();
        if (!chain?.stones.includes(at)) inspect(at);
        return;
      }
      const result = ko?.includes(at) ? 'ko' : place(pos.board, pos.turn, at, seen);
      if (typeof result === 'string') {
        clear();
        if (result !== 'occupied') warn(result === 'ko' ? 'go9x9Ko' : 'go9x9Suicide');
        void haptics.invalid();
        return;
      }
      if (pending !== at) {
        select(at);
        warn(null);
        inspect(null);
        sounds.select();
        return;
      }
    }
    if (onPick(at)) {
      clear();
      if (at !== PASS && taking.length) sounds.match();
      else sounds.select();
      void haptics.tap();
    }
  }
  const hint = notice
    ? t(notice)
    : chain
      ? t('go9x9Liberties', { n: chain.liberties.length })
      : pending !== null
        ? t('go9x9ConfirmPrompt')
        : active && last === PASS
          ? solo
            ? t('go9x9CpuPass')
            : t('go9x9ReviewPass', { side: t(side === 1 ? 'go9x9SideWhite' : 'go9x9SideBlack') })
          : active && ply > 1
            ? t('go9x9Inspect')
            : t('go9x9SideWhite') + ' +7.5';
  const title =
    over && area
      ? `${t('go9x9SideBlack')} ${area.black.points} · ${t('go9x9SideWhite')} ${area.white.points}`
      : count
        ? t('go9x9Count')
        : active
          ? t('go9x9YourTurn')
          : solo
            ? t('go9x9CpuTurn')
            : over
              ? t('go9x9Resigned')
              : (waitingLabel ?? t('go9x9Name'));

  return (
    <>
      <div
        className={'tt-layout' + (count ? ' g9-count' : '')}
        inert={!visible || confirmResign || (over && solo)}
      >
        <header className="game-topbar">
          {onBack && (
            <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={onBack}>
              <IconBack />
            </button>
          )}
          <div className="tt-caption" role="status">
            {title}
            <small className="tt-score">
              <span>{t(side === 1 ? 'go9x9First' : 'go9x9Second')}</span>
              <span className="g9-captures">
                {t('go9x9Captures')}
                <i aria-label={t('go9x9SideBlack')} role="img" className="g9-black" />
                {pos.blackCaptures}
                <i aria-label={t('go9x9SideWhite')} role="img" className="g9-white" />
                {pos.whiteCaptures}
              </span>
            </small>
          </div>
          {!over && (
            <button
              type="button"
              className="btn btn-ghost g9-resign"
              disabled={!canPlay && !solo}
              onClick={() => ask(true)}
            >
              {t('go9x9Resign')}
            </button>
          )}
        </header>
        <div ref={measurePlaySpace} className="tt-stage">
          <GoBoard
            position={pos}
            side={side}
            last={last}
            pending={pending}
            onPick={over ? undefined : move}
            area={area}
            estimate={estimate?.territory}
            dead={dead}
            inspect={chain}
            taking={taking}
          />
        </div>
        <div className="tt-tools">
          {area ? (
            <>
              {!over && (
                <p className="tt-note" role="status">
                  {t(active ? 'go9x9Mark' : 'go9x9Waiting')}
                </p>
              )}
              <ScoreTable area={area} />
              {!over && (
                <div className="tt-actions">
                  {ply < MAX_PLIES && (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={onContinue}
                      disabled={!canPlay}
                    >
                      {t('go9x9Resume')}
                    </button>
                  )}
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={onConfirm}
                    disabled={!canPlay}
                  >
                    {t(solo ? 'go9x9Confirm' : proposed ? 'go9x9Agree' : 'go9x9Propose')}
                  </button>
                </div>
              )}
            </>
          ) : (
            !over && (
              <>
                {estimate && (
                  <div className="g9-estimate">
                    {t('go9x9Estimate')}
                    <span>
                      <i aria-label={t('go9x9SideBlack')} role="img" className="g9-black" />
                      {estimate.black}
                    </span>
                    <span>
                      <i aria-label={t('go9x9SideWhite')} role="img" className="g9-white" />
                      {estimate.white}
                    </span>
                  </div>
                )}
                <p className="tt-note" role="status">
                  {hint}
                  {inDanger || chain?.liberties.length === 1 ? (
                    <strong> · {t('go9x9Atari')}</strong>
                  ) : null}
                  {taking.length ? (
                    <strong>
                      {' '}
                      · {t('go9x9Captures')} {taking.length}
                    </strong>
                  ) : null}
                </p>
                <div className="tt-actions">
                  {solo && (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={back}
                      disabled={!onUndo}
                    >
                      <IconUndo />
                      {t('undo')}
                    </button>
                  )}
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => move(PASS)}
                    disabled={!canPlay}
                  >
                    {t('go9x9Pass')}
                  </button>
                </div>
              </>
            )
          )}
        </div>
      </div>
      <ConfirmDialog
        open={visible && confirmResign}
        title={t('go9x9ResignTitle')}
        confirmLabel={t('go9x9Resign')}
        cancelLabel={t('cancel')}
        onCancel={() => ask(false)}
        onConfirm={() => {
          ask(false);
          onResign();
        }}
      />
    </>
  );
}
