import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { useBoardDrag } from '@/ui/boards/useBoardDrag';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconRetry, IconChevronLeft, IconChevronRight } from '@/ui/components/icons';
import { preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { useMovePlayback } from '@/ui/useMovePlayback';
import {
  clamp,
  course,
  direction,
  distance,
  fromPull,
  shoot,
  simulate,
  type Aim,
  type Point,
  type Session,
  type Shot,
} from '../../game';
import { useMiniGolf } from '../../state/GameContext';
import { ResultOverlay } from '../components/ResultOverlay';
import { Green } from '../components/Green';

function locationOnGreen(event: PointerEvent<SVGSVGElement>): Point {
  const box = event.currentTarget.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) * 300) / box.width,
    y: ((event.clientY - box.top) * 400) / box.height,
  };
}
function suggested(s: Session): Aim {
  const { cup } = course(s.level, s.dailyDate);
  const remaining = distance(s.ball, cup);
  // Face down the fairway on the tee. Select a usable range for short
  // putts, leaving the player to judge the stopping distance.
  return {
    angle: s.strokes === 0 ? -90 : direction(s.ball, cup),
    power: remaining < 45 ? 20 : remaining < 145 ? 40 : 60,
  };
}
export function GameScreen() {
  const { session, goHome, begin, setPaused, active, commit } = useMiniGolf();
  const { t } = useSettings();
  const [aim, setAim] = useState<Aim>(() => suggested(session!));
  const [pull, setPull] = useState<Aim | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const origin = useRef<Point | null>(null);
  const { playback, busy, start } = useMovePlayback<{ before: Session; shot: Shot }>(
    active && !confirmRestart,
  );
  const over = session?.status !== 'playing';
  const hole = useMemo(
    () => course(session?.level ?? 1, session?.dailyDate),
    [session?.level, session?.dailyDate],
  );
  useEffect(() => {
    setPaused(confirmRestart);
    return () => setPaused(false);
  }, [confirmRestart, setPaused]);

  function putt(a: Aim) {
    if (!session || over || busy.current || !active) return;
    const { session: next, shot } = shoot(session, a);
    if (!commit(next)) return;
    sounds.select();
    void haptics.tap();
    start({ before: session, shot }, Math.max(100, ((shot.frames.length - 1) * 1000) / 60));
    setAim(suggested(next));
  }
  const cancel = useCallback(() => {
    origin.current = null;
    setPull(null);
  }, []);
  const drag = useBoardDrag<SVGSVGElement>(
    (e) => {
      if (!session || busy.current || over || !active) return false;
      origin.current = locationOnGreen(e);
    },
    (e) => {
      if (!origin.current) return;
      const end = locationOnGreen(e);
      setPull(distance(origin.current, end) > 7 ? fromPull(origin.current, end) : null);
    },
    (e) => {
      if (!origin.current || !session) return;
      const end = locationOnGreen(e),
        first = origin.current;
      cancel();
      if (distance(first, end) > 7) putt(fromPull(first, end));
      else if (distance(session.ball, end) > 2)
        setAim({ ...aim, angle: direction(session.ball, end) });
    },
    cancel,
  );
  const turn = (delta: number) => setAim((a) => ({ ...a, angle: a.angle + delta }));
  useGameKeys(
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return false;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        turn((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1));
        return true;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        setAim((a) => ({ ...a, power: clamp(a.power + (e.key === 'ArrowUp' ? 1 : -1), 1, 100) }));
        return true;
      }
      if (e.key === 'Escape' && origin.current) {
        cancel();
        return true;
      }
      return false;
    },
    !over && !confirmRestart && !playback,
  );
  if (!session) return null;
  const s = playback?.before ?? session;
  const a = pull ?? aim;
  const path = playback ? [] : simulate(hole, s.ball, a).frames.slice(0, 19);
  const { x, y } = s.ball;
  const degrees = ((Math.round(a.angle + 90) % 360) + 360) % 360;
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
                <span>{t('miniGolfShots', { n: session.strokes })}</span>
              </small>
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
          <div ref={measurePlaySpace} className="tt-stage">
            <svg
              className="tt-board mg-course"
              viewBox="0 0 300 400"
              role="img"
              aria-label={t('miniGolfAdjust')}
              {...drag}
            >
              <Green hole={hole} />
              {!playback ? (
                <g>
                  <polyline
                    points={path.map((p) => p.x + ',' + p.y).join(' ')}
                    stroke="#203c31"
                    opacity=".65"
                    strokeWidth="4"
                    strokeDasharray="1 8"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <polyline
                    points={path.map((p) => p.x + ',' + p.y).join(' ')}
                    stroke="white"
                    strokeWidth="2.6"
                    strokeDasharray="1 8"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r="11"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2"
                    strokeDasharray={a.power * 0.691 + ' 73'}
                    transform={'rotate(-90 ' + x + ' ' + y + ')'}
                  />
                </g>
              ) : null}
              <g
                key={playback ? 'moving' : 'still'}
                transform={playback ? undefined : 'translate(' + x + ' ' + y + ')'}
              >
                {playback ? (
                  <animateTransform
                    attributeName="transform"
                    type="translate"
                    values={playback.shot.frames.map((p) => p.x + ' ' + p.y).join(';')}
                    dur={playback.durationMs + 'ms'}
                    fill="freeze"
                  />
                ) : null}
                <ellipse cy="4" rx="7.2" ry="5.6" fill="#1d4b39" opacity=".44" />
                <circle r="6.6" fill="#f7f8ef" stroke="#364942" strokeWidth="1.25" />
                <path d="M-4 2Q0 6 4 2" stroke="#cfdbd4" fill="none" strokeWidth="1.7" />
              </g>
            </svg>
          </div>
          <div className="tt-tools">
            <p className={'tt-note' + (session.water ? ' mg-water' : '')} role="status">
              {session.water && !playback ? t('miniGolfWater') : t('miniGolfAdjust')}
            </p>
            <label className="mg-strength">
              <span>{t('miniGolfPower')}</span>
              <input
                type="range"
                min="1"
                max="100"
                value={a.power}
                aria-label={t('miniGolfPower')}
                onChange={(e) => setAim({ ...aim, power: Number(e.currentTarget.value) })}
                disabled={!!playback}
              />
              <b>{a.power}%</b>
            </label>
            <div className="mg-controls">
              <div role="group" aria-label={t('miniGolfAim')} className="mg-rotate">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!!playback}
                  aria-label={t('miniGolfAim') + ' −1°'}
                  onClick={() => turn(-1)}
                >
                  <IconChevronLeft />
                </button>
                <b>{degrees}°</b>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!!playback}
                  aria-label={t('miniGolfAim') + ' +1°'}
                  onClick={() => turn(1)}
                >
                  <IconChevronRight />
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!!playback}
                onClick={() => putt(aim)}
              >
                {t('miniGolfHit')}
              </button>
            </div>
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
