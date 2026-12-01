/** Player/rival contact: equal recoil, bounded separation, integer fixed steps. */
import { CAR_LENGTH, CAR_WIDTH, SUB, X_MAX, X_MIN } from './constants';
import { newReport, resolveOverlaps, type MutableCar } from './physics';
import type { Course } from './types';

export interface Recoil {
  readonly x: number;
  readonly r: number;
}

export const NO_RECOIL: Recoil = { x: 0, r: 0 };
/** 0.1 s: 360, 330, …, 30 units per step, then control returns. */
const IMPULSE = 360;
const DECAY = 30;
const GAP = 2 * SUB;

export function isRecoiling(recoil: Recoil): boolean {
  return recoil.x !== 0 || recoil.r !== 0;
}

function decay(value: number): number {
  return value > 0 ? Math.max(0, value - DECAY) : Math.min(0, value + DECAY);
}

/** Applied before the normal step so traffic still resolves the displaced car. */
export function advanceRecoil(car: MutableCar, recoil: Recoil): Recoil {
  if (!isRecoiling(recoil)) return NO_RECOIL;
  car.x = Math.max(X_MIN, Math.min(X_MAX, car.x + recoil.x));
  car.r += recoil.r;
  car.target = car.x;
  return { x: decay(recoil.x), r: decay(recoil.r) };
}

export function racersOverlap(a: MutableCar, b: MutableCar): boolean {
  return Math.abs(a.x - b.x) < CAR_WIDTH && Math.abs(a.r - b.r) < CAR_LENGTH;
}

/**
 * Separate along the shallower overlap, splitting the displacement equally.
 * Road edges give the blocked portion to the other car. Traffic is solid;
 * if it closes the side gap, put the trailing racer behind the leading one.
 * Return equal/opposite impulses; the caller avoids restarting active recoil.
 */
export function separateRacers(
  course: Course,
  a: MutableCar,
  b: MutableCar,
): readonly [Recoil, Recoil] | null {
  if (!racersOverlap(a, b)) return null;
  const dx = a.x - b.x;
  const dr = a.r - b.r;
  const sideways = CAR_WIDTH - Math.abs(dx) <= CAR_LENGTH - Math.abs(dr);
  const direction = (sideways ? dx : dr) > 0 ? 1 : -1;
  const distance = (sideways ? CAR_WIDTH - Math.abs(dx) : CAR_LENGTH - Math.abs(dr)) + GAP;
  const first = Math.floor(distance / 2);
  if (sideways) {
    const left = direction < 0 ? a : b;
    const right = direction < 0 ? b : a;
    left.x -= first;
    right.x += distance - first;
    if (left.x < X_MIN) {
      right.x += X_MIN - left.x;
      left.x = X_MIN;
    }
    if (right.x > X_MAX) {
      left.x -= right.x - X_MAX;
      right.x = X_MAX;
    }
  } else {
    a.r += direction * first;
    b.r -= direction * (distance - first);
  }
  resolveOverlaps(course, a, newReport());
  resolveOverlaps(course, b, newReport());
  if (racersOverlap(a, b)) {
    const rear = a.r <= b.r ? a : b;
    const front = rear === a ? b : a;
    rear.r = front.r - CAR_LENGTH - GAP;
    resolveOverlaps(course, rear, newReport());
  }
  a.target = a.x;
  b.target = b.x;
  const impulse = sideways ? { x: direction * IMPULSE, r: 0 } : { x: 0, r: direction * IMPULSE };
  return [impulse, { x: -impulse.x, r: -impulse.r }];
}
