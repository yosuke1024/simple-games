import { it, expect } from 'vitest';
import {
  start,
  shoot,
  simulate,
  validBall,
  course,
  dailyLevel,
  powerForHold,
  distance,
  type Hole,
} from './index';
it('sweeps up and down with a reachable peak and no automatic stroke', () => {
  expect([0, 450, 900, 1458, 1800, 1900, 1940, 2840, 3740, 4190].map(powerForHold)).toEqual([
    1, 25, 50, 81, 100, 100, 100, 50, 1, 25,
  ]);
  expect(new Set(Array.from({ length: 3741 }, (_, ms) => powerForHold(ms))).size).toBe(100);
});
it('distinguishes fast crossings from a putt', () => {
  const h = course(1);
  const fast = simulate(h, h.tee, { angle: -90, power: 100 });
  expect(fast.frames.some((p) => p.y < h.cup.y - 11)).toBe(true);
  expect(fast.bounces).toBe(1);
  expect(simulate(h, h.tee, { angle: -90, power: 81 }).sunk).toBe(true);
});
it('returns a wet ball to the point of play with a penalty stroke', () => {
  const s = start(5);
  const { session, shot } = shoot(s, { angle: -90, power: 80 });
  expect(shot.water).toBe(true);
  expect(session.strokes).toBe(2);
  expect(session.ball).toEqual(s.ball);
  expect(s.strokes).toBe(0);
});
it('reflects, slows down on sand and bends on a gradient', () => {
  const h = course(1),
    aim = { angle: -90, power: 50 };
  const ordinary = simulate(h, h.tee, aim);
  const sand: Hole = { ...h, patches: [{ kind: 'sand', x: 0, y: 0, w: 300, h: 400 }] };
  expect(simulate(sand, h.tee, aim).end.y).toBeGreaterThan(ordinary.end.y);
  expect(
    simulate({ ...sand, patches: sand.patches.map((p) => ({ ...p, kind: 'east' })) }, h.tee, aim)
      .end.x,
  ).toBeGreaterThan(150);
  const wall = { ...h, walls: [{ x: 10, y: 288, w: 280, h: 15 }] };
  expect(simulate(wall, h.tee, aim).bounces).toBeGreaterThan(0);
  expect(simulate(wall, h.tee, aim).frames.every((p) => p.y >= 309)).toBe(true);
  expect(simulate(h, h.tee, { angle: 0, power: 90 }).bounces).toBeGreaterThan(0);
});
it('builds 365 reproducible dailies with stable physics even when animation is disabled', () => {
  const layouts = new Set<string>();
  for (let n = 0; n < 365; n++) {
    const date = new Date(Date.UTC(2027, 0, n + 1)).toISOString().slice(0, 10);
    const level = dailyLevel(date),
      h = course(level, date);
    layouts.add(JSON.stringify(h));
    const s = start(level, date);
    expect(validBall(s)).toBe(true);
    expect(validBall({ ...s, ball: h.cup })).toBe(true);
    expect(distance(h.tee, h.cup)).toBeGreaterThan(260);
    const aim = { angle: n - 270, power: 97 };
    const shot = simulate(h, h.tee, aim, false);
    const { session } = shoot(s, aim);
    expect(session.ball).toEqual(shot.end);
    expect(validBall(session)).toBe(true);
  }
  expect(layouts.size).toBe(365);
});
