import type { Session } from './index';
import { hashSeed } from './rng';

// Only the initial deal identifies the puzzle. Use fixed two-character faces.
export function boardDigestOf(s: Session): string {
  const board = s.cols + 'x' + s.rows + ':' + s.initial.join('');
  return 'sz1:' + hashSeed(board).toString(16).padStart(8, '0');
}
