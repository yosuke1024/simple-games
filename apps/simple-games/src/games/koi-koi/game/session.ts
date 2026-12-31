import { createRng, shuffled } from './rng';
import { DECK, month, points } from './cards';

export const DRAW = -1,
  CALL = -2,
  STOP = -3,
  NEXT = -4;
export type Seat = 0 | 1;
export type Rounds = 3 | 6 | 12;
export interface Config {
  rounds: Rounds;
}
export type Phase = 'hand' | 'draw' | 'pickHand' | 'pickDraw' | 'offer' | 'round';
export interface Capture {
  card: number;
  matches: number[];
}
export interface Round {
  winner: Seat | null;
  score: number;
}
export interface Session {
  config: Config;
  seed: number;
  round: number;
  starter: Seat;
  turn: Seat;
  hands: [number[], number[]];
  deck: number[];
  table: number[];
  taken: [number[], number[]];
  scores: [number, number];
  called: [number, number];
  results: Round[];
  phase: Phase;
  pending: number | null;
  last: Capture[];
  actions: number[];
  elapsedSeconds: number;
  status: 'playing' | 'won' | 'lost' | 'draw';
}
export const opposite = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
export function validDeal(cards: number[]) {
  return cards.every((card) => cards.filter((c) => month(c) === month(card)).length < 4);
}
// Solo saves must replay from the seed. At a shared table the host supplies
// a fresh random stream directly, including every redeal.
export function deal(seed: number, round: number, random = createRng(seed + ':' + round)) {
  // A deterministic fallback after bounded work. Distributing the four
  // suits into separate bands guarantees there is no four of a month.
  let deck = DECK.slice().sort((a, b) => (a % 4) - (b % 4));
  for (let attempt = 0; attempt < 32; attempt++) {
    const candidate = shuffled(DECK, random);
    if ([0, 8, 16].every((i) => validDeal(candidate.slice(i, i + 8)))) {
      deck = candidate;
      break;
    }
  }
  const hands: [number[], number[]] = [deck.slice(0, 8), deck.slice(8, 16)];
  for (const hand of hands) hand.sort((a, b) => a - b);
  const taken: [number[], number[]] = [[], []];
  const called: [number, number] = [0, 0];
  return { hands, taken, called, deck: deck.slice(24), table: deck.slice(16, 24) };
}
export function start(config: Config, seed = 0, random?: () => number): Session {
  return {
    config,
    seed,
    round: 1,
    starter: 0,
    turn: 0,
    ...deal(seed, 1, random),
    scores: [0, 0],
    results: [],
    phase: 'hand',
    pending: null,
    last: [],
    actions: [],
    elapsedSeconds: 0,
    status: 'playing',
  };
}
export const matches = (table: readonly number[], card: number) =>
  table.filter((c) => month(c) === month(card));
export const isPicking = (s: Pick<Session, 'phase'>) =>
  s.phase === 'pickDraw' || s.phase === 'pickHand';
export const humanTurn = (s: Session) =>
  s.phase === 'round' || (s.turn === 0 && s.phase !== 'draw');
function settle(s: Session, winner: Seat | null): Session {
  const score = winner === null ? 0 : points(s.taken[winner]);
  const scores: [number, number] = [...s.scores];
  if (winner !== null) scores[winner] += score;
  const status =
    s.round < s.config.rounds
      ? 'playing'
      : scores[0] === scores[1]
        ? 'draw'
        : scores[0] > scores[1]
          ? 'won'
          : 'lost';
  return { ...s, phase: 'round', scores, results: [...s.results, { winner, score }], status };
}
function nextPlayer(s: Session): Session {
  if (!s.hands[0].length && !s.hands[1].length) return settle(s, null);
  return { ...s, phase: 'hand', turn: opposite(s.turn) };
}
function take(s: Session, card: number, pair: number[], fromDeck: boolean): Session {
  const taken: [number[], number[]] = [...s.taken];
  if (pair.length) taken[s.turn] = [...taken[s.turn], card, ...pair];
  const table = pair.length ? s.table.filter((t) => !pair.includes(t)) : [...s.table, card];
  const next: Session = {
    ...s,
    table,
    taken,
    pending: null,
    phase: 'draw',
    last: [...s.last, { card, matches: pair }],
  };
  if (!fromDeck) return next;
  if (points(taken[s.turn]) > s.called[s.turn]) {
    return s.hands[s.turn].length ? { ...next, phase: 'offer' } : settle(next, s.turn);
  }
  return nextPlayer(next);
}
function reveal(s: Session, card: number, drawn: boolean): Session {
  const pair = matches(s.table, card);
  if (pair.length === 2) return { ...s, pending: card, phase: drawn ? 'pickDraw' : 'pickHand' };
  return take(s, card, pair, drawn);
}
function transition(s: Session, action: number, random?: () => number): Session {
  switch (s.phase) {
    case 'hand': {
      if (!s.hands[s.turn].includes(action)) return s;
      const hands: [number[], number[]] = [...s.hands];
      hands[s.turn] = hands[s.turn].filter((c) => c !== action);
      return reveal({ ...s, hands, last: [] }, action, false);
    }
    case 'draw':
      return action === DRAW && s.deck.length
        ? reveal({ ...s, deck: s.deck.slice(1) }, s.deck[0]!, true)
        : s;
    case 'pickHand':
    case 'pickDraw':
      return s.pending !== null && matches(s.table, s.pending).includes(action)
        ? take(s, s.pending, [action], s.phase === 'pickDraw')
        : s;
    case 'offer': {
      if (action === STOP) return settle(s, s.turn);
      if (action !== CALL) return s;
      const called: [number, number] = [...s.called];
      called[s.turn] = points(s.taken[s.turn]);
      return nextPlayer({ ...s, called });
    }
    case 'round': {
      if (action !== NEXT || s.round >= s.config.rounds) return s;
      const starter = s.results[s.results.length - 1]!.winner ?? opposite(s.starter);
      const round = s.round + 1;
      return {
        ...s,
        ...deal(s.seed, round, random),
        round,
        turn: starter,
        starter,
        last: [],
        phase: 'hand',
        pending: null,
      };
    }
  }
}
export function play(s: Session, action: number): Session {
  return playAction(s, action);
}
export function playAction(s: Session, action: number, random?: () => number): Session {
  if (s.status !== 'playing') return s;
  const next = transition(s, action, random);
  return next === s ? s : { ...next, actions: [...s.actions, action] };
}
