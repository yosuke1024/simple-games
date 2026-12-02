// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CAR_LENGTH, CAR_WIDTH, SUB, X_MIN, X_MAX } from './constants';
import { assembleCourse } from './course';
import { newCar, overlapAt, toMutable } from './physics';
import { createRace, pauseRace, startRace, stepRace, type RaceState } from './race';
import { advanceRecoil, racersOverlap, separateRacers } from './racerContact';
import { COAST } from './types';

const empty = assembleCourse(1, 3, 10_000 * SUB, []);
const car = (x: number, r = 1000) => toMutable(newCar(r * SUB, x * SUB, 300));

function contactScene(): RaceState {
  const state = startRace(createRace(1));
  return {
    ...state,
    step: 1, // Keep the CPU's existing steering decision for this contact.
    player: car(150),
    rivals: state.rivals.map((r, i) => ({
      ...r,
      car: i === 0 ? car(182) : car(260, 1400 + i * 100),
      decision: COAST,
    })),
  };
}

describe('player and CPU recoil', () => {
  it('pushes both sideways with opposite impulses, without mutating the previous race', () => {
    const state = contactScene();
    const next = stepRace(empty, state, COAST);
    expect(next.player.x).toBeLessThan(state.player.x);
    expect(next.rivals[0]!.car.x).toBeGreaterThan(state.rivals[0]!.car.x);
    expect(next.recoil[0]!.x).toBe(-next.recoil[1]!.x);
    expect(next.recoil[0]!.x).toBeLessThan(0);
    expect(racersOverlap(toMutable(next.player), toMutable(next.rivals[0]!.car))).toBe(false);
    expect(state.player.x).toBe(150 * SUB);
    expect(next.player.bumps).toBe(0);
    expect(next.player.hold).toBe(0);
  });

  it('splits front/back contact and keeps recoiling for several frames, then restores steering', () => {
    const a = car(150, 1000);
    const b = car(150, 1056);
    const impulse = separateRacers(empty, a, b)!;
    expect(a.r).toBeLessThan(1000 * SUB);
    expect(b.r).toBeGreaterThan(1056 * SUB);
    expect(impulse[0].r).toBe(-impulse[1].r);
    expect(b.r - a.r).toBeGreaterThan(CAR_LENGTH);
    const separated = a.r;
    let recoil = impulse[0];
    for (let i = 0; i < 12; i++) recoil = advanceRecoil(a, recoil);
    expect(recoil).toEqual({ x: 0, r: 0 });
    expect(a.r).toBeLessThan(separated - 10 * SUB);

    let state = stepRace(empty, contactScene(), COAST);
    for (let i = 0; i < 12; i++) state = stepRace(empty, state, COAST);
    expect(state.recoil[0]).toEqual({ x: 0, r: 0 });
    expect(state.player.lock).toBe(0);
    const steered = stepRace(empty, state, { steerX: X_MIN, brake: 0 });
    expect(steered.player.x).toBeLessThan(state.player.x);
  });

  it('does not restart the same impact every overlapping frame and freezes it when paused', () => {
    const first = stepRace(empty, contactScene(), COAST);
    const second = stepRace(empty, first, COAST);
    expect(Math.abs(second.recoil[0]!.x)).toBeLessThan(Math.abs(first.recoil[0]!.x));
    expect(second.player.lock).toBe(first.player.lock - 1);
    const paused = pauseRace(second);
    expect(stepRace(empty, paused, COAST)).toBe(paused);
  });

  it('does not trap steering in a repeated lock when traffic keeps the same pair together', () => {
    const scene = contactScene();
    const touching = { ...scene, contacts: [true, false, false] };
    const next = stepRace(empty, touching, COAST);
    expect(next.contacts[0]).toBe(true);
    expect(next.player.lock).toBe(0);
    expect(next.rivals[0]!.car.lock).toBe(0);
    expect(next.recoil).toEqual(scene.recoil);
    expect(racersOverlap(toMutable(next.player), toMutable(next.rivals[0]!.car))).toBe(false);
  });

  it.each([
    [33, 65],
    [295, 327],
  ])('keeps both cars inside the road edges at %i / %i', (x, y) => {
    const a = car(x);
    const b = car(y);
    const impulse = separateRacers(empty, a, b)!;
    for (let i = 0; i < 12; i++) {
      advanceRecoil(a, impulse[0]);
      advanceRecoil(b, impulse[1]);
      expect(a.x).toBeGreaterThanOrEqual(X_MIN);
      expect(b.x).toBeLessThanOrEqual(X_MAX);
    }
    expect(b.x - a.x).toBeGreaterThanOrEqual(CAR_WIDTH);
  });

  it('does not collide with a CPU that already finished or with merely touching edges', () => {
    expect(separateRacers(empty, car(150), car(184))).toBeNull();
    const state = contactScene();
    const finished = { ...state, rivals: state.rivals.map((r) => ({ ...r, finish: 1 })) };
    const next = stepRace(empty, finished, COAST);
    expect(next.recoil).toEqual(state.recoil);
    expect(next.rivals.map((r) => r.car)).toEqual(finished.rivals.map((r) => r.car));
  });

  it('resolves a recoil beside a traffic wall without leaving either racer inside traffic', () => {
    const obstacle = {
      kind: 'works' as const,
      left: 180 * SUB,
      right: 230 * SUB,
      rear: 900 * SUB,
      front: 1100 * SUB,
    };
    const course = { ...empty, obstacles: [obstacle] };
    const a = car(130);
    const b = car(162);
    separateRacers(course, a, b);
    expect(overlapAt(course, a.x, a.r)).toBeNull();
    expect(overlapAt(course, b.x, b.r)).toBeNull();
    expect(racersOverlap(a, b)).toBe(false);
  });
});
