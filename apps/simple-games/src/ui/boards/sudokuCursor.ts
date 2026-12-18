/** Odd boards have a single centre, even ones start just above and to
 * its left. The same point is used for Tab entry and the first arrow. */
export function sudokuCentre(size: number): number {
  return Math.floor((size - 1) / 2) * (size + 1);
}

export function sudokuArrow(size: number, current: number | null, key: string): number {
  if (current === null) return sudokuCentre(size);
  switch (key) {
    case 'ArrowUp':
      return current >= size ? current - size : current;
    case 'ArrowDown':
      return current < size * (size - 1) ? current + size : current;
    case 'ArrowLeft':
      return current % size ? current - 1 : current;
    case 'ArrowRight':
      return current % size < size - 1 ? current + 1 : current;
    default:
      return current;
  }
}

export function focusSudokuCell(area: HTMLDivElement | null, index: number) {
  area?.querySelectorAll('button')[index]?.focus();
}
