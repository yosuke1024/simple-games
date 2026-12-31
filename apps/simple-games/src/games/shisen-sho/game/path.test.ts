import { it, expect, describe } from 'vitest';
import {
  start,
  hint,
  pathFor,
  route,
  removePair,
  undo,
  LEVELS,
  dailyLevel,
  type Session,
} from './index';
const grid = (...rows: string[]) => ({
  cols: rows[0]!.length,
  rows: rows.length,
  tiles: rows
    .join('')
    .split('')
    .map((c) => c !== '-'),
});

describe('orthogonal connections', () => {
  it('allows straight, corner, double turn and outside paths', () => {
    expect(route(grid('x-x'), 0, 2)).toHaveLength(2);
    expect(route(grid('x-', 'xx'), 0, 3)).toHaveLength(3);
    expect(route(grid('xxx', '---', 'xxx'), 0, 8)).toHaveLength(4);
    expect(route(grid('xxx', 'xxx', 'xxx'), 0, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: -1 },
      { x: 2, y: -1 },
      { x: 2, y: 0 },
    ]);
    expect(route(grid('xxx', 'xxx', 'xxx'), 0, 6)?.[1]!.x).toBe(-1);
  });
  it('never crosses a tile or goes through a third corner', () => {
    expect(route(grid('xxx', 'xxx', 'xxx'), 4, 0)).toBeNull();
    expect(route(grid('xxxxx', 'xx-xx', 'xx--x', 'xxxxx', 'xxxxx'), 6, 18)).toBeNull();
    expect(route(grid('xxx'), 0, 0)).toBeNull();
  });
});
function complete(first: Session) {
  let s = first;
  while (s.status === 'playing') {
    const h = hint(s);
    if (!h) throw Error('Unsolvable ' + s.level);
    const next = removePair(s, ...h);
    if (next === s) throw Error('Rejected pair');
    s = next;
  }
  return s;
}
describe('Shisen-Sho deal', () => {
  it('completes all 100 distinct boards in hint order with exactly two of each face', () => {
    const unique = new Set<string>();
    for (let i = 1; i <= LEVELS; i++) {
      const s = start(i);
      expect(s.initial.every((f) => s.tiles.indexOf(f) !== s.tiles.lastIndexOf(f))).toBe(true);
      expect(new Set(s.initial).size).toBe(s.tiles.length / 2);
      unique.add(s.initial.join(''));
      const end = complete(s);
      expect(end.tiles.every((t) => t === null)).toBe(true);
      expect(hint(end)).toBeNull();
    }
    expect(unique.size).toBe(100);
  });
  it('keeps 365 daily deals solvable, reproducible and distinct', () => {
    const unique = new Set<string>();
    for (let i = 0; i < 365; i++) {
      const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      const s = start(dailyLevel(date), date);
      unique.add(s.initial.join(''));
      expect(start(100, date).initial).toEqual(s.initial);
      expect(complete(s).status).toBe('won');
    }
    expect(unique.size).toBe(365);
  });
  it('never consumes a mismatched pair and undo restores the view exactly', () => {
    const s = start(99);
    const pair = hint(s)!;
    const different = s.tiles.findIndex((f) => f !== s.tiles[pair[0]]);
    expect(removePair(s, pair[0], different)).toBe(s);
    const next = removePair(s, ...pair);
    expect(pathFor(next, ...pair)).toBeNull();
    expect(undo(next)).toEqual(s);
    expect(complete(next).status).toBe('won');
  });
});

it('prioritizes either end of a playable pair, falling back if the selected tile is blocked', () => {
  const s = start(100);
  const fallback = hint(s);
  const seen = new Set<boolean>();
  s.tiles.forEach((face, i) => {
    const mate = s.tiles.findIndex((f, j) => f === face && j !== i);
    const legal = !!pathFor(s, i, mate);
    seen.add(legal);
    expect(hint(s, i)).toEqual(legal ? [i, mate] : fallback);
  });
  expect(seen.size).toBe(2);
});
