import { useMemo, useState, type PointerEvent, type ReactNode } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { useBoardDrag } from '@/ui/boards/useBoardDrag';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { useGameKeys } from '@/ui/useGameKeys';
import {
  course,
  direction,
  distance,
  simulate,
  type Point,
  type Session,
  type Shot,
  type Aim,
} from '../../game';
import { Green } from './Green';
import { Ball, RollingBall } from './GolfBall';
import { PuttControls } from './PuttControls';

interface BoardProps {
  session: Session;
  disabled: boolean;
  playback: (Aim & { shot: Shot; durationMs: number }) | null;
  animate?: boolean;
  putt: (aim: Aim) => void;
  header: (par: number) => ReactNode;
  marker?: Point;
  note?: string;
}

function suggested(s: Session) {
  return s.strokes === 0 ? -90 : direction(s.ball, course(s.level, s.dailyDate).cup);
}

export function PuttBoard({
  session: s,
  disabled,
  playback,
  animate = true,
  putt,
  header,
  marker,
  note,
}: BoardProps) {
  const { t } = useSettings();
  const hole = useMemo(() => course(s.level, s.dailyDate), [s.level, s.dailyDate]);
  const [charging, setCharging] = useState(false);
  const [adjustment, adjust] = useState<{ strokes: number; angle: number } | null>(null);
  const angle = adjustment?.strokes === s.strokes ? adjustment.angle : suggested(s);
  const setAngle = (value: number) => adjust({ strokes: s.strokes, angle: value });
  const over = s.status === 'won';
  // Touching the course only aims. Lifting a finger here cannot cost a stroke.
  function aim(e: PointerEvent<SVGSVGElement>) {
    if (disabled || charging) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const target = {
      x: ((e.clientX - box.left) * 300) / box.width,
      y: ((e.clientY - box.top) * 400) / box.height,
    };
    if (distance(s.ball, target) > 2) setAngle(direction(s.ball, target));
  }
  const drag = useBoardDrag<SVGSVGElement>(() => !disabled && !charging, aim, aim);
  const turn = (delta: number) => setAngle(angle + delta);
  useGameKeys((e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return false;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      turn((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 10 : 1));
      return true;
    }
    return false;
  }, !disabled && !charging);
  // A short, constant guide shows the direction, not the final distance.
  const path = useMemo(
    () =>
      !disabled
        ? simulate(hole, s.ball, { angle, power: 60 })
            .frames.slice(0, 19)
            .map((p) => p.x + ',' + p.y)
            .join(' ')
        : '',
    [s, hole, angle, disabled],
  );
  return (
    <div className="tt-layout">
      {header(hole.par)}
      <div ref={measurePlaySpace} className="tt-stage">
        <svg
          className="tt-board mg-course"
          viewBox="0 0 300 400"
          role="img"
          aria-label={t(over ? 'miniGolfFinish' : 'miniGolfAdjust')}
          {...drag}
        >
          <Green hole={hole} />
          {marker && (
            <g className="mg-marker" transform={'translate(' + marker.x + ' ' + marker.y + ')'}>
              <circle r="6" fill="#20485d" stroke="white" strokeWidth="1.25" />
              <path d="M-3 0H3M0-3V3" stroke="white" strokeWidth="1.3" />
            </g>
          )}
          {playback && animate ? (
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
          {note ?? (s.water && !playback ? t('miniGolfWater') : t('miniGolfAdjust'))}
        </p>
        {(!over || playback) && (
          <PuttControls
            angle={playback?.angle ?? angle}
            charging={charging}
            setCharging={setCharging}
            disabled={disabled}
            turn={turn}
            putt={(power) => putt({ angle, power })}
            playedPower={playback?.power}
          />
        )}
      </div>
    </div>
  );
}
