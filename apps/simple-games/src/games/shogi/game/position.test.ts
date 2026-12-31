import { describe, it, expect } from 'vitest';
import {
  PAWN,
  ROOK,
  SILVER,
  KNIGHT,
  GOLD,
  LANCE,
  BISHOP,
  KING,
  PROMOTE,
  initialPosition,
  positionKey,
  entered,
  legal,
  legalMoves,
  hasMove,
  inCheck,
  movePiece,
  type Position,
  type Side,
} from './position';
import { current, frame, play, start, undo, repetition } from './session';
import { choose, cpuTurn } from './cpu';
function setup(black = 76, white = 4, turn: Side = 1) {
  const p = initialPosition();
  p.board.fill(0);
  p.board[black] = KING;
  p.board[white] = -KING;
  p.turn = turn;
  return p;
}
const move = (from: number, to: number, promote = false) => ({ from, to, promote });
function perft(p: Position, depth: number): number {
  const moves = legalMoves(p);
  return depth === 1
    ? moves.length
    : moves.reduce((sum, m) => sum + perft(movePiece(p, m), depth - 1), 0);
}
describe('Shogi move generation', () => {
  it('matches published standard initial perft through depth four', () => {
    const p = initialPosition();
    expect([1, 2, 3, 4].map((depth) => perft(p, depth))).toEqual([30, 900, 25470, 719731]);
    expect(p).toEqual(initialPosition());
  }, 10000);
  it('does not allow nifu, stranded drops, an occupied drop or entering check', () => {
    const p = setup();
    p.board[31] = PAWN;
    p.board[67] = GOLD;
    p.board[49] = -ROOK;
    p.hands[1].fill(1);
    expect(legal(p, move(-PAWN, 40))).toBe(false);
    p.board[31] = PAWN + PROMOTE;
    expect(legal(p, move(-PAWN, 40))).toBe(true);
    expect(legal(p, move(-LANCE, 1))).toBe(false);
    expect(legal(p, move(-KNIGHT, 10))).toBe(false);
    expect(legal(p, move(-GOLD, 31))).toBe(false);
    expect(legal(p, move(67, 66))).toBe(false);
    expect(legal(p, move(67, 58))).toBe(true);
    p.board[67] = 0;
    expect(inCheck(p)).toBe(true);
    expect(legal(p, move(-SILVER, 58))).toBe(true);
    expect(legal(p, move(-SILVER, 59))).toBe(false);
  });
  it('forbids pawn drop mate but allows the same check with an escape or from a board move', () => {
    const p = setup();
    p.hands[1][PAWN] = 1;
    p.hands[1][GOLD] = 1;
    p.board[21] = GOLD;
    p.board[23] = GOLD;
    p.board[3] = p.board[5] = -LANCE;
    const drop = move(-PAWN, 13);
    expect(inCheck(p, -1)).toBe(false);
    expect(legal(p, drop)).toBe(false);
    expect(legal(p, move(-GOLD, 13))).toBe(true);
    expect(hasMove(movePiece(p, drop))).toBe(false);
    p.board[22] = PAWN;
    expect(legal(p, move(22, 13))).toBe(true);
    p.board[22] = 0;
    p.board[3] = 0;
    expect(legal(p, drop)).toBe(true);
  });
  it('optional promotion, forced promotion in the last ranks and de-promotion on capture', () => {
    const p = setup();
    p.board[29] = SILVER;
    p.board[20] = -(BISHOP + PROMOTE);
    expect(legalMoves(p, 29).filter((m) => m.to === 20)).toHaveLength(2);
    const next = movePiece(p, move(29, 20, true));
    expect(next.hands[1][BISHOP]).toBe(1);
    expect(next.board[20]).toBe(SILVER + PROMOTE);
    expect(p.hands[1][BISHOP]).toBe(0);
    for (const k of [PAWN, LANCE, KNIGHT]) {
      const from = k === KNIGHT ? 20 : 10;
      p.board[from] = k;
      expect(legal(p, move(from, 1))).toBe(false);
      expect(legal(p, move(from, 1, true))).toBe(true);
    }
  });
  it('recognises an entering king only with enough pieces and points', () => {
    const p = setup(4, 76);
    for (const square of [0, 1, 2, 3, 5, 6, 7, 8, 9, 10]) p.board[square] = PAWN;
    p.hands[1][ROOK] = 2;
    p.hands[1][BISHOP] = 1;
    expect(entered(p)).toBe(false);
    p.hands[1][SILVER] = 3;
    expect(entered(p)).toBe(true);
    p.board[22] = -ROOK;
    expect(entered(p)).toBe(false);
  });
});
describe('Shogi match', () => {
  it('four matching positions draw; an unbroken cycle of checks loses for the checking side', () => {
    let s = start({ side: 1, difficulty: 'normal' });
    const sequence = [move(76, 67), move(4, 13), move(67, 76), move(13, 4)];
    for (let i = 0; i < 3; i++) for (const m of sequence) s = play(s, m);
    expect(s.status).toBe('draw');
    expect(s.reason).toBe('repetition');
    const chase = setup(76, 4);
    chase.board[12] = ROOK;
    let pos = chase;
    const frames = [frame(pos)];
    for (let i = 0; i < 3; i++)
      for (const m of [move(12, 13), move(4, 3), move(13, 12), move(3, 4)]) {
        expect(legal(pos, m)).toBe(true);
        pos = movePiece(pos, m);
        frames.push(frame(pos));
      }
    expect(repetition(frames)).toEqual({ reason: 'perpetual', winner: -1 });
  });
  it('undo removes the decision and response but never a CPU opening on its own', () => {
    const s = start({ side: -1, difficulty: 'normal' });
    const first = cpuTurn(s, () => 0.5);
    expect(undo(first)).toBe(first);
    const human = play(first, legalMoves(current(first))[0]!);
    expect(undo(human)).toEqual(first);
    expect(undo(cpuTurn(human, () => 0.5))).toEqual(first);
    expect(positionKey(current(s))).toBe(positionKey(initialPosition()));
  });
  it.each(['normal', 'hard'] as const)(
    '%s avoids an immediate gold-drop mate even when it could capture a rook',
    (difficulty) => {
      const p = setup();
      p.board[57] = -GOLD;
      p.hands[-1][GOLD] = 1;
      p.board[34] = SILVER;
      p.board[24] = -ROOK;
      const greedy = movePiece(p, move(34, 24, true));
      const drop = move(-GOLD, 67);
      expect(legal(greedy, drop)).toBe(true);
      expect(hasMove(movePiece(greedy, drop))).toBe(false);
      // Moving the king opens the only escape. Material cannot compensate for mate.
      expect(choose(p, difficulty, () => 0.5)).toEqual(move(76, 68));

      const reversed = setup(76, 4, -1);
      reversed.board = [...p.board].reverse().map((piece) => -piece);
      reversed.hands[1][GOLD] = 1;
      expect(choose(reversed, difficulty, () => 0.5)).toEqual(move(4, 12));

      // With a wide selection of drops, a countercheck is also a defence.
      p.hands[1][SILVER] = 1;
      const defended = movePiece(
        p,
        choose(p, difficulty, () => 0.5)!,
      );
      expect(
        legalMoves(defended).some((reply) => {
          const after = movePiece(defended, reply);
          return inCheck(after) && !hasMove(after);
        }),
      ).toBe(false);
    },
  );
  it.each(['easy', 'normal', 'hard'] as const)(
    '%s takes mate in one and cannot play out of turn',
    (difficulty) => {
      const p = setup();
      p.hands[1][GOLD] = 1;
      p.board[22] = GOLD;
      const m = choose(p, difficulty, () => 0.5)!;
      expect(legal(p, m)).toBe(true);
      expect(hasMove(movePiece(p, m))).toBe(false);
      const s = start({ side: 1, difficulty });
      expect(cpuTurn(s)).toBe(s);
    },
  );
});
