import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { useBoardDrag } from '@/ui/boards/useBoardDrag';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconRetry } from '@/ui/components/icons';
import { preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useMovePlayback } from '@/ui/useMovePlayback';
import { course, direction, distance, shoot, simulate, type Session, type Shot } from '../../game';
import { useMiniGolf } from '../../state/GameContext';
import { ResultOverlay } from '../components/ResultOverlay';
import { Green } from '../components/Green';
import { Ball, RollingBall, playbackTime } from '../components/GolfBall';
import { PuttControls } from '../components/PuttControls';

function suggested(s: Session) {
  return s.strokes === 0 ? -90 : direction(s.ball, course(s.level, s.dailyDate).cup);
}

export function GameScreen() {
  const { session, goHome, begin, setPaused, active, commit } = useMiniGolf();
  const { t } = useSettings();
  const [angle, setAngle] = useState(() => suggested(session!));
  const [charging, setCharging] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const { playback, busy, start } = useMovePlayback<{ before: Session; shot: Shot; angle: number }>(
    active && !confirmRestart,
  );
  const s = playback?.before ?? session;
  const over = s?.status !== 'playing';
  const ready = active && !over && !playback;
  const disabled = !ready || confirmRestart;
  const hole = useMemo(
    () => course(session?.level ?? 1, session?.dailyDate),
    [session?.level, session?.dailyDate],
  );
  useEffect(() => {
    setPaused(confirmRestart);
    return () => setPaused(false);
  }, [confirmRestart, setPaused]);

  // Save on release even if the tab closes. Present the win only when the
  // ball has actually dropped, never at the start of the winning stroke.
  const won = useRef(false);
  useEffect(() => {
    if (s?.status !== 'won' || won.current) return;
    won.current = true;
    if (active && !document.hidden) {
      sounds.clear();
      void haptics.clear();
    }
  }, [s?.status, active]);

  function putt(power: number) {
    if (!session || disabled || busy.current) return;
    const { session: next, shot } = shoot(session, { angle, power });
    if (!commit(next)) return;
    start({ before: session, shot, angle }, playbackTime(shot));
    if (busy.current || !shot.sunk) {
      sounds.select();
      void haptics.tap();
    }
    setAngle(suggested(next));
  }

  // Touching the course only aims. Lifting a finger here cannot cost a stroke.
  function aim(e: PointerEvent<SVGSVGElement>) {
    if (!session || disabled || charging || busy.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const target = {
      x: ((e.clientX - box.left) * 300) / box.width,
      y: ((e.clientY - box.top) * 400) / box.height,
    };
    if (distance(session.ball, target) > 2) setAngle(direction(session.ball, target));
  }
  const drag = useBoardDrag<SVGSVGElement>(() => !disabled && !charging, aim, aim);
  const turn = (delta: number) => setAngle((a) => a + delta);
  useGameKeys(
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return false;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        turn((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1));
        return true;
      }
      return false;
    },
    ready && !confirmRestart && !charging,
  );
  // A short, constant guide shows the direction, not the final distance.
  const path = useMemo(
    () =>
      s && !over && !playback
        ? simulate(hole, s.ball, { angle, power: 60 })
            .frames.slice(0, 19)
            .map((p) => p.x + ',' + p.y)
            .join(' ')
        : '',
    [s, hole, angle, over, playback],
  );
  if (!s) return null;
  return (
    <div
      className="screen game-screen sg-tabletop mg-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmRestart}>
        <div className="tt-layout">
          <header className="game-topbar">
            <button className="icon-btn" type="button" aria-label={t('backHome')} onClick={goHome}>
              <IconBack />
            </button>
            <div className="tt-caption">
              {s.mode === 'daily' ? t('dailyChallenge') : t('miniGolfHole', { n: s.level })}
              <small className="tt-score" role="status">
                <span>{t('miniGolfPar', { n: hole.par })}</span>
                <span>{t('miniGolfShots', { n: s.strokes + (playback ? 1 : 0) })}</span>
              </small>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('tryAgain')}
              disabled={!!playback}
              onClick={() => setConfirmRestart(true)}
            >
              <IconRetry />
            </button>
          </header>
          <div ref={measurePlaySpace} className="tt-stage">
            <svg
              className="tt-board mg-course"
              viewBox="0 0 300 400"
              role="img"
              aria-label={t('miniGolfAdjust')}
              {...drag}
            >
              <Green hole={hole} />
              {playback ? (
                <RollingBall shot={playback.shot} durationMs={playback.durationMs} />
              ) : !over ? (
                <g>
                  <g strokeDasharray="1 8" strokeLinecap="round" fill="none">
                    <polyline points={path} stroke="#203c31" opacity=".65" strokeWidth="4" />
                    <polyline points={path} stroke="white" strokeWidth="2.6" />
                  </g>
                  <Ball point={s.ball} />
                </g>
              ) : null}
            </svg>
          </div>
          <div className="tt-tools">
            <p className={'tt-note' + (s.water ? ' mg-water' : '')} role="status">
              {s.water && !playback ? t('miniGolfWater') : t('miniGolfAdjust')}
            </p>
            <PuttControls
              angle={playback?.angle ?? angle}
              charging={charging}
              setCharging={setCharging}
              disabled={disabled}
              turn={turn}
              putt={putt}
            />
          </div>
        </div>
      </div>
      <BannerSlot />
      <ResultOverlay session={s} />
      <RestartDialog
        open={confirmRestart}
        onRetry={() => begin(s.level, s.dailyDate)}
        onClose={() => setConfirmRestart(false)}
      />
    </div>
  );
}
