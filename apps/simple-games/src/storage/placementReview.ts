/**
 * An optional extension of an in-progress save for placement games. One cell
 * per actual move, never the CPU's search or Undo stack. A pre-review save
 * may have a known suffix only, starting at the position where play resumed.
 */
import { asInt, asString, isRecord } from './validate';

interface ReviewStart {
  board: string;
  toMove: 1 | 2;
}
export interface PlacementRecord {
  cells: readonly number[];
  start?: ReviewStart;
}

interface Match {
  board: readonly number[];
  toMove: 1 | 2;
  moveCount: number;
  status: string;
  review: readonly { before: readonly number[]; mover: 1 | 2; placed: number }[];
}

export function encodePlacements({ moveCount, review }: Match): PlacementRecord | undefined {
  const first = review[0];
  if (!first) return undefined;
  const cells = review.map((move) => move.placed);
  if (cells.length === moveCount) return { cells };
  return { cells, start: { board: first.before.join(''), toMove: first.mover } };
}

/** Bad or missing supplemental data must not discard a playable board. */
export function readPlacements(
  raw: unknown,
  moveCount: number,
  size: number,
): PlacementRecord | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.cells)) return undefined;
  const { cells, start } = raw;
  if (moveCount > size || cells.length === 0 || cells.length > moveCount) return undefined;
  for (const cell of cells) if (asInt(cell, 0, size - 1) === null) return undefined;
  if (cells.length === moveCount) return { cells };
  if (!isRecord(start) || (start.toMove !== 1 && start.toMove !== 2)) return undefined;
  const board = asString(start.board, size);
  if (board?.length !== size) return undefined;
  return { cells, start: { board, toMove: start.toMove } };
}

/** Let each game verify legality and resolve turns. The saved position stays
 * authoritative even when a plausible sequence leads to a different board. */
export function restorePlacements<T extends Match>(
  saved: T,
  record: PlacementRecord | undefined,
  startAt: (start: ReviewStart | undefined, moveCount: number) => T | null,
  place: (session: T, cell: number) => T | null,
): T {
  if (!record) return saved;
  let replay = startAt(record.start, saved.moveCount - record.cells.length);
  if (!replay || (record.start && record.start.toMove !== replay.toMove)) return saved;
  for (const cell of record.cells) {
    replay = place(replay, cell);
    if (replay === null) return saved;
  }
  if (
    replay.status !== saved.status ||
    replay.toMove !== saved.toMove ||
    !saved.board.every((piece, index) => piece === replay.board[index])
  )
    return saved;
  return { ...saved, review: replay.review };
}
