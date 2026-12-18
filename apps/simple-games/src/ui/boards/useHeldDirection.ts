import { useCallback, useEffect, useRef } from 'react';

type Direction = -1 | 0 | 1;
type PressId = number | string;

/** The last direction still held wins. A new finger or a different key
 * can steer temporarily without cancelling the original press. A game can
 * read the current direction at each step, or receive just the changes. */
export function useHeldDirection(enabled: boolean, steer?: (value: Direction) => void) {
  const held = useRef<{ id: PressId; direction: -1 | 1 }[]>([]);
  const direction = useRef<Direction>(0);

  const sync = useCallback(() => {
    const list = held.current;
    const value = list[list.length - 1]?.direction ?? 0;
    if (direction.current === value) return;
    direction.current = value;
    steer?.(value);
  }, [steer]);

  function hold(id: PressId, value: -1 | 1) {
    if (!enabled || document.hidden || held.current.some((entry) => entry.id === id)) return;
    held.current.push({ id, direction: value });
    sync();
  }

  const release = useCallback(
    (id: PressId) => {
      const index = held.current.findIndex((entry) => entry.id === id);
      if (index === -1) return;
      held.current.splice(index, 1);
      sync();
    },
    [sync],
  );

  const clear = useCallback(() => {
    held.current.length = 0;
    sync();
  }, [sync]);

  useEffect(() => {
    if (!enabled) return;
    const keyUp = (event: KeyboardEvent) => release(event.code || event.key.toLowerCase());
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
      clear();
    };
  }, [enabled, release, clear]);
  return { direction, hold, release, clear };
}
