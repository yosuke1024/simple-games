import { CUP, H, R, W, distance, inside, type Point, type Hole, type Rect } from './course';
export interface Aim {
  angle: number;
  power: number;
}
export interface Shot {
  frames: Point[];
  end: Point;
  water: boolean;
  sunk: boolean;
  bounces: number;
}
const DT = 1 / 240;
const SPEED = 540;
const FRICTION = 300;
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
export const direction = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
/** One sweep takes 1.8 s. The brief plateau makes full power attainable.
 * Use the release time, independent of display refresh rate or missed frames. */
export function powerForHold(ms: number): number {
  const rise = 1800;
  const period = 2 * rise + 140;
  const phase = Math.max(0, ms) % period;
  return clamp(Math.round((Math.min(phase, period - phase) * 100) / rise), 1, 100);
}
function reflect(ball: Point, v: Point, nx: number, ny: number, overlap: number) {
  ball.x += nx * overlap;
  ball.y += ny * overlap;
  const dot = v.x * nx + v.y * ny;
  if (dot >= 0) return 0;
  v.x -= 1.82 * dot * nx;
  v.y -= 1.82 * dot * ny;
  return 1;
}
function wall(ball: Point, v: Point, r: Rect) {
  const dx = ball.x - clamp(ball.x, r.x, r.x + r.w),
    dy = ball.y - clamp(ball.y, r.y, r.y + r.h);
  const d2 = dx * dx + dy * dy;
  if (d2 >= R * R || d2 === 0) return 0;
  const d = Math.sqrt(d2);
  return reflect(ball, v, dx / d, dy / d, R - d);
}
/** Fixed steps are at most 2.25 units, less than half a ball radius.
 * Friction is always greater than the slope force. No idle animation. */
export function simulate(hole: Hole, from: Point, aim: Aim, animate = true): Shot {
  const angle = (aim.angle * Math.PI) / 180;
  const speed = (clamp(aim.power, 1, 100) * SPEED) / 100;
  const v = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
  const ball = { ...from },
    frames: Point[] = animate ? [{ ...ball }] : [];
  let water = false,
    sunk = false,
    bounces = 0;
  for (let i = 0; i < 1200; i++) {
    const patch = hole.patches.find((p) => inside(ball, p));
    if (patch) {
      if (patch.kind === 'north') v.y -= 145 * DT;
      if (patch.kind === 'south') v.y += 145 * DT;
      if (patch.kind === 'east') v.x += 145 * DT;
      if (patch.kind === 'west') v.x -= 145 * DT;
    }
    const magnitude = Math.hypot(v.x, v.y);
    const decel = (patch?.kind === 'sand' ? 970 : FRICTION) * DT;
    if (magnitude <= decel) break;
    const factor = 1 - decel / magnitude;
    v.x *= factor;
    v.y *= factor;
    ball.x += v.x * DT;
    ball.y += v.y * DT;
    if (ball.x < R) bounces += reflect(ball, v, 1, 0, R - ball.x);
    if (ball.x > W - R) bounces += reflect(ball, v, -1, 0, ball.x - W + R);
    if (ball.y < R) bounces += reflect(ball, v, 0, 1, R - ball.y);
    if (ball.y > H - R) bounces += reflect(ball, v, 0, -1, ball.y - H + R);
    for (const r of hole.walls) bounces += wall(ball, v, r);
    if (hole.patches.some((p) => p.kind === 'water' && inside(ball, p))) {
      water = true;
      break;
    }
    if (distance(ball, hole.cup) <= CUP && Math.hypot(v.x, v.y) < 175) {
      sunk = true;
      break;
    }
    if (animate && i % 4 === 0) frames.push({ ...ball });
  }
  const end = water ? from : sunk ? hole.cup : ball;
  if (animate) frames.push(water ? ball : end);
  return { frames, end, water, sunk, bounces };
}
