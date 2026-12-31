import { describe, expect, it } from 'vitest';
import {
  CALL,
  DECK,
  DRAW,
  LIGHTS,
  STOP,
  choose,
  cpuTurn,
  deal,
  humanTurn,
  kind,
  month,
  play,
  points,
  progress,
  start,
  validDeal,
  yaku,
  type Session,
} from './index';
const match = () => start({ rounds: 3 }, 9);
describe('Koi-Koi', () => {
  it('has twelve suits with five lights, nine seeds, ten ribbons and 24 plain cards', () => {
    expect(new Set(DECK.map(month)).size).toBe(12);
    expect(
      ['light', 'seed', 'ribbon', 'plain'].map((k) => DECK.filter((c) => kind(c) === k).length),
    ).toEqual([5, 9, 10, 24]);
    for (let seed = 0; seed < 100; seed++) {
      const d = deal(seed, 1);
      expect(d.hands.every(validDeal) && validDeal(d.table)).toBe(true);
      expect(new Set([...d.hands.flat(), ...d.table, ...d.deck]).size).toBe(48);
    }
  });
  it('awards the highest light combination only', () => {
    expect(points([0, 8, 28])).toBe(5);
    expect(points([0, 8, 40])).toBe(0);
    expect(points([0, 8, 28, 40])).toBe(7);
    expect(points([0, 8, 28, 44])).toBe(8);
    expect(yaku(LIGHTS).map((p) => p.name)).toEqual(['five']);
    expect(points(LIGHTS)).toBe(10);
  });
  it('stacks independent yaku, incremental awards and sake cup in both groups', () => {
    expect(points([8, 28, 32])).toBe(10);
    expect(points([20, 24, 36, 4, 12, 16])).toBe(7);
    expect(points([1, 5, 9, 21, 33, 37])).toBe(12);
    const plain = DECK.filter((c) => kind(c) === 'plain');
    const rows = progress([32, 4, 12, 16, 29, ...plain.slice(0, 9)]);
    expect(rows.filter((r) => r.points).map((r) => r.name)).toEqual(['seeds', 'plain']);
  });
  it('splits a two-match choice before the draw and after it, and cannot pick arbitrary cards', () => {
    const s: Session = { ...match(), hands: [[0, 44], [10]], table: [1, 2, 6, 7], deck: [4] };
    const a = play(s, 0);
    expect(a.phase).toBe('pickHand');
    expect(play(a, 6)).toBe(a);
    const b = play(a, 2);
    expect(b.taken[0]).toEqual([0, 2]);
    expect(b.phase).toBe('draw');
    const c = cpuTurn(b);
    expect(c.phase).toBe('pickDraw');
    expect(c.pending).toBe(4);
    const d = play(c, 6);
    expect(d.table).toEqual([1, 7]);
    expect(d.taken[0]).toEqual([0, 2, 4, 6]);
    expect(d.turn).toBe(1);
    expect(s.hands[0]).toEqual([0, 44]);
  });
  it('takes all three matches, offers stop or koi-koi, and never doubles the score', () => {
    const s: Session = {
      ...match(),
      hands: [[28, 44], [5]],
      table: [29, 30, 31],
      taken: [[0, 8], []],
      deck: [17],
    };
    const a = play(s, 28);
    expect(a.taken[0]).toHaveLength(6);
    const b = play(a, DRAW);
    expect(b.phase).toBe('offer');
    const stop = play(b, STOP);
    expect(stop.scores).toEqual([5, 0]);
    const call = play(b, CALL);
    expect(call.scores).toEqual([0, 0]);
    expect(call.turn).toBe(1);
    expect(call.called[0]).toBe(5);
    expect(play(call, STOP)).toBe(call);
    expect(play({ ...call, turn: 0, phase: 'offer' }, STOP).scores).toEqual([5, 0]);
  });
  it('plays, records and replays complete matches without duplicating or losing a card', () => {
    for (const rounds of [3, 6, 12] as const)
      for (let seed = 0; seed < 12; seed++) {
        let s = start({ rounds }, seed);
        while (s.status === 'playing') {
          const action = choose(s);
          const next = play(s, action);
          if (next === s || next.actions.length > 900) throw Error('stalled at ' + s.phase);
          if (!humanTurn(s) && cpuTurn(s).actions.at(-1) !== action) throw Error('wrong decision');
          const cards = [...next.deck, ...next.table, ...next.taken.flat(), ...next.hands.flat()];
          if (next.pending !== null) cards.push(next.pending);
          if (cards.length !== 48 || new Set(cards).size !== 48) throw Error('bad deck');
          s = next;
        }
        expect(s.results).toHaveLength(rounds);
        expect(s.actions.reduce(play, start(s.config, s.seed))).toEqual(s);
      }
  });
});
