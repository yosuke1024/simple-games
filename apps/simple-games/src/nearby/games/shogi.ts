import {
  base,
  inCheck,
  other,
  type Move,
  type Position,
  type Side,
} from '../../games/shogi/game/position';
import {
  current,
  finish,
  MAX_PLIES,
  play,
  start,
  type End,
  type Session,
} from '../../games/shogi/game/session';
import { defineGame, integer, record, type Seat } from '../gameTypes';
import { exactKeys } from './validation';

interface ShogiView {
  position: Position;
  last: Move | null;
  ply: number;
  reason: End | null;
  winner: Seat | 'draw' | null;
}
const player = (side: Side): Seat => (side === 1 ? 0 : 1);
const isMove = (v: unknown): v is Move =>
  record(v) &&
  exactKeys(v, ['from', 'to', 'promote']) &&
  integer(v.from, -7, 80) &&
  integer(v.to, 0, 80) &&
  v.from !== v.to &&
  typeof v.promote === 'boolean' &&
  (v.from >= 0 || !v.promote);

function isPosition(v: unknown): v is Position {
  if (
    !record(v) ||
    !exactKeys(v, ['turn', 'board', 'hands']) ||
    (v.turn !== 1 && v.turn !== -1) ||
    !Array.isArray(v.board) ||
    v.board.length !== 81 ||
    !record(v.hands) ||
    !exactKeys(v.hands, ['1', '-1'])
  )
    return false;
  // A captured piece changes hands and loses promotion. Neither the supply
  // of a type nor either king can change, even after hundreds of drops.
  const missing = [0, 18, 4, 4, 4, 4, 2, 2, 2];
  for (const piece of v.board) {
    if (!integer(piece, -15, 15) || Math.abs(piece) === 13) return false;
    if (piece) missing[base(piece)]!--;
  }
  for (const side of [1, -1] as const) {
    const hand: unknown = v.hands[side];
    if (!v.board.includes(8 * side) || !Array.isArray(hand) || hand.length !== 8 || hand[0] !== 0)
      return false;
    for (let k = 1; k < 8; k++) {
      const n: unknown = hand[k];
      if (!integer(n, 0, 18)) return false;
      missing[k]! -= n;
    }
  }
  return missing.every((n) => n === 0);
}
export function isShogiView(v: unknown): v is ShogiView {
  if (
    !record(v) ||
    !exactKeys(v, ['position', 'last', 'ply', 'reason', 'winner']) ||
    !isPosition(v.position) ||
    !integer(v.ply, 0, MAX_PLIES) ||
    v.position.turn !== (v.ply % 2 === 0 ? 1 : -1) ||
    (v.ply === 0
      ? v.last !== null
      : !isMove(v.last) || v.position.board[v.last.to]! * v.position.turn >= 0) ||
    inCheck(v.position, other(v.position.turn))
  )
    return false;
  switch (v.reason) {
    case null:
      return v.winner === null && v.ply < MAX_PLIES;
    case 'repetition':
      return v.winner === 'draw' && v.ply >= 12;
    case 'limit':
      return v.winner === 'draw' && v.ply === MAX_PLIES;
    case 'mate':
    case 'resign':
      return v.winner === player(other(v.position.turn));
    case 'enter':
      return v.winner === player(v.position.turn);
    case 'perpetual':
      return (v.winner === 0 || v.winner === 1) && v.ply >= 12;
    default:
      return false;
  }
}

export const adapter = defineGame<Session, ShogiView, Move | 'resign'>({
  id: 'shogi',
  create: () => start({ side: 1, difficulty: 'normal' }),
  project(s) {
    const p = current(s);
    const last = s.moves[s.moves.length - 1];
    return {
      position: {
        turn: p.turn,
        board: p.board.slice(),
        hands: { 1: p.hands[1].slice(), [-1]: p.hands[-1].slice() },
      },
      last: last ? { ...last } : null,
      ply: s.moves.length,
      reason: s.reason,
      winner:
        s.status === 'playing' ? null : s.status === 'draw' ? 'draw' : s.status === 'won' ? 0 : 1,
    };
  },
  isView: isShogiView,
  isAction: (a): a is Move | 'resign' => a === 'resign' || isMove(a),
  turn: (v) => player(v.position.turn),
  finished: (v) => v.winner !== null,
  apply(s, seat, action) {
    const turn = current(s).turn;
    if (s.status !== 'playing' || player(turn) !== seat) return null;
    if (action === 'resign') return finish(s, other(turn), 'resign');
    const next = play(s, action);
    return next === s ? null : next;
  },
  result: ({ winner }) => ({ scores: [winner === 0 ? 1 : 0, winner === 1 ? 1 : 0], winner }),
});
