import { createRng } from './rng';
/** Finite, single-turn search. At most 160 move lists per decision, never a
 * timer or an idle search. Score from the perspective of the side to move. */
import {
  base,
  entered,
  HAND,
  hasMove,
  inCheck,
  KING,
  legalMoves,
  movePiece,
  PAWN,
  positionKey,
  someLegalMove,
  type Move,
  type Position,
} from './position';
import { current, play, type Difficulty, type Session } from './session';
const VALUE = [0, 100, 300, 335, 455, 535, 800, 990, 0, 560, 555, 550, 540, 0, 1040, 1240];
const MATE = 1_000_000;
const LIMITS = { easy: 0, normal: 40, hard: 158 };
const distance = (a: number, b: number) =>
  Math.max(Math.abs((a % 9) - (b % 9)), Math.abs(Math.floor(a / 9) - Math.floor(b / 9)));
function evaluate(pos: Position): number {
  const { board, hands, turn } = pos;
  const sente = board.indexOf(KING),
    gote = board.indexOf(-KING);
  let sum = 0;
  for (let i = 0; i < 81; i++) {
    const p = board[i]!;
    if (!p) continue;
    const kind = Math.abs(p),
      side = p > 0 ? 1 : -1;
    const own = side > 0 ? sente : gote,
      enemy = side > 0 ? gote : sente;
    const advance = side > 0 ? 8 - Math.floor(i / 9) : Math.floor(i / 9);
    if (kind === KING) {
      sum -= side * advance * 12;
      continue;
    }
    const near = distance(i, enemy);
    let score = VALUE[kind]! + advance * (kind === PAWN ? 5 : 3);
    if (kind >= 4 && kind <= 5 && distance(i, own) <= 1) score += 22;
    score += (8 - near) * (kind === PAWN ? 2 : 4) + (near <= 2 ? 12 : 0);
    if (kind === PAWN && i % 9 === (side > 0 ? 7 : 1)) score += advance * 3;
    sum += side * score;
  }
  for (const kind of HAND) sum += (hands[1][kind]! - hands[-1][kind]!) * VALUE[kind]!;
  return sum * turn;
}
function priority(pos: Position, m: Move) {
  const target = Math.abs(pos.board[m.to]!);
  const risk = m.from < 0 ? -m.from : Math.abs(pos.board[m.from]!);
  return (
    (target ? VALUE[target]! + VALUE[base(target)]! - VALUE[risk]! / 12 : 0) +
    (m.promote ? VALUE[risk + 8]! - VALUE[risk]! : 0)
  );
}
interface Option {
  m: Move;
  next: Position;
  score: number;
  check: boolean;
}
function bestReply(
  pos: Position,
  depth: number,
  alpha: number,
  beta: number,
  budget: { lists: number },
): number {
  if (entered(pos)) return MATE + depth;
  if (depth === 0 || budget.lists <= 0) return evaluate(pos);
  budget.lists--;
  const moves = legalMoves(pos);
  if (!moves.length) return -MATE - depth;
  moves.sort((a, b) => priority(pos, b) - priority(pos, a));
  let best = -Infinity;
  for (const m of moves) {
    const next = movePiece(pos, m);
    const score = -bestReply(next, depth - 1, -beta, -alpha, budget);
    best = Math.max(best, score);
    alpha = Math.max(alpha, best);
    if (alpha >= beta) break;
  }
  return best;
}
// Check the actual choice at the root. Extending every leaf to look for
// mate is expensive, particularly when both players can drop many pieces.
function allowsMate({ next }: Option): boolean {
  return someLegalMove(next, (reply) => {
    const answer = movePiece(next, reply);
    return inCheck(answer) && !hasMove(answer);
  });
}

export function choose(
  pos: Position,
  difficulty: Difficulty,
  random: () => number,
  previous: readonly string[] = [],
): Move | null {
  const options: Option[] = [];
  const noise = difficulty === 'easy' ? 300 : difficulty === 'normal' ? 45 : 10;
  const seen = new Set(previous);
  for (const m of legalMoves(pos)) {
    const next = movePiece(pos, m);
    const check = inCheck(next);
    if (check && !hasMove(next)) return m;
    const score =
      -evaluate(next) +
      (check ? 28 : 0) +
      random() * noise -
      (seen.has(positionKey(next)) ? 140 : 0);
    options.push({ m, next, score, check });
  }
  if (options.length === 0) return null;
  options.sort((a, b) => b.score - a.score);
  if (difficulty === 'easy') return options[0]!.m;
  const budget = { lists: LIMITS[difficulty] };
  // Compare the same number of plies for every candidate. Cap broad drop
  // positions before starting. Retain checks, escapes and the best captures.
  const shortlist = options.slice(0, difficulty === 'hard' ? 36 : 24);
  for (const option of shortlist) {
    option.score =
      -bestReply(option.next, 1, -Infinity, Infinity, budget) +
      (option.score + evaluate(option.next)) * 0.6;
  }
  shortlist.sort((a, b) => b.score - a.score);
  let best = shortlist[0]!;
  if (difficulty === 'hard') {
    let bestScore = -Infinity;
    for (const option of shortlist.slice(0, 12)) {
      const score = -bestReply(option.next, 2, -Infinity, -bestScore, budget);
      // A partially searched response cannot outrank a completed one.
      if (budget.lists === 0) break;
      if (score > bestScore) {
        bestScore = score;
        best = option;
      }
    }
  }
  if (!allowsMate(best)) return best.m;
  // A material-first shortlist can omit the only king escape amid many drops.
  const king = pos.board.indexOf(pos.turn * KING);
  const escapes = options.slice(shortlist.length).filter((o) => o.m.from === king);
  const safe = [...shortlist, ...escapes].find((o) => o !== best && !allowsMate(o));
  return (safe ?? best).m;
}
export function cpuTurn(
  s: Session,
  random: () => number = createRng(s.seed + ':' + s.moves.length),
): Session {
  if (s.status !== 'playing' || current(s).turn === s.config.side) return s;
  const move = choose(
    current(s),
    s.config.difficulty,
    random,
    s.frames.map((f) => f.key),
  );
  return move ? play(s, move) : s;
}
