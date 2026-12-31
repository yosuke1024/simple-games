import { createRng, shuffled } from './rng';
import { route, type Pair } from './path';
export * from './path';

export const LEVELS = 100;
export const FACES = [
  'o1',
  'o2',
  'o3',
  'o4',
  'o5',
  'o6',
  'o7',
  'o8',
  'o9',
  'b1',
  'b2',
  'b3',
  'b4',
  'b5',
  'b6',
  'b7',
  'b8',
  'b9',
  'c1',
  'c2',
  'c3',
  'c4',
  'c5',
  'c6',
  'c7',
  'c8',
  'c9',
  'we',
  'ws',
  'ww',
  'wn',
  'dr',
  'dg',
  'dw',
] as const;
export type Face = (typeof FACES)[number];
export type Mode = 'level' | 'daily';
export interface Session {
  mode: Mode;
  level: number;
  dailyDate: string | null;
  rows: number;
  cols: number;
  initial: Face[];
  tiles: (Face | null)[];
  history: Pair[];
  hintsUsed: number;
  elapsedSeconds: number;
  status: 'playing' | 'won';
}
function dimensions(level: number): [number, number] {
  if (level <= 4) return [4, 4];
  if (level <= 12) return [5, 4];
  if (level <= 22) return [6, 4];
  if (level <= 32) return [6, 5];
  if (level <= 45) return [6, 6];
  if (level <= 60) return [7, 6];
  if (level <= 74) return [8, 6];
  if (level <= 85) return [8, 7];
  return [8, 8];
}
/** Deal in removal order. Every face is assigned once, so taking any other
 * legal pair early can only open paths for the remaining solution. */
function deal(rows: number, cols: number, level: number, seed: string): Face[] {
  const random = createRng(seed);
  const faces = shuffled(FACES, random);
  const size = rows * cols;
  const initial = Array<Face>(size);
  const tiles = Array<boolean>(size).fill(true);
  const grid = { tiles, rows, cols };
  let left = Array.from({ length: size }, (_, i) => i);
  while (left.length) {
    // The first two in row order can always connect, either on their own
    // row or by going above both of their columns.
    let a = left[0]!,
      b = left[1]!;
    for (let t = 0; t < 18; t++) {
      const p = left[Math.floor(random() * left.length)]!;
      const q = left[Math.floor(random() * left.length)]!;
      const path = route(grid, p, q);
      if (!path) continue;
      a = p;
      b = q;
      if (path.length >= (level <= 4 ? 2 : level <= 36 ? 3 : 4)) break;
    }
    const face = faces.pop()!;
    initial[a] = face;
    initial[b] = face;
    tiles[a] = tiles[b] = false;
    left = left.filter((i) => tiles[i]);
  }
  return initial;
}
export function start(level: number, dailyDate: string | null = null): Session {
  const [rows, cols] = dimensions(level);
  const initial = deal(rows, cols, level, 'shisen:1:' + (dailyDate ?? level));
  return {
    mode: dailyDate ? 'daily' : 'level',
    level,
    dailyDate,
    rows,
    cols,
    initial,
    tiles: initial.slice(),
    history: [],
    hintsUsed: 0,
    elapsedSeconds: 0,
    status: 'playing',
  };
}
export const dailyLevel = (_date: string) => 100;
export function pathFor(s: Session, a: number, b: number) {
  return s.tiles[a] && s.tiles[a] === s.tiles[b] ? route(s, a, b) : null;
}
export function hint(s: Session, selected: number | null = null): Pair | null {
  // Each face occurs exactly twice. Prefer the partner of the tile the
  // player is studying, even if they picked the second one in row order.
  if (selected !== null && s.tiles[selected]) {
    const mate = s.tiles.findIndex((f, i) => i !== selected && f === s.tiles[selected]);
    if (mate !== -1 && route(s, selected, mate)) return [selected, mate];
  }
  for (let a = 0; a < s.tiles.length; a++) {
    const face = s.tiles[a];
    if (!face) continue;
    const b = s.tiles.indexOf(face, a + 1);
    if (b >= 0 && route(s, a, b)) return [a, b];
  }
  return null;
}
export function removePair(s: Session, a: number, b: number): Session {
  if (!pathFor(s, a, b)) return s;
  const tiles = s.tiles.slice();
  tiles[a] = null;
  tiles[b] = null;
  const history = [...s.history, [a, b] as Pair];
  return { ...s, tiles, history, status: history.length * 2 === tiles.length ? 'won' : 'playing' };
}
export function undo(s: Session): Session {
  const last = s.history[s.history.length - 1];
  if (!last || s.status !== 'playing') return s;
  const tiles = s.tiles.slice();
  for (const i of last) tiles[i] = s.initial[i]!;
  return { ...s, tiles, history: s.history.slice(0, -1) };
}
export const resultValue = (s: Session) => Math.max(1, s.elapsedSeconds);
