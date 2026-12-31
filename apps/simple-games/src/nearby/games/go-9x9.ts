import { chains, PASS, place, score, type Board, type Side } from '../../games/go-9x9/game/board';
import {
  confirm,
  current,
  mark,
  MAX_PLIES,
  play,
  resumePlay,
  scoring,
  seenBoards,
  start,
  type Session,
} from '../../games/go-9x9/game/session';
import { defineGame, integer, record, type Seat } from '../gameTypes';
import { exactKeys } from './validation';

type Action = number | 'confirm' | 'resume' | 'resign';
interface Match {
  session: Session;
  // During counting the reviewer can differ from the next stone's colour.
  reviewer: Seat;
  proposed: boolean;
}
interface GoView {
  board: Board;
  turn: Side;
  blackCaptures: number;
  whiteCaptures: number;
  ply: number;
  last: number | null;
  ko: number[];
  dead: number[];
  phase: 'play' | 'count' | 'review' | 'area' | 'resign';
  actor: Seat;
  winner: Seat | null;
}
const player = (side: Side): Seat => (side === 1 ? 0 : 1);
const opposite = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

function points(v: unknown): v is number[] {
  return (
    Array.isArray(v) &&
    v.length <= 81 &&
    v.every((i) => integer(i, 0, 80)) &&
    new Set(v).size === v.length
  );
}
function isBoard(v: unknown): v is Board {
  return Array.isArray(v) && v.length === 81 && v.every((i) => integer(i, -1, 1));
}
function areaWinner(board: Board, dead: number[]): Seat {
  const { black, white } = score(board, dead);
  return black.points > white.points ? 0 : 1;
}
export function isGoView(v: unknown): v is GoView {
  if (
    !record(v) ||
    !exactKeys(v, [
      'board',
      'turn',
      'blackCaptures',
      'whiteCaptures',
      'ply',
      'last',
      'ko',
      'dead',
      'phase',
      'actor',
      'winner',
    ]) ||
    !isBoard(v.board) ||
    !integer(v.ply, 0, MAX_PLIES) ||
    (v.turn !== 1 && v.turn !== -1) ||
    v.turn !== (v.ply % 2 === 0 ? 1 : -1) ||
    !integer(v.actor, 0, 1) ||
    !integer(v.blackCaptures, 0, Math.floor(v.ply / 2)) ||
    !integer(v.whiteCaptures, 0, Math.ceil(v.ply / 2)) ||
    (v.ply === 0
      ? v.last !== null
      : !integer(v.last, PASS, 80) || (v.last !== PASS && v.board[v.last] !== -v.turn)) ||
    !points(v.ko) ||
    !points(v.dead)
  )
    return false;
  const { board, dead, ko } = v;
  if (
    board.filter((c) => c === 1).length + v.whiteCaptures > Math.ceil(v.ply / 2) ||
    board.filter((c) => c === -1).length + v.blackCaptures > Math.floor(v.ply / 2) ||
    ko.some((i) => board[i] !== 0) ||
    dead.some((i) => !board[i])
  )
    return false;
  if (v.phase === 'play')
    return v.winner === null && !dead.length && v.ply < MAX_PLIES && v.actor === player(v.turn);
  if (ko.length) return false;
  if (v.phase === 'resign') return !dead.length && v.winner === opposite(v.actor as Seat);
  if (
    (v.ply < MAX_PLIES && (v.last !== PASS || v.ply < 2)) ||
    chains(board).some(
      (g) => g.stones.some((i) => dead.includes(i)) && !g.stones.every((i) => dead.includes(i)),
    )
  )
    return false;
  if (v.phase === 'area') return v.winner === areaWinner(board, dead);
  return (v.phase === 'count' || v.phase === 'review') && v.winner === null;
}

export const adapter = defineGame<Match, GoView, Action>({
  id: 'go-9x9',
  create: () => ({
    session: start({ side: 1, difficulty: 'normal' }),
    reviewer: 0,
    proposed: false,
  }),
  project({ session: s, reviewer, proposed }) {
    const { board, turn, blackCaptures, whiteCaptures } = current(s);
    const phase = s.reason ?? (scoring(s) ? (proposed ? 'review' : 'count') : 'play');
    // Occupancy and suicide are local rules. Only the host has the history
    // needed for positional superko. Send forbidden points, never 600 boards.
    const ko: number[] = [];
    if (phase === 'play') {
      const seen = seenBoards(s);
      for (let i = 0; i < 81; i++)
        if (!board[i] && place(board, turn, i, seen) === 'ko') ko.push(i);
    }
    return {
      board: board.slice(),
      turn,
      blackCaptures,
      whiteCaptures,
      phase,
      ply: s.moves.length,
      last: s.moves[s.moves.length - 1] ?? null,
      ko,
      dead: s.dead.slice(),
      actor: reviewer,
      winner: s.status === 'playing' ? null : s.status === 'won' ? 0 : 1,
    };
  },
  isView: isGoView,
  isAction: (a): a is Action =>
    integer(a, PASS, 80) || a === 'resume' || a === 'resign' || a === 'confirm',
  turn: (v) => v.actor,
  finished: (v) => v.winner !== null,
  apply({ session: s, reviewer, proposed }, seat, a) {
    if (s.status !== 'playing' || seat !== reviewer) return null;
    if (a === 'resign')
      return {
        session: { ...s, reason: 'resign', dead: [], status: seat === 0 ? 'lost' : 'won' },
        reviewer,
        proposed: false,
      };
    if (scoring(s)) {
      if (a === 'confirm')
        return proposed
          ? { session: confirm(s), reviewer, proposed: false }
          : { session: s, reviewer: opposite(seat), proposed: true };
      if (a === 'resume') {
        const next = resumePlay(s);
        return next === s
          ? null
          : { session: next, reviewer: player(current(next).turn), proposed: false };
      }
      if (typeof a !== 'number' || a === PASS) return null;
      const next = mark(s, a);
      // Every edit voids the previous agreement, even if later undone.
      return next === s ? null : { session: next, reviewer, proposed: false };
    }
    if (typeof a !== 'number') return null;
    const next = play(s, a);
    return next === s
      ? null
      : { session: next, reviewer: player(current(next).turn), proposed: false };
  },
  // History has an integer-only score pair. Show the actual fractional
  // area on the board, and use the won/lost result as Chess does.
  result: ({ winner }) => ({ winner, scores: [winner === 0 ? 1 : 0, winner === 1 ? 1 : 0] }),
});
