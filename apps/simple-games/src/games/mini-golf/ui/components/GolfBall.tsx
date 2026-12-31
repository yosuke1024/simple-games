import { useEffect, useMemo, useState } from 'react';
import { clamp, distance, R, type Point, type Shot } from '../../game';

const SETTLE_MS = 270;
export function playbackTime(shot: Shot) {
  // The solver records 60 samples per second. Slow the film down a little,
  // keeping the intervals (and thus the deceleration and bounces) intact.
  const travel = clamp((shot.frames.length - 1) * 23, 300, 3400);
  return travel + (shot.water || shot.sunk ? SETTLE_MS : 0);
}

/** Roll one mark around the ball, without sliding. Rotate in the vertical
 * plane of each displacement, so the mark reverses at a bank. */
function rollingMarks(frames: Point[]) {
  let x = 0,
    y = 0,
    z = 1;
  return frames.map((p, i) => {
    const from = frames[i - 1];
    if (from) {
      const d = distance(p, from);
      if (d > 0) {
        const u = (p.x - from.x) / d,
          v = (p.y - from.y) / d;
        const forward = x * u + y * v;
        const cos = Math.cos(d / R),
          sin = Math.sin(d / R);
        const shift = forward * (cos - 1) + z * sin;
        x += shift * u;
        y += shift * v;
        z = z * cos - forward * sin;
      }
    }
    return { x, y, z };
  });
}

export function Ball({
  point,
  mark,
  size = 1,
}: {
  point: Point;
  mark?: Point & { z: number };
  size?: number;
}) {
  // The same small spot on opposite sides stays visible as the ball turns.
  const side = mark && mark.z < 0 ? -1 : 1;
  return (
    <g
      className="mg-ball"
      transform={'translate(' + point.x + ' ' + point.y + ') scale(' + size + ')'}
    >
      <ellipse cy="3" rx="7.2" ry="5.8" fill="#1d4037" opacity=".42" />
      <circle r="6.6" fill="#fdfdf9" stroke="#253f38" strokeWidth="1.2" />
      <path d="M-4.2 2Q0 7.3 4.2 2" stroke="#c3d3ca" fill="none" strokeWidth="1.85" />
      <circle
        cx={mark ? mark.x * side * 5 : 0}
        cy={mark ? mark.y * side * 5 : 0}
        r={mark ? 1.7 * Math.abs(mark.z) : 1.7}
        fill="#b23c2f"
      />
    </g>
  );
}

export function RollingBall({ shot, durationMs }: { shot: Shot; durationMs: number }) {
  const [elapsed, setElapsed] = useState(0);
  const { frames } = shot;
  const marks = useMemo(() => rollingMarks(frames), [frames]);
  useEffect(() => {
    // Time belongs to this stroke, never to the age of the course SVG.
    const origin = performance.now();
    let id: number;
    const tick = (now: number) => {
      const ms = Math.max(0, now - origin);
      setElapsed(ms);
      if (ms < durationMs) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [durationMs]);

  const travel = durationMs - (shot.water || shot.sunk ? SETTLE_MS : 0);
  const settle = clamp((elapsed - travel) / SETTLE_MS, 0, 1);
  const frame = Math.min(1, elapsed / travel) * (frames.length - 1);
  const i = Math.min(Math.floor(frame), frames.length - 2);
  const lerp = (a: number, b: number) => a + (b - a) * (frame - i);
  const a = frames[i]!,
    b = frames[i + 1]!;
  const m = marks[i]!,
    n = marks[i + 1]!;
  const point = { x: lerp(a.x, b.x), y: lerp(a.y, b.y) };
  const mark = { x: lerp(m.x, n.x), y: lerp(m.y, n.y), z: lerp(m.z, n.z) };
  const trail = frames.slice(Math.max(0, i - 3), i + 1);
  return (
    <g aria-hidden="true">
      {settle === 0 ? (
        <polyline
          points={[...trail, point].map((p) => p.x + ',' + p.y).join(' ')}
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity=".38"
        />
      ) : shot.water ? (
        <circle
          cx={point.x}
          cy={point.y}
          r={6 + 16 * settle}
          stroke="#e6fbff"
          strokeWidth="2"
          fill="none"
          opacity={1 - settle}
        />
      ) : null}
      <Ball point={point} mark={mark} size={1 - settle * settle} />
    </g>
  );
}
