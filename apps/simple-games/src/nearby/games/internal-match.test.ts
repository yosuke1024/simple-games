import { describe, expect, it } from 'vitest';
import { CALL, DRAW, NEXT, STOP, matches } from '../../games/koi-koi/game/session';
import type { GameAdapter, Seat } from '../gameTypes';
import { MAX_MESSAGE_BYTES, Session, type Wire } from '../session';
import { adapter as golf, isGolfView } from './mini-golf';
import { adapter as go, isGoView } from './go-9x9';
import { adapter as shogi, isShogiView } from './shogi';
import { adapter as koi, isKoiView } from './koi-koi';

// Exercise the actual session, including proposal, both Ready messages, the
// guest's projected state and the final acknowledgement. No native radio.
function pair(adapter: GameAdapter, seed = 1) {
  const pending: [Seat, Wire][] = [];
  let maxBytes = 0;
  let draws = 0;
  const make = (seat: Seat) =>
    new Session({
      host: seat === 0,
      roomName: 'Table',
      name: seat ? 'Guest' : 'Host',
      nonce: (seat ? 'b' : 'a').repeat(32),
      identity: (seat ? 'd' : 'c').repeat(32),
      adapter,
      random: () => {
        if (seat) throw new Error('Guest must not supply randomness');
        ++draws;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      },
      changed: () => {},
      send(wire) {
        pending.push([seat === 0 ? 1 : 0, wire]);
      },
    });
  const players = [make(0), make(1)] as const;
  function flush() {
    for (let i = 0; pending.length; i++) {
      if (i >= 100) throw new Error('Message loop');
      const [target, wire] = pending.shift()!;
      const json = JSON.stringify(wire);
      maxBytes = Math.max(maxBytes, new TextEncoder().encode(json).length);
      players[target].receive(json);
    }
  }
  const [host, guest] = players;
  host.start();
  guest.start();
  flush();
  host.approve();
  flush();
  function ready() {
    host.proposeGame();
    flush();
    host.ready();
    guest.ready();
    flush();
    expect(host.match?.revision).toBe(0);
    expect(guest.match?.revision).toBe(0);
  }
  ready();
  const view = (seat: Seat) => players[seat].match!.state;
  function act(action: unknown) {
    const turn = adapter.turn(view(0));
    const revision = host.match!.revision;
    expect(players[turn].canAct).toBe(true);
    expect(players[turn ? 0 : 1].canAct).toBe(false);
    players[turn].act(action);
    flush();
    expect(host.match?.revision).toBe(revision + 1);
    expect(guest.match?.revision).toBe(revision + 1);
    expect(host.result).toEqual(guest.result);
    expect(maxBytes).toBeLessThanOrEqual(MAX_MESSAGE_BYTES);
  }
  function checkEnd() {
    expect(host.matchComplete).toBe(true);
    expect(guest.matchComplete).toBe(true);
    expect(host.result?.winner).not.toBeNull();
    expect(host.result).toEqual(guest.result);
    expect(players.every((p) => !p.canAct)).toBe(true);
  }
  return { players, view, act, ready, checkEnd, draws: () => draws };
}

