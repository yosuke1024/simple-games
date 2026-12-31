import { expect, it } from 'vitest';
import { start, dailyLevel, hint, removePair, undo } from './index';
import { boardDigestOf } from './challenge';

it('pins the initial daily deal through hint, clear, undo and restore', () => {
  const date = '2026-12-31';
  let s = start(dailyLevel(date), date);
  const id = 'sz1:09c48987';
  expect(boardDigestOf(s)).toBe(id);
  expect(boardDigestOf(start(100, '2027-01-01'))).toBe('sz1:0dbfbd87');
  while (s.status === 'playing') {
    s = removePair(s, ...hint(s)!);
    expect(boardDigestOf(undo(s))).toBe(id);
  }
  expect(boardDigestOf(JSON.parse(JSON.stringify(s)))).toBe(id);
});
