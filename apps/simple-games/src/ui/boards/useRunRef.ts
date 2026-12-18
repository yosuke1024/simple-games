import { useRef, type RefObject } from 'react';

/** The board is keyed by attempt. Build its simulation once, even when the
 * HUD publishes a new score every few frames. Keep the latest state only. */
export function useRunRef<T extends object>(create: () => T): RefObject<T> {
  const ref = useRef<T | null>(null);
  if (ref.current === null) ref.current = create();
  return ref as RefObject<T>;
}
