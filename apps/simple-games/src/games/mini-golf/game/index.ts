import { course, inside, R, W, H, type Point } from './course';
import { simulate, clamp, type Aim } from './physics';
export * from './course';
export * from './physics';
export type Mode = 'level' | 'daily' | 'practice';
export interface Session {
  mode: Mode;
  round?: import('./round').Round;
  level: number;
  dailyDate: string | null;
  ball: Point;
  strokes: number;
  water: boolean;
  elapsedSeconds: number;
  status: 'playing' | 'won';
}
export function start(level: number, dailyDate: string | null = null): Session {
  return {
    mode: dailyDate ? 'daily' : 'level',
    level,
    dailyDate,
    ball: course(level, dailyDate).tee,
    strokes: 0,
    elapsedSeconds: 0,
    status: 'playing',
    water: false,
  };
}
export function validBall(s: Session) {
  const { x, y } = s.ball;
  if (!(x >= R && y >= R && x <= W - R && y <= H - R)) return false;
  const hole = course(s.level, s.dailyDate);
  if (hole.patches.some((p) => p.kind === 'water' && inside(s.ball, p))) return false;
  return !hole.walls.some(
    (w) => Math.hypot(x - clamp(x, w.x, w.x + w.w), y - clamp(y, w.y, w.y + w.h)) < R - 0.001,
  );
}
export function shoot(s: Session, aim: Aim) {
  const shot = simulate(course(s.level, s.dailyDate), s.ball, aim);
  const session: Session = {
    ...s,
    ball: shot.end,
    strokes: s.strokes + (shot.water ? 2 : 1),
    water: shot.water,
    status: shot.sunk ? 'won' : 'playing',
  };
  return { session, shot };
}
export const resultValue = (s: Session) => s.strokes;
