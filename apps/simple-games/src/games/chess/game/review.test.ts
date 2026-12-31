import { describe, expect, it } from 'vitest';
import { toFen } from './fen';
import { positionAtPly } from './record';
import { decodeMoveList } from './serialize';

describe('reviewing the recorded line', () => {
  it.each([
    ['promotion and castling', 'e2e4 d7d5 e4d5 c7c6 d5c6 g8f6 c6b7 e7e6 b7a8q f8e7 g1f3 e8g8'],
    ['en passant', 'e2e4 a7a6 e4e5 d7d5 e5d6'],
    ['checkmate', 'f2f3 e7e5 g2g4 d8h4'],
  ])('seeks across %s without touching the result or its board', (_, line) => {
    const game = decodeMoveList(line)!;
    const moves = line.split(' ');
    for (let ply = moves.length; ply >= 0; ply--) {
      const expected = decodeMoveList(moves.slice(0, ply).join(' '))!;
      const position = positionAtPly(game, ply);
      expect(toFen(position)).toBe(toFen(expected.position));
      expect(position.kings).toEqual(expected.position.kings);
      expect(position.board).not.toBe(game.position.board);
      expect(position.kings).not.toBe(game.position.kings);
    }
    expect(game).toEqual(decodeMoveList(line));
  });
});
