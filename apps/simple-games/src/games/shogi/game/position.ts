/** SHOGI_RULES §1–2. Sente is positive, moving toward smaller indices.
 * A negative source is a drop of -from. Only unpromoted kinds enter a hand.
 */
export type Side = 1 | -1;
export const PAWN = 1,
  LANCE = 2,
  KNIGHT = 3,
  SILVER = 4,
  GOLD = 5,
  BISHOP = 6,
  ROOK = 7,
  KING = 8,
  PROMOTE = 8;
export const PIECES = [
  '',
  '歩',
  '香',
  '桂',
  '銀',
  '金',
  '角',
  '飛',
  '玉',
  'と',
  '杏',
  '圭',
  '全',
  '',
  '馬',
  '龍',
];
export const HAND = [ROOK, BISHOP, GOLD, SILVER, KNIGHT, LANCE, PAWN];
export const other = (side: Side): Side => (side === 1 ? -1 : 1);
export const base = (piece: number) => ((Math.abs(piece) - 1) % 8) + 1;
export interface Position {
  board: number[];
  hands: Record<Side, number[]>;
  turn: Side;
}
export interface Move {
  from: number;
  to: number;
  promote: boolean;
}
export const same = (a: Move, b: Move) =>
  a.from === b.from && a.to === b.to && a.promote === b.promote;
export function initialPosition(): Position {
  const home = [2, 3, 4, 5, 8, 5, 4, 3, 2];
  const board = Array<number>(81).fill(0);
  for (let x = 0; x < 9; x++) {
    board[x] = -home[x]!;
    board[x + 18] = -PAWN;
    board[x + 54] = PAWN;
    board[x + 72] = home[x]!;
  }
  board[10] = -ROOK;
  board[16] = -BISHOP;
  board[64] = BISHOP;
  board[70] = ROOK;
  return { board, hands: { 1: Array<number>(8).fill(0), [-1]: Array<number>(8).fill(0) }, turn: 1 };
}
const rank = (square: number, side: Side) =>
  side === 1 ? Math.floor(square / 9) : 8 - Math.floor(square / 9);
const stranded = (kind: number, row: number) =>
  (kind === KNIGHT && row < 2) || (row === 0 && (kind === PAWN || kind === LANCE));

// Short steps and rays share one precomputed walk. A ray ends on the first piece.
const DX = [0, 1, 1, 1, 0, -1, -1, -1, 1, -1, 1, -1];
const DY = [-1, -1, 0, 1, 1, 1, 0, -1, -2, -2, 2, 2];
const paths = Array.from({ length: 81 }, (_, i) =>
  DX.map((dx, d) => {
    const ray: number[] = [];
    for (
      let x = (i % 9) + dx, y = Math.floor(i / 9) + DY[d]!;
      x >= 0 && x < 9 && y >= 0 && y < 9;
      x += dx, y += DY[d]!
    ) {
      ray.push(y * 9 + x);
      if (d >= 8) break;
    }
    return ray;
  }),
);
// Signed direction table, indexed by piece + 16 then direction. 0 = none,
// 1 = adjacent (or exactly one knight leap), 2 = unlimited.
const travel = Array.from({ length: 33 }, (_, index) => {
  const p = index - 16;
  const k = Math.abs(p);
  return DX.map((_, d) => {
    if (d >= 8) return k === KNIGHT && p > 0 === d < 10 ? 1 : 0;
    const forward = p > 0 ? d : (d + 4) % 8;
    if (k === KING) return 1;
    if (k === ROOK || k === ROOK + PROMOTE) return d % 2 === 0 ? 2 : k > 8 ? 1 : 0;
    if (k === BISHOP || k === BISHOP + PROMOTE) return d % 2 === 1 ? 2 : k > 8 ? 1 : 0;
    if (k === GOLD || (k >= 9 && k <= 12)) return forward === 3 || forward === 5 ? 0 : 1;
    if (k === SILVER) return forward === 0 || d % 2 === 1 ? 1 : 0;
    if (forward !== 0) return 0;
    return k === PAWN ? 1 : k === LANCE ? 2 : 0;
  });
});
/** On an empty board, looking from the owner's side. Keep the reference
 * diagram in sync with the actual step, leap and sliding rules. */
export function movementPattern(piece: number) {
  return travel[16 + Math.abs(piece)]!.flatMap((range, d) =>
    range ? [{ dx: DX[d]!, dy: DY[d]!, slide: range === 2 }] : [],
  );
}
export function inCheck({ board, turn }: Position, side: Side = turn): boolean {
  const king = board.indexOf(side * KING);
  if (king < 0) return true;
  // Looking outward from the king reverses the attacker's direction.
  const rays = paths[king]!;
  for (let d = 0; d < 12; d++) {
    const ray = rays[d]!;
    for (let n = 0; n < ray.length; n++) {
      const p = board[ray[n]!]!;
      if (!p) continue;
      if (p * side < 0 && travel[16 - p]![d]! > (n === 0 ? 0 : 1)) return true;
      break;
    }
  }
  return false;
}

