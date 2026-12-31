import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { useCellKeys } from '@/ui/boards/useCellKeys';
import { TileFaceSvg } from '@/ui/cards/TileFaceSvg';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconRetry, IconUndo, IconHint } from '@/ui/components/icons';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useMovePlayback } from '@/ui/useMovePlayback';
import { useShisenSho } from '../../state/GameContext';
import { hint, pathFor, removePair, undo, type Face, type Pair, type Session } from '../../game';
import { ResultOverlay } from '../components/ResultOverlay';

const honors = {
  we: 'shisenShoFaceEast',
  ws: 'shisenShoFaceSouth',
  ww: 'shisenShoFaceWest',
  wn: 'shisenShoFaceNorth',
  dr: 'shisenShoFaceDragonRed',
  dg: 'shisenShoFaceDragonGreen',
  dw: 'shisenShoFaceDragonWhite',
} as const;
export function GameScreen() {
  const { session, commit, goHome, setPaused, begin, active } = useShisenSho();
  const { t } = useSettings();
  const [selected, select] = useState<number | null>(null);
  const [shown, show] = useState<Pair | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const { playback, start, busy } = useMovePlayback<{ before: Session; pair: Pair }>(
    active && !confirmRestart,
  );
  const over = session?.status !== 'playing';
  const grid = useRef<HTMLDivElement>(null);
  const keys = useCellKeys(session?.cols ?? 4);
  useEffect(() => {
    setPaused(confirmRestart);
    return () => setPaused(false);
  }, [confirmRestart, setPaused]);
  const clear = () => {
    select(null);
    show(null);
    setBlocked(false);
  };
  function back() {
    if (!session || busy.current) return;
    if (commit(undo(session))) {
      clear();
      sounds.undo();
    }
  }
  function suggest() {
    if (!session || busy.current) return;
    const pair = hint(session);
    if (!pair) return;
    if (commit({ ...session, hintsUsed: session.hintsUsed + 1 })) {
      clear();
      show(pair);
      grid.current?.querySelectorAll('button')[pair[0]]?.focus({ preventScroll: true });
    }
  }
  useGameKeys(
    (e) => {
      if (isUndoKey(e)) {
        if (!e.repeat) back();
        return true;
      }
      if (e.metaKey || e.altKey || e.ctrlKey) return false;
      if (e.key.toLowerCase() === 'h') {
        if (!e.repeat) suggest();
        return true;
      }
      if (e.key === 'Escape') {
        clear();
        return true;
      }
      return false;
    },
    !over && !confirmRestart && !playback,
  );
  if (!session) return null;
  const s = playback?.before ?? session;
  const { cols, rows, tiles } = s;
  const pair = playback?.pair ?? shown;
  const path = pair ? pathFor(s, ...pair) : null;
  function label(face: Face) {
    if (face in honors) return t(honors[face as keyof typeof honors]);
    return t(
      face[0] === 'o'
        ? 'shisenShoFaceDots'
        : face[0] === 'c'
          ? 'shisenShoFaceCharacters'
          : 'shisenShoFaceBamboo',
      { n: face.slice(1) },
    );
  }
  function choose(i: number) {
    if (busy.current || !s.tiles[i] || over) return;
    setBlocked(false);
    if (selected === i) {
      clear();
      return;
    }
    if (selected === null || s.tiles[selected] !== s.tiles[i]) {
      if (!shown?.includes(i)) show(null);
      select(i);
      sounds.select();
      return;
    }
    const next = removePair(s, selected, i);
    if (next === s) {
      show(null);
      setBlocked(true);
      select(i);
      void haptics.invalid();
      return;
    }
    if (!commit(next)) return;
    start({ before: s, pair: [selected, i] }, 300);
    clear();
    sounds.match();
    void haptics.tap();
    const nextCell = next.tiles.findIndex(Boolean);
    if (nextCell >= 0 && grid.current?.contains(document.activeElement))
      grid.current.querySelectorAll('button')[nextCell]?.focus({ preventScroll: true });
  }
  // Grid spacing and the line share a coordinate space, including the border.
  const ratio = (cols + 0.84) / (rows * 1.22 + 0.84);
  return (
    <div
      className="screen game-screen sg-tabletop sz-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmRestart}>
        <div className="tt-layout" style={{ '--tt-ratio': ratio } as CSSProperties}>
          <header className="game-topbar">
            <button className="icon-btn" type="button" aria-label={t('backHome')} onClick={goHome}>
              <IconBack />
            </button>
            <div className="tt-caption">
              {s.mode === 'daily' ? t('dailyChallenge') : t('modeLevel', { n: s.level })}
              <small role="status">
                {blocked
                  ? t('shisenShoBlocked')
                  : t('shisenShoPairs', { n: tiles.length / 2 - s.history.length })}
              </small>
            </div>
            <button
              className="icon-btn"
              type="button"
              aria-label={t('tryAgain')}
              onClick={() => setConfirmRestart(true)}
            >
              <IconRetry />
            </button>
          </header>
          <div ref={measurePlaySpace} className="tt-stage">
            <div className="tt-board sz-mat" style={{ aspectRatio: ratio }}>
              <div
                ref={grid}
                className="sz-grid"
                role="group"
                aria-label={t('shisenShoName')}
                {...keys}
                style={{
                  inset: 42 / (rows * 1.22 + 0.84) + '% ' + 42 / (cols + 0.84) + '%',
                  gridTemplateColumns: 'repeat(' + cols + ',1fr)',
                  gridTemplateRows: 'repeat(' + rows + ',1fr)',
                }}
              >
                {tiles.map((face, i) =>
                  face ? (
                    <button
                      key={i}
                      type="button"
                      className={
                        'sz-tile' +
                        (selected === i ? ' is-selected' : '') +
                        (pair?.includes(i) ? ' is-hint' : '')
                      }
                      tabIndex={i === (selected ?? tiles.findIndex(Boolean)) ? 0 : -1}
                      aria-label={label(face)}
                      aria-pressed={selected === i}
                      onClick={() => choose(i)}
                    >
                      <TileFaceSvg className="sz-face" face={face} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-hidden="true"
                      tabIndex={-1}
                      className="sz-empty"
                      key={i}
                    />
                  ),
                )}
              </div>
              {path ? (
                <svg
                  className="sz-route"
                  aria-hidden="true"
                  viewBox={'0 0 ' + (cols * 100 + 84) + ' ' + (rows * 122 + 84)}
                >
                  <polyline
                    points={path
                      .map(({ x, y }) =>
                        [
                          Math.max(20, Math.min(cols * 100 + 64, x * 100 + 92)),
                          Math.max(20, Math.min(rows * 122 + 64, y * 122 + 103)),
                        ].join(','),
                      )
                      .join(' ')}
                    stroke={playback ? '#f3ac32' : '#ffd778'}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={playback ? undefined : '15 15'}
                    fill="none"
                  />
                </svg>
              ) : null}
            </div>
          </div>
          <div className="tt-tools">
            <div className="tt-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!session.history.length || !!playback}
                onClick={back}
              >
                <IconUndo />
                {t('undo')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!!playback}
                onClick={suggest}
              >
                <IconHint />
                {t('hint')}
              </button>
            </div>
          </div>
        </div>
      </div>
      <BannerSlot />
      <ResultOverlay session={s} />
      <RestartDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onRetry={() => begin(s.level, s.dailyDate)}
      />
    </div>
  );
}
