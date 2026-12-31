/** GO_9X9_RULES §1. Black moves first. Coordinates are intersections. */
export type Side = 1 | -1;
export type Stone = Side | 0;
export const PASS = -1;
export const other = (p: Side): Side => (p === 1 ? -1 : 1);
export type Board = Stone[];
export const emptyBoard = (): Board => Array<Stone>(81).fill(0);
export const keyOf = (board: Board) => String.fromCharCode(...board);
export const adjacent = Array.from({ length: 81 }, (_, i) => [
  ...(i >= 9 ? [i - 9] : []),
  ...(i % 9 > 0 ? [i - 1] : []),
  ...(i % 9 < 8 ? [i + 1] : []),
  ...(i < 72 ? [i + 9] : []),
]);
export interface Chain {
  stones: number[];
  liberties: number[];
}
/** Flood along one colour, counting a common breath just once. */
export function group(board: Board, i: number): Chain {
  const seen = new Uint8Array(81);
  const stones = [i],
    liberties: number[] = [];
  seen[i] = 1;
  for (let j = 0; j < stones.length; j++) {
    for (const n of adjacent[stones[j]!]!) {
      if (seen[n]) continue;
      seen[n] = 1;
      if (board[n] === board[i]) stones.push(n);
      else if (board[n] === 0) liberties.push(n);
    }
  }
  return { stones, liberties };
}
export function chains(board: Board): Chain[] {
  const visited = new Uint8Array(81);
  const result: Chain[] = [];
  for (let i = 0; i < 81; i++) {
    if (!board[i] || visited[i]) continue;
    const chain = group(board, i);
    for (const n of chain.stones) visited[n] = 1;
    result.push(chain);
  }
  return result;
}
export type Illegal = 'occupied' | 'suicide' | 'ko';
export interface Placement {
  board: Board;
  key: string;
  taken: number[];
  own: Chain;
}
export function place(
  board: Board,
  turn: Side,
  at: number,
  seen: ReadonlySet<string>,
): Placement | Illegal {
  if (!Number.isInteger(at) || board[at] !== 0) return 'occupied';
  const next = board.slice();
  next[at] = turn;
  const taken: number[] = [];
  for (const n of adjacent[at]!) {
    if (next[n] !== -turn) continue;
    const enemy = group(next, n);
    if (enemy.liberties.length === 0)
      for (const p of enemy.stones) {
        taken.push(p);
        next[p] = 0;
      }
  }
  const own = group(next, at);
  if (own.liberties.length === 0) return 'suicide';
  const key = keyOf(next);
  if (seen.has(key)) return 'ko';
  return { board: next, key, taken, own };
}

export const KOMI = 7.5;
export interface Total {
  stones: number;
  territory: number;
  points: number;
}
export interface Score {
  board: Board;
  territory: Board;
  black: Total;
  white: Total;
}
export function score(position: Board, dead: readonly number[] = []): Score {
  const board = position.slice();
  for (const i of dead) board[i] = 0;
  return countArea(board, false);
}

/**
 * Only show enclosed empty points. With one colour in play (including
 * immediately after a capture) the whole open board can border that colour.
 * A region still open to all four edges is not a useful live estimate.
 * Do not adjudicate dead groups, add stones or award komi in the display.
 */
export function liveTerritory(board: Board) {
  const { territory, black, white } = countArea(board, true);
  return { territory, black: black.territory, white: white.territory };
}

function touchesAllEdges(region: number[]) {
  return (
    region.some((i) => i < 9) &&
    region.some((i) => i >= 72) &&
    region.some((i) => i % 9 === 0) &&
    region.some((i) => i % 9 === 8)
  );
}

function countArea(board: Board, live: boolean): Score {
  const territory = emptyBoard(),
    visited = new Uint8Array(81);
  const black = { stones: 0, territory: 0, points: 0 },
    white = { stones: 0, territory: 0, points: 0 };
  for (let i = 0; i < 81; i++) {
    const stone = board[i];
    if (stone) {
      (stone === 1 ? black : white).stones++;
      continue;
    }
    if (visited[i]) continue;
    let blackEdge = false,
      whiteEdge = false;
    const region = [i];
    visited[i] = 1;
    for (let j = 0; j < region.length; j++)
      for (const n of adjacent[region[j]!]!) {
        if (board[n] === 1) blackEdge = true;
        else if (board[n] === -1) whiteEdge = true;
        else if (!visited[n]) {
          region.push(n);
          visited[n] = 1;
        }
      }
    if (blackEdge === whiteEdge || (live && touchesAllEdges(region))) continue;
    for (const p of region) territory[p] = blackEdge ? 1 : -1;
    (blackEdge ? black : white).territory += region.length;
  }
  black.points = black.stones + black.territory;
  white.points = white.stones + white.territory + KOMI;
  return { board, territory, black, white };
}