describe('Koi-Koi at a shared table', () => {
  it('exposes only the local hand, keeps both captured piles public and rejects illegal moves', () => {
    const full = koi.create(() => 0.324);
    const a = koi.project(full, 0);
    const b = koi.project(full, 1);
    if (!isKoiView(a) || !isKoiView(b)) throw new Error('Invalid projection');
    expect(a.hand).toHaveLength(8);
    expect(b.hand).toHaveLength(8);
    expect(a.taken).toEqual(b.taken);
    expect(a.hand.some((c) => b.hand.includes(c))).toBe(false);
    for (const field of ['deck', 'hands', 'actions', 'seed', 'opponentHand']) {
      expect(a).not.toHaveProperty(field);
      expect(koi.isView({ ...a, [field]: b.hand })).toBe(false);
    }
    expect(koi.isView({ ...b, pending: a.hand[0] })).toBe(false);
    expect(koi.isView({ ...b, hand: a.table })).toBe(false);
    expect(koi.isView({ ...b, deckCount: 1 })).toBe(false);
    expect(koi.isView({ ...b, taken: [[], [0]] })).toBe(false);
    expect(koi.isView({ ...b, latest: a.hand[0] })).toBe(false);
    expect(koi.apply(full, 1, b.hand[0], Math.random)).toBeNull();
    for (const invalid of [b.hand[0], a.table[0], STOP, NEXT, DRAW, CALL, 48, 0.1, '0', {}]) {
      expect(koi.apply(full, 0, invalid, Math.random)).toBeNull();
    }
    a.hand.length = 0;
    expect(koi.project(full, 0)).toMatchObject({
      hand: expect.arrayContaining([expect.any(Number)]),
    });
  });

  it.each([8, 59, 153])(
    'finishes all three deals, both acknowledgements and a rematch (%s)',
    (seed) => {
      const p = pair(koi, seed);
      const actions: number[] = [];
      for (let step = 0; step < 180 && !p.players[0].matchComplete; step++) {
        const turn = koi.turn(p.view(0));
        const v = p.view(turn);
        const other = p.view(turn ? 0 : 1);
        if (!isKoiView(v) || !isKoiView(other)) throw new Error('Invalid projection');
        expect(v.seat).toBe(turn);
        expect(v.otherCount).toBe(other.hand.length);
        expect(v.hand.some((c) => other.hand.includes(c))).toBe(false);
        expect(v.taken).toEqual(other.taken);
        expect(v.table).toEqual(other.table);
        const a =
          v.phase === 'hand'
            ? (v.hand.find((c) => matches(v.table, c).length > 0) ?? v.hand[0]!)
            : v.phase === 'draw'
              ? DRAW
              : v.phase === 'offer'
                ? v.round === 1
                  ? CALL
                  : STOP
                : v.phase === 'round'
                  ? NEXT
                  : matches(v.table, v.pending!)[0]!;
        p.act(a);
        actions.push(a);
      }
      p.checkEnd();
      expect(actions.filter((a) => a === NEXT)).toHaveLength(4);
      expect(p.draws()).toBeGreaterThanOrEqual(47 * 3);
      p.ready();
      expect(p.players[0].match?.round).toBe(2);
      expect(p.view(1)).toMatchObject({ round: 1, scores: [0, 0], otherCount: 8, deckCount: 24 });
    },
  );
});

describe('Shogi at a shared table', () => {
  const move = (from: number, to: number, promote = false) => ({ from, to, promote });
  it('handles a bishop exchange, promotion, unpromotion in hand, drop and resignation', () => {
    const p = pair(shogi);
    // 7g–7f, 3c–3d, 8h×2b+, 3a×2b.
    p.act(move(56, 47));
    p.act(move(24, 33));
    p.act(move(64, 16, true));
    expect(p.view(1)).toMatchObject({ last: move(64, 16, true) });
    p.act(move(6, 16));
    const state = p.view(0);
    if (!isShogiView(state)) throw new Error('Invalid board');
    expect(state.position.hands[1][6]).toBe(1);
    expect(state.position.hands[-1][6]).toBe(1);
    p.act(move(-6, 40));
    p.act('resign');
    p.checkEnd();
    expect(p.players[1].result?.winner).toBe(0);
    p.ready();
    p.act('resign');
    p.checkEnd();
    expect(p.players[0].result?.winner).toBe(1);
  });
  it('adjudicates the fourth occurrence on the host without sending a log', () => {
    const p = pair(shogi);
    for (let i = 0; i < 3; i++) {
      p.act(move(76, 67));
      p.act(move(4, 13));
      p.act(move(67, 76));
      p.act(move(13, 4));
    }
    p.checkEnd();
    expect(p.view(1)).toMatchObject({ winner: 'draw', reason: 'repetition' });
    expect(p.view(1)).not.toHaveProperty('frames');
    expect(p.view(1)).not.toHaveProperty('moves');
    expect(p.draws()).toBe(0);
  });
  it('rejects out of turn input, illegal drops, bad promotions and incomplete positions', () => {
    const s = shogi.create(Math.random);
    for (const a of [
      move(56, 47, true),
      move(-1, 47),
      move(76, 4),
      move(56, 47.1),
      { ...move(56, 47), seed: 0 },
      'undo',
    ]) {
      expect(shogi.apply(s, 0, a, Math.random)).toBeNull();
    }
    expect(shogi.apply(s, 1, 'resign', Math.random)).toBeNull();
    const view = shogi.project(s, 0);
    if (!isShogiView(view)) throw new Error('Invalid opening');
    expect(isShogiView({ ...view, last: move(56, 47) })).toBe(false);
    view.position.board[4] = 0;
    expect(isShogiView(view)).toBe(false);
    expect(shogi.isView(shogi.project(s, 1))).toBe(true);
  });
});

