import type { Session } from './index';
import { course } from './course';
import { hashSeed } from './rng';

// Keep coordinates and obstacle order explicit. Stroke history, cosmetics
// and current ball position cannot change the shared hole.
export function boardDigestOf(s: Session): string {
  const { tee, cup, walls, patches, par } = course(s.level, s.dailyDate);
  const board = JSON.stringify([
    tee.x,
    tee.y,
    cup.x,
    cup.y,
    par,
    walls.map((w) => [w.x, w.y, w.w, w.h]),
    patches.map((p) => [p.kind, p.x, p.y, p.w, p.h]),
  ]);
  return 'mg1:' + hashSeed(board).toString(16).padStart(8, '0');
}
