/** Row-major grid indices along a line segment. Two samples per cell,
 * ignoring points outside the grid. Input, taps, undo and cancellation
 * belong to each board. Coordinates are in the space of the measured rect. */
export function cellsBetween(
  width: number,
  height: number,
  rect: DOMRect,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
): number[] {
  const cellWidth = rect.width / width;
  const cellHeight = rect.height / height;
  const fromCol = (fromX - rect.left) / cellWidth;
  const fromRow = (fromY - rect.top) / cellHeight;
  const toCol = (toX - rect.left) / cellWidth;
  const toRow = (toY - rect.top) / cellHeight;
  const span = Math.max(Math.abs(toCol - fromCol), Math.abs(toRow - fromRow));
  if (!Number.isFinite(span)) return [];
  const steps = Math.max(1, Math.ceil(span * 2));
  const out: number[] = [];
  let previous = -1;
  for (let step = 1; step <= steps; step++) {
    const col = Math.floor(fromCol + ((toCol - fromCol) * step) / steps);
    const row = Math.floor(fromRow + ((toRow - fromRow) * step) / steps);
    if (col < 0 || col >= width || row < 0 || row >= height) continue;
    const index = row * width + col;
    if (index === previous) continue;
    previous = index;
    out.push(index);
  }
  return out;
}
