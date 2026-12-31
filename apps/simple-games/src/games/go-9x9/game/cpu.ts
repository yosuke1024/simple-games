import { createRng } from './rng';
/** Bounded local reading. Score liberties, contact and open corners, then
 * read the opponent's best tactical reply to the leading candidates on Hard.
 * No playouts, timers or work between moves. */
import {
  adjacent,
  chains,
  other,
  PASS,
  place,
  score,
  type Board,
  type Placement,
  type Side,
} from './board';
import { current, humanTurn, play, seenBoards, type Session } from './session';

const nearby = adjacent.map((_, i) => {
  const around: { square: number; distance: number }[] = [];
  for (let j = 0; j < 81; j++) {
    const d = Math.abs((i % 9) - (j % 9)) + Math.abs(Math.floor(i / 9) - Math.floor(j / 9));
    if (d > 1 && d <= 3) around.push({ square: j, distance: d });
  }
  return around;
});
interface Candidate {
  at: number;
  result: Placement;
  value: number;
  tactics: number;
}
function candidates(board: Board, turn: Side, history: Set<string>): Candidate[] {
  const rescue = new Int16Array(81),
    press = new Int16Array(81);
  for (const { stones, liberties } of chains(board)) {
    const friendly = board[stones[0]!] === turn;
    if (liberties.length === 1 && friendly) rescue[liberties[0]!]! += stones.length;
    if (liberties.length === 2)
      for (const l of liberties) press[l]! += Math.min(stones.length, 5) * (friendly ? 1 : 2);
  }
  const moves: Candidate[] = [];
  for (let i = 0; i < 81; i++) {
    if (board[i]) continue;
    const result = place(board, turn, i, history);
    if (typeof result === 'string') continue;
    const x = i % 9,
      y = Math.floor(i / 9);
    const dx = Math.min(x, 8 - x),
      dy = Math.min(y, 8 - y);
    let friends = 0,
      enemies = 0,
      nearFriend = 0,
      nearEnemy = 0;
    for (const n of adjacent[i]!) {
      if (board[n] === turn) friends++;
      if (board[n] === -turn) enemies++;
    }
    for (const { square, distance } of nearby[i]!) {
      if (board[square] === turn) nearFriend += 4 - distance;
      if (board[square] === -turn) nearEnemy += 4 - distance;
    }
    const libs = result.own.liberties.length;
    const capture = result.taken.length;
    const tactics = capture * 30 + (libs > 1 ? rescue[i]! * 20 + press[i]! * 2 : 0);
    let value = tactics;
    if (libs === 1) value -= 25 * result.own.stones.length;
    if (libs === 2) value -= 5;
    if (!capture && friends === adjacent[i]!.length) value -= 90;
    if (!capture && !rescue[i] && !enemies && !nearEnemy && friends + nearFriend > 3) value -= 15;
    if (!friends && !nearFriend && enemies >= 2 && libs < 3) value -= 18;
    if (enemies + nearEnemy > 0 && friends + nearFriend > 0) value += 5;
    if (friends === 0 && enemies === 0 && nearFriend === 0 && nearEnemy === 0) value += 7;
    if (!enemies && !friends && nearFriend > 0) value += 2;
    value += [-6, 0, 4, 3, 2][dx]! + [-6, 0, 4, 3, 2][dy]!;
    value += Math.min(libs, 4) - Math.max(0, friends - 1) * 2;
    moves.push({ at: i, result, value, tactics });
  }
  return moves;
}
export function choose(s: Session, random: () => number): number {
  const { board, turn, passes } = current(s);
  const seen = seenBoards(s);
  const moves = candidates(board, turn, seen);
  if (!moves.length) return PASS;
  const level = s.config.difficulty;
  const variation = level === 'easy' ? 26 : level === 'normal' ? 7 : 3;
  const ranked = moves
    .map((m) => ({ ...m, rank: m.value + variation * (random() - 0.5) }))
    .sort((a, b) => b.rank - a.rank);
  if (level === 'hard') {
    const best = ranked.slice(0, 8);
    for (const option of best) {
      seen.add(option.result.key);
      const replies = candidates(option.result.board, other(turn), seen);
      seen.delete(option.result.key);
      let danger = 0;
      for (const reply of replies) danger = Math.max(danger, reply.value);
      option.rank -= danger * 0.7;
    }
    best.sort((a, b) => b.rank - a.rank);
    ranked[0] = best[0]!;
  }
  const decision = ranked[0]!;
  if (passes) {
    const { black, white } = score(board);
    const ahead = (black.points - white.points) * turn;
    // Do not give up an open board after two early human passes. In the
    // endgame, accept a pass when only small plays remain and no group is
    // in immediate danger. Never pass over a free capture to answer a pass.
    const developed = board.filter(Boolean).length >= 36;
    const repeated = s.moves[s.moves.length - 3] === PASS;
    if (
      !decision.tactics &&
      (decision.value < 6 || (developed && (ahead > 0 || repeated) && decision.value < 14))
    )
      return PASS;
  }
  return decision.value <= 0 ? PASS : decision.at;
}
export function cpuTurn(
  s: Session,
  random: () => number = createRng(s.seed + ':' + s.moves.length),
): Session {
  return s.status === 'playing' && !humanTurn(s) ? play(s, choose(s, random)) : s;
}