/** Apply a known legal move without mutating earlier review frames. */
export function movePiece(pos: Position, m: Move): Position {
  const { turn } = pos;
  const board = pos.board.slice();
  let hands = pos.hands;
  const taken = board[m.to]!;
  if (taken || m.from < 0) {
    const hand = hands[turn].slice();
    if (taken) hand[base(taken)]!++;
    if (m.from < 0) hand[-m.from]!--;
    hands = { ...hands, [turn]: hand };
  }
  if (m.from < 0) board[m.to] = -m.from * turn;
  else {
    board[m.to] = board[m.from]! + (m.promote ? turn * PROMOTE : 0);
    board[m.from] = 0;
  }
  return { turn: other(turn), board, hands };
}

function visit(pos: Position, from: number, accept: (move: Move) => boolean): boolean {
  const { turn, board } = pos;
  if (from < 0) {
    const kind = -from;
    if (!pos.hands[turn][kind]) return false;
    let occupiedFiles = 0;
    if (kind === PAWN) {
      for (let i = 0; i < 81; i++) if (board[i] === turn * PAWN) occupiedFiles |= 1 << (i % 9);
    }
    for (let to = 0; to < 81; to++) {
      if (board[to] || stranded(kind, rank(to, turn)) || occupiedFiles & (1 << (to % 9))) continue;
      const m = { from, to, promote: false };
      const next = movePiece(pos, m);
      if (inCheck(next, turn)) continue;
      // A pawn checking from the adjacent square cannot be interposed.
      // Only a board move (take it or escape) could avert this mate.
      if (kind === PAWN && board[to - 9 * turn] === -KING * turn && !hasMove(next, false)) continue;
      if (accept(m)) return true;
    }
    return false;
  }
  const piece = board[from]!;
  if (!(piece * turn > 0)) return false;
  const kind = Math.abs(piece);
  const mayPromote = kind < 8 && kind !== GOLD;
  const walk = travel[16 + piece]!;
  for (let d = 0; d < 12; d++) {
    const range = walk[d]!;
    if (!range) continue;
    for (const to of paths[from]![d]!) {
      const target = board[to]!;
      if (target * turn > 0 || target === -turn * KING) break;
      const move = { from, to, promote: false };
      if (!inCheck(movePiece(pos, move), turn)) {
        if (!stranded(kind, rank(to, turn)) && accept(move)) return true;
        if (
          mayPromote &&
          (rank(from, turn) < 3 || rank(to, turn) < 3) &&
          accept({ ...move, promote: true })
        )
          return true;
      }
      if (range === 1 || target) break;
    }
  }
  return false;
}
/** Short-circuit when the first suitable move is found, without allocating a move list. */
export function someLegalMove(
  pos: Position,
  accept: (move: Move) => boolean,
  drops = true,
): boolean {
  for (let from = 0; from < 81; from++) {
    if (pos.board[from]! * pos.turn > 0 && visit(pos, from, accept)) return true;
  }
  return drops && HAND.some((k) => visit(pos, -k, accept));
}
export function hasMove(pos: Position, drops = true): boolean {
  return someLegalMove(pos, () => true, drops);
}
export function legalMoves(pos: Position, source?: number): Move[] {
  const moves: Move[] = [];
  const add = (m: Move) => {
    moves.push(m);
    return false;
  };
  if (source !== undefined) visit(pos, source, add);
  else someLegalMove(pos, add);
  return moves;
}
export function legal(pos: Position, move: Move): boolean {
  return (
    Number.isInteger(move.from) &&
    move.from >= -7 &&
    move.from < 81 &&
    Number.isInteger(move.to) &&
    move.to >= 0 &&
    move.to < 81 &&
    visit(pos, move.from, (m) => same(m, move))
  );
}
export function entered(pos: Position): boolean {
  const { turn, board, hands } = pos;
  if (rank(board.indexOf(turn * KING), turn) >= 3 || inCheck(pos)) return false;
  const worth = (kind: number) => (kind === BISHOP || kind === ROOK ? 5 : 1);
  let count = 0,
    points = 0;
  for (let i = 0; i < 81; i++) {
    if (board[i]! * turn <= 0 || rank(i, turn) >= 3 || Math.abs(board[i]!) === KING) continue;
    count++;
    points += worth(base(board[i]!));
  }
  for (const k of HAND) points += worth(k) * hands[turn][k]!;
  return count >= 10 && points >= (turn === 1 ? 28 : 27);
}
export const positionKey = (p: Position) =>
  String.fromCharCode(p.turn + 1, ...p.board.map((x) => x + 16), ...p.hands[1], ...p.hands[-1]);