describe('Go at a shared table', () => {
  it('lets the second player revise dead stones and requires the first to agree again', () => {
    const p = pair(go);
    for (const n of [1, 79, 9, 71, 10, 70, -1, -1]) p.act(n);
    expect(p.view(0)).toMatchObject({ actor: 0, turn: 1, phase: 'count', dead: [] });
    p.act('confirm');
    expect(p.view(1)).toMatchObject({ actor: 1, phase: 'review' });
    p.act(70);
    const v = p.view(0);
    if (!isGoView(v)) throw new Error('Invalid count');
    expect(v.dead.sort()).toEqual([70, 71, 79]);
    expect(isGoView({ ...v, dead: [70] })).toBe(false);
    expect(v.phase).toBe('count');
    p.act('confirm');
    expect(p.players[1].matchComplete).toBe(false);
    p.act('confirm');
    p.checkEnd();
    expect(p.view(0)).toMatchObject({ winner: 0, phase: 'area' });
  });
  it('restores the correct player after disagreement without losing komi or sharing history', () => {
    const p = pair(go);
    for (const a of [40, 39, -1, -1, 39, 'confirm', 'resume']) p.act(a);
    expect(p.view(1)).toMatchObject({ actor: 0, turn: 1, dead: [], phase: 'play' });
    expect(p.view(1)).not.toHaveProperty('frames');
    for (const a of [-1, -1, 'confirm', 'confirm']) p.act(a);
    p.checkEnd();
    expect(p.players[0].result?.winner).toBe(1);
    p.ready();
    p.act(40);
    p.act('resign');
    p.checkEnd();
    expect(p.players[1].result?.winner).toBe(0);
  });
  it('enforces positional superko on the host and makes the recapture visible to the guest UI', () => {
    let s = go.create(Math.random);
    const at = [1, 10, 9, 2, 19, 12, 80, 20, 11];
    for (const i of at) {
      const v = go.project(s, 0);
      s = go.apply(s, go.turn(v), i, Math.random);
      expect(s).not.toBeNull();
    }
    expect(go.project(s, 1)).toMatchObject({ ko: [10], actor: 1, blackCaptures: 1 });
    for (const invalid of [10, 9, 'undo', 'confirm', 'resume', -2, 81, 0.1]) {
      expect(go.apply(s, 1, invalid, Math.random)).toBeNull();
    }
    expect(go.apply(s, 0, 40, Math.random)).toBeNull();
    expect(go.isView({ ...(go.project(s, 1) as object), dead: [1] })).toBe(false);
  });
});

describe('Mini Golf on the same green', () => {
  const ace = { angle: -90, power: 81 };
  it('waits for the whole roll and lets the second player finish a tie', () => {
    const p = pair(golf, 1972);
    const state = p.view(0);
    if (!isGolfView(state)) throw new Error('Golf view');
    expect(state.turn).toBe(0);
    expect(state.players[0].level).toBe(1);
    expect(golf.apply(state, 1, ace, Math.random)).toBeNull();
    expect(golf.apply(state, 0, 'settle', Math.random)).toBeNull();
    for (const seat of [0, 1] as const) {
      p.act(ace);
      const rolling = p.view(0);
      expect(rolling).toEqual(p.view(1));
      expect(golf.turn(rolling)).toBe(seat);
      expect(golf.finished(rolling)).toBe(false);
      expect(golf.apply(rolling, seat, ace, Math.random)).toBeNull();
      expect(golf.apply(rolling, seat ? 0 : 1, 'settle', Math.random)).toBeNull();
      p.act('settle');
    }
    p.checkEnd();
    expect(p.players[1].result).toEqual({ winner: 'draw', scores: [1, 1] });
    expect(golf.apply(p.view(0), 0, ace, Math.random)).toBeNull();
  });

  it('skips a sunk ball, keeps playing on a miss, and ranks by fewer strokes', () => {
    const p = pair(golf, 1976);
    expect(golf.turn(p.view(1))).toBe(1);
    for (const putt of [ace, { angle: 0, power: 1 }, ace]) {
      p.act(putt);
      p.act('settle');
    }
    p.checkEnd();
    expect(p.players[0].result).toEqual({ winner: 1, scores: [2, 1] });
  });

  it('charges water once and rejects arbitrary ball placements or scores', () => {
    const p = pair(golf, 2075);
    const initial = p.view(1);
    p.act({ angle: -90, power: 80 });
    p.act('settle');
    const view = p.view(1);
    if (!isGolfView(view) || !isGolfView(initial)) throw new Error('Golf view');
    expect(view.players[0]).toEqual({ ...initial.players[0], water: true, strokes: 2 });
    expect(view.turn).toBe(1);
    for (const bad of [
      { ball: { x: 500, y: 0 } },
      { level: 3 },
      { strokes: 0 },
      { mode: 'daily' },
      { status: 'won' },
    ]) {
      expect(
        isGolfView({ ...view, players: [{ ...view.players[0], ...bad }, view.players[1]] }),
      ).toBe(false);
    }
    for (const bad of [
      { power: 0 },
      { power: 1.5 },
      { angle: NaN },
      { angle: 181 },
      { sunk: true },
    ]) {
      expect(golf.isAction({ ...ace, ...bad })).toBe(false);
    }
  });
});
