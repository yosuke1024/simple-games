/** Check every shape with zero, one or two right-angle turns. The one-cell
 * empty border suffices: any path further out can slide in to that border. */
export interface Point {
  x: number;
  y: number;
}
export type Pair = [number, number];
export interface Grid {
  cols: number;
  rows: number;
  tiles: readonly unknown[];
}
export function point(grid: Grid, i: number): Point {
  return { x: i % grid.cols, y: Math.floor(i / grid.cols) };
}
export function route(grid: Grid, a: number, b: number): Point[] | null {
  if (a === b || !grid.tiles[a] || !grid.tiles[b]) return null;
  const { cols, rows, tiles } = grid;
  const first = point(grid, a),
    last = point(grid, b);
  const free = (x: number, y: number) =>
    x < 0 || x >= cols || y < 0 || y >= rows || !tiles[y * cols + x];
  function straight(p: Point, q: Point) {
    const dx = Math.sign(q.x - p.x),
      dy = Math.sign(q.y - p.y);
    if (dx && dy) return false;
    let x = p.x + dx,
      y = p.y + dy;
    while (x !== q.x || y !== q.y) {
      if (!free(x, y)) return false;
      x += dx;
      y += dy;
    }
    return true;
  }
  if (straight(first, last)) return [first, last];
  for (const p of [
    { x: first.x, y: last.y },
    { x: last.x, y: first.y },
  ]) {
    if (free(p.x, p.y) && straight(first, p) && straight(p, last)) return [first, p, last];
  }
  let shortest: Point[] | null = null,
    length = Infinity;
  function consider(p: Point, q: Point, distance: number) {
    if (distance >= length || !free(p.x, p.y) || !free(q.x, q.y)) return;
    if (straight(first, p) && straight(p, q) && straight(q, last)) {
      shortest = [first, p, q, last];
      length = distance;
    }
  }
  if (first.y !== last.y)
    for (let x = -1; x <= cols; x++) {
      consider(
        { x, y: first.y },
        { x, y: last.y },
        Math.abs(x - first.x) + Math.abs(x - last.x) + Math.abs(first.y - last.y),
      );
    }
  if (first.x !== last.x)
    for (let y = -1; y <= rows; y++) {
      consider(
        { x: first.x, y },
        { x: last.x, y },
        Math.abs(y - first.y) + Math.abs(y - last.y) + Math.abs(first.x - last.x),
      );
    }
  return shortest;
}
