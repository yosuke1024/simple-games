import { useEffect, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconUndo } from '@/ui/components/icons';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useGo9x9 } from '../../state/GameContext';
import {
  current,
  humanTurn,
  canUndo,
  undo,
  play,
  scoring,
  confirm,
  mark,
  resumePlay,
  resign,
  place,
  score,
  seenBoards,
  PASS,
  MAX_PLIES,
} from '../../game';
import { GoBoard, ScoreTable } from '../components/GoBoard';
import { ResultOverlay } from '../components/ResultOverlay';

export function GameScreen() {
  const { session, goHome, commit, setPaused } = useGo9x9();
  const { t } = useSettings();
  const [pending, select] = useState<number | null>(null);
  const [notice, warn] = useState<'go9x9Ko' | 'go9x9Suicide' | null>(null);
  const [confirmResign, ask] = useState(false);
  const over = session?.status !== 'playing';
  const count = session ? scoring(session) : false;
  useEffect(() => {
    setPaused(confirmResign);
    return () => setPaused(false);
  }, [confirmResign, setPaused]);
  function clear() {
    select(null);
    warn(null);
  }
  function back() {
    if (session && !count && canUndo(session) && commit(undo(session))) {
      clear();
      sounds.undo();
    }
  }
  useGameKeys((e) => {
    if (isUndoKey(e)) {
      if (!e.repeat) back();
      return true;
    }
    if (e.key === 'Escape' && pending !== null) {
      clear();
      return true;
    }
    return false;
  }, !over && !confirmResign);
  if (!session) return null;
  const s = session,
    pos = current(s),
    human = humanTurn(s);
  const area = count ? score(pos.board, s.dead) : undefined;
  function move(at: number) {
    if (!human || over) return;
    if (count) {
      commit(mark(s, at));
      return;
    }
    if (at !== PASS) {
      const result = place(pos.board, pos.turn, at, seenBoards(s));
      if (typeof result === 'string') {
        clear();
        if (result !== 'occupied') warn(result === 'ko' ? 'go9x9Ko' : 'go9x9Suicide');
        void haptics.invalid();
        return;
      }
      if (pending !== at) {
        select(at);
        warn(null);
        sounds.select();
        return;
      }
    }
    const next = play(s, at);
    if (commit(next)) {
      clear();
      if (current(next).taken.length) sounds.match();
      else sounds.select();
      void haptics.tap();
    }
  }
  const turn = count ? t('go9x9Count') : human ? t('go9x9YourTurn') : t('go9x9CpuTurn');
  const last = s.moves[s.moves.length - 1];
  return (
    <div
      className="screen game-screen sg-tabletop g9-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmResign}>
        <div className={'tt-layout' + (count ? ' g9-count' : '')}>
          <header className="game-topbar">
            <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
              <IconBack />
            </button>
            <div className="tt-caption" role="status">
              {turn}
              <small className="tt-score">
                <span>{s.config.side === 1 ? t('go9x9First') : t('go9x9Second')}</span>
                <span>
                  {t('go9x9Captures')} {s.config.side === 1 ? pos.blackCaptures : pos.whiteCaptures}
                </span>
              </small>
            </div>
            <button type="button" className="btn btn-ghost g9-resign" onClick={() => ask(true)}>
              {t('go9x9Resign')}
            </button>
          </header>
          <div ref={measurePlaySpace} className="tt-stage">
            <GoBoard
              position={pos}
              side={s.config.side}
              last={last}
              pending={pending}
              onPick={move}
              area={area}
              dead={s.dead}
            />
          </div>
          <div className="tt-tools">
            {area ? (
              <>
                <p className="tt-note">{t('go9x9Mark')}</p>
                <ScoreTable area={area} />
                <div className="tt-actions">
                  {s.moves.length < MAX_PLIES ? (
                    <button
                      className="btn btn-secondary"
                      type="button"
                      onClick={() => commit(resumePlay(s))}
                    >
                      {t('go9x9Resume')}
                    </button>
                  ) : null}
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => commit(confirm(s))}
                  >
                    {t('go9x9Confirm')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="tt-note" role="status">
                  {notice
                    ? t(notice)
                    : pending !== null
                      ? t('go9x9ConfirmPrompt')
                      : human && last === PASS
                        ? t('go9x9CpuPass')
                        : t('go9x9SideWhite') + ' +7.5'}
                </p>
                <div className="tt-actions">
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={back}
                    disabled={!canUndo(s)}
                  >
                    <IconUndo />
                    {t('undo')}
                  </button>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => move(PASS)}
                    disabled={!human}
                  >
                    {t('go9x9Pass')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <BannerSlot />
      <ConfirmDialog
        open={confirmResign}
        title={t('go9x9ResignTitle')}
        confirmLabel={t('go9x9Resign')}
        cancelLabel={t('cancel')}
        onCancel={() => ask(false)}
        onConfirm={() => {
          ask(false);
          commit(resign(s));
        }}
      />
      <ResultOverlay session={s} />
    </div>
  );
}
