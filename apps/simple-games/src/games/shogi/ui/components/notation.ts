import type { Move, Position } from '../../game/position';

export const reasons = {
  mate: 'shogiMate',
  resign: 'shogiResigned',
  repetition: 'shogiRepetition',
  perpetual: 'shogiPerpetual',
  enter: 'shogiEnter',
  limit: 'shogiLimit',
} as const;

export const squareLabel = (i: number) => String(9 - (i % 9)) + String(1 + Math.floor(i / 9));
export function describeMove(move: Move, position: Position, name: (piece: number) => string) {
  const piece = name(position.board[move.to]!);
  const origin = move.from < 0 ? '↓' : squareLabel(move.from) + ' →';
  return [piece, origin, squareLabel(move.to)].join(' ');
}
