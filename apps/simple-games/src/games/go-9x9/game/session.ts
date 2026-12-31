import {
  emptyBoard,
  group,
  keyOf,
  other,
  PASS,
  place,
  score,
  type Board,
  type Side,
} from './board';

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface Config {
  side: Side;
  difficulty: Difficulty;
}
export interface Frame {
  board: Board;
  key: string;
  turn: Side;
  taken: number[];
  blackCaptures: number;
  whiteCaptures: number;
  passes: number;
}
export interface Session {
  config: Config;
  seed: number;
  frames: Frame[];
  moves: number[];
  dead: number[];
  elapsedSeconds: number;
  status: 'playing' | 'won' | 'lost';
  reason: 'resign' | 'area' | null;
}
export const MAX_PLIES = 600;
export const current = (s: Session) => s.frames[s.frames.length - 1]!;
export const scoring = (s: Session) =>
  s.status === 'playing' && (current(s).passes === 2 || s.moves.length >= MAX_PLIES);
export const humanTurn = (s: Session) => current(s).turn === s.config.side || scoring(s);
export const seenBoards = (s: Session) => new Set(s.frames.map((f) => f.key));
export function start(config: Config, seed = 0): Session {
  const board = emptyBoard();
  return {
    config,
    seed,
    frames: [
      {
        board,
        key: keyOf(board),
        turn: 1,
        taken: [],
        blackCaptures: 0,
        whiteCaptures: 0,
        passes: 0,
      },
    ],
    moves: [],
    dead: [],
    elapsedSeconds: 0,
    status: 'playing',
    reason: null,
  };
}
export function play(s: Session, at: number): Session {
  if (s.status !== 'playing' || scoring(s)) return s;
  const pos = current(s);
  const next: Frame = { ...pos, turn: other(pos.turn), taken: [], passes: pos.passes + 1 };
  if (at !== PASS) {
    const p = place(pos.board, pos.turn, at, seenBoards(s));
    if (typeof p === 'string') return s;
    next.board = p.board;
    next.key = p.key;
    next.taken = p.taken;
    next.passes = 0;
    if (pos.turn === 1) next.blackCaptures += p.taken.length;
    else next.whiteCaptures += p.taken.length;
  }
  return { ...s, frames: [...s.frames, next], moves: [...s.moves, at] };
}
export function mark(s: Session, at: number): Session {
  const { board } = current(s);
  if (!scoring(s) || !board[at]) return s;
  const stones = group(board, at).stones;
  const remove = s.dead.includes(at);
  const dead = new Set(s.dead);
  for (const i of stones)
    if (remove) dead.delete(i);
    else dead.add(i);
  return { ...s, dead: [...dead] };
}
export function resumePlay(s: Session): Session {
  if (!scoring(s) || s.moves.length >= MAX_PLIES) return s;
  return { ...s, dead: [], frames: [...s.frames.slice(0, -1), { ...current(s), passes: 0 }] };
}
export function confirm(s: Session): Session {
  if (!scoring(s)) return s;
  const { black, white } = score(current(s).board, s.dead);
  return {
    ...s,
    reason: 'area',
    status: (black.points > white.points ? 1 : -1) === s.config.side ? 'won' : 'lost',
  };
}
export const canUndo = (s: Session) =>
  s.status === 'playing' && s.moves.length >= (s.config.side === 1 ? 1 : 2);
export function undo(s: Session): Session {
  if (!canUndo(s)) return s;
  const count = current(s).turn === s.config.side ? 2 : 1;
  return { ...s, moves: s.moves.slice(0, -count), frames: s.frames.slice(0, -count), dead: [] };
}
export function resign(s: Session): Session {
  return s.status === 'playing' ? { ...s, status: 'lost', reason: 'resign', dead: [] } : s;
}
