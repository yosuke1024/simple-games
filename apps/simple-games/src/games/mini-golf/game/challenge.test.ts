import { expect, it } from 'vitest';
import { start, dailyLevel, shoot } from './index';
import { boardDigestOf } from './challenge';

it('identifies the shared green independently of strokes, penalties and elapsed time', () => {
  const date = '2026-12-31';
  const s = start(dailyLevel(date), date);
  const id = 'mg1:abca4bbe';
  expect(boardDigestOf(s)).toBe(id);
  const after = shoot(s, { angle: -72, power: 70 }).session;
  expect(boardDigestOf({ ...after, elapsedSeconds: 47, water: true, strokes: 2 })).toBe(id);
  expect(boardDigestOf(start(dailyLevel('2027-01-01'), '2027-01-01'))).toBe('mg1:e9bb9293');
  expect(boardDigestOf({ ...s, level: 1 })).not.toBe(id);
});
