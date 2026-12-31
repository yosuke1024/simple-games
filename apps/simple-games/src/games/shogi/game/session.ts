import {
  entered,
  hasMove,
  inCheck,
  initialPosition,
  legal,
  movePiece,
  other,
  positionKey,
  type Move,
  type Position,
  type Side,
} from './position';

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface Config {
  side: Side;
  difficulty: Difficulty;
}
export type End = 'mate' | 'repetition' | 'perpetual' | 'enter' | 'resign' | 'limit';
export interface Frame {
  position: Position;
  key: string;
  check: boolean;
}
export interface Session {
  config: Config;
  seed: number;
  frames: Frame[];
  moves: Move[];
  elapsedSeconds: number;
  status: 'playing' | 'won' | 'lost' | 'draw';
  reason: End | null;
}

export const MAX_PLIES = 500;
export const frame = (position: Position): Frame => ({
  position,
  key: positionKey(position),
  check: inCheck(position),
});
export const current = (s: Session) => s.frames[s.frames.length - 1]!.position;
export function start(config: Config, seed = 0): Session {
  return {
    config,
    seed,
    frames: [frame(initialPosition())],
    moves: [],
    elapsedSeconds: 0,
    status: 'playing',
    reason: null,
  };
}
export function finish(s: Session, winner: Side | 0, reason: End): Session {
  return {
    ...s,
    reason,
    status: winner === 0 ? 'draw' : winner === s.config.side ? 'won' : 'lost',
  };
}
/** Four occurrences, with the intervening checks counted only for their mover. */
export function repetition(
  frames: Frame[],
): { winner: Side | 0; reason: 'repetition' | 'perpetual' } | null {
  const last = frames.length - 1;
  let hits = 1;
  for (let i = last - 2; i >= 0; i -= 2) {
    if (frames[i]!.key !== frames[last]!.key || ++hits < 4) continue;
    for (const side of [1, -1] as const) {
      let checks = true;
      for (let j = i + 1; j <= last; j++) {
        const f = frames[j]!;
        if (f.position.turn !== side && !f.check) {
          checks = false;
          break;
        }
      }
      if (checks) return { winner: other(side), reason: 'perpetual' };
    }
    return { winner: 0, reason: 'repetition' };
  }
  return null;
}
export function play(s: Session, m: Move): Session {
  if (s.status !== 'playing' || !legal(current(s), m)) return s;
  const pos = movePiece(current(s), m);
  const next: Session = { ...s, moves: [...s.moves, m], frames: [...s.frames, frame(pos)] };
  if (!hasMove(pos)) return finish(next, other(pos.turn), 'mate');
  if (entered(pos)) return finish(next, pos.turn, 'enter');
  const repeat = repetition(next.frames);
  if (repeat) return finish(next, repeat.winner, repeat.reason);
  return next.moves.length >= MAX_PLIES ? finish(next, 0, 'limit') : next;
}
export const humanTurn = (s: Session) => current(s).turn === s.config.side;
export const canUndo = (s: Session) =>
  s.status === 'playing' && s.moves.length >= (s.config.side === 1 ? 1 : 2);
export function undo(s: Session): Session {
  if (!canUndo(s)) return s;
  const count = humanTurn(s) ? 2 : 1;
  return { ...s, moves: s.moves.slice(0, -count), frames: s.frames.slice(0, -count) };
}
export function resign(s: Session): Session {
  return s.status === 'playing' ? finish(s, other(s.config.side), 'resign') : s;
}
