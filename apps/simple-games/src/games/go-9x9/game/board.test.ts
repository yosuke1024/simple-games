import { describe, expect, it } from 'vitest';
import { chains, emptyBoard, group, keyOf, place, score, liveTerritory, type Board } from './board';
import {
  canUndo,
  confirm,
  current,
  humanTurn,
  mark,
  play,
  resumePlay,
  scoring,
  start,
  undo,
} from './session';
import { choose, cpuTurn } from './cpu';

const initial = () => start({ difficulty: 'normal', side: 1 });
const sequence = (...moves: number[]) => moves.reduce(play, initial());

describe('Nine-line Go', () => {
  it('shares liberties, honours diagonals and captures more than one adjacent string', () => {
    const b = emptyBoard();
    b[0] = b[2] = -1;
    b[3] = b[9] = b[11] = 1;
    expect(chains(b).filter((c) => c.liberties.length === 1)).toHaveLength(2);
    const p = place(b, 1, 1, new Set());
    expect(typeof p).not.toBe('string');
    if (typeof p === 'string') throw Error(p);
    expect(p.taken.sort()).toEqual([0, 2]);
    expect(group(p.board, 1).liberties.sort((a, b) => a - b)).toEqual([0, 2, 10]);
    expect(b[0]).toBe(-1);
  });
  it('rejects suicide, occupation and positional superko after a one-stone capture', () => {
    const b = emptyBoard();
    for (const i of [1, 9, 19]) b[i] = 1;
    for (const i of [10, 2, 12, 20]) b[i] = -1;
    const seen = new Set([keyOf(b)]);
    const p = place(b, 1, 11, seen);
    if (typeof p === 'string') throw Error(p);
    expect(p.taken).toEqual([10]);
    expect(place(p.board, -1, 10, seen)).toBe('ko');
    expect(place(p.board, -1, 0, seen)).toBe('suicide');
    expect(place(b, -1, 9, seen)).toBe('occupied');
    expect(place(b, 1, 81, seen)).toBe('occupied');
    expect(place(p.board, -1, 10, new Set())).toMatchObject({ board: b });
  });
  it('passes are exempt from ko and double pass is reversible until confirmed', () => {
    const s = sequence(20, 60, -1, -1);
    expect(scoring(s)).toBe(true);
    expect(humanTurn(s)).toBe(true);
    expect(play(s, 40)).toBe(s);
    expect(confirm(s).status).toBe('lost');
    expect(undo(s).moves).toEqual([20, 60]);
    expect(play(resumePlay(s), -1).moves).toHaveLength(5);
    expect(scoring(play(resumePlay(s), -1))).toBe(false);
  });
  it('leaves the open board unmarked, even after the last opposing stone is captured', () => {
    for (const moves of [[], [40], [40, -1, 0]]) {
      expect(liveTerritory(current(sequence(...moves)).board)).toEqual({
        territory: emptyBoard(),
        black: 0,
        white: 0,
      });
    }
    const b = current(sequence(9, 0, 1)).board;
    const corner = emptyBoard();
    corner[0] = 1;
    expect(liveTerritory(b)).toEqual({ territory: corner, black: 1, white: 0 });
    // A final count still follows the exact area rules.
    expect(score(b).black.points).toBe(81);
  });

  it('marks enclosed corners and edge strips but never a shared region or a stone', () => {
    const b = emptyBoard();
    for (let row = 0; row < 9; row++) {
      b[row * 9 + 1] = 1;
      b[row * 9 + 7] = -1;
    }
    const before = b.slice();
    const estimate = liveTerritory(b);
    expect(estimate.black).toBe(9);
    expect(estimate.white).toBe(9);
    expect(estimate.territory).toEqual(Array(9).fill([1, 0, 0, 0, 0, 0, 0, 0, -1]).flat());
    expect(b).toEqual(before);
    // One gap connects the entire left strip to the neutral centre.
    b[37] = 0;
    expect(liveTerritory(b)).toMatchObject({ black: 0, white: 9 });
    expect(liveTerritory(b).territory[0]).toBe(0);
  });

  it('scores a shared neutral region, komi and toggled dead groups separately', () => {
    const s = sequence(1, 79, 9, 71, 10, 70, -1, -1);
    const b = current(s).board;
    const points = score(b);
    expect(points.black).toEqual({ stones: 3, territory: 1, points: 4 });
    expect(points.white.points).toBe(11.5);
    expect(points.territory[40]).toBe(0);
    const marked = mark(s, 70);
    expect(marked.dead.sort()).toEqual([70, 71, 79]);
    expect(score(b, marked.dead).black.points).toBe(81);
    expect(mark(marked, 79).dead).toEqual([]);
    expect(confirm(marked).status).toBe('won');
    expect(resumePlay(marked).dead).toEqual([]);
    expect(score(emptyBoard()).black.points).toBe(0);
  });
  it('counts captures and undoes one decision including its answer', () => {
    const s = sequence(9, 0, 1, 40);
    expect(current(s).blackCaptures).toBe(1);
    expect(undo(s)).toEqual(sequence(9, 0));
    const white = cpuTurn(start({ side: -1, difficulty: 'normal' }), () => 0);
    expect(canUndo(white)).toBe(false);
    expect(undo(white)).toBe(white);
  });
  it.each(['easy', 'normal', 'hard'] as const)(
    '%s takes a free group and keeps playing after early passes',
    (difficulty) => {
      const s = { ...sequence(1, 0), config: { side: -1 as const, difficulty } };
      expect(choose(s, () => 0.5)).toBe(9);
      expect(cpuTurn(s, () => 0.5).moves.at(-1)).toBe(9);
      const open = sequence(0, -1, 80, -1);
      expect(choose({ ...open, config: s.config }, () => 0.5)).not.toBe(-1);
      const capture = sequence(1, 0, 80, -1);
      expect(choose({ ...capture, config: s.config }, () => 0.5)).toBe(9);
    },
  );
  it('a complete pair of CPU players reaches scoring without illegal moves or repeat boards', () => {
    let s = initial();
    const boards = new Set<string>();
    while (!scoring(s)) {
      const before = s;
      const at = choose(s, () => 0.5);
      s = play(s, at);
      expect(s).not.toBe(before);
      if (at !== -1) {
        const key = keyOf(current(s).board as Board);
        expect(boards.has(key)).toBe(false);
        boards.add(key);
      }
    }
    expect(s.moves.length).toBeLessThan(200);
  });
});
