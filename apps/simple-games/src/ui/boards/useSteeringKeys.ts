import { useEffect, useRef, type RefObject } from 'react';
import { isEditableTarget } from '../useGameKeys';

/** Held controls for the paddle and ship. Keys sharing a direction can be
 * released independently. A missed keyup on app switch never latches it. */
export function useSteeringKeys(
  board: RefObject<HTMLCanvasElement | null>,
  vertical: boolean,
  enabled: boolean,
  wake?: () => void,
) {
  const keys = useRef({ left: false, right: false, up: false, down: false });
  useEffect(() => {
    if (!enabled) return;
    const held = new Set<string>();
    const sync = () => {
      const k = keys.current;
      k.left = held.has('ArrowLeft') || held.has('KeyA');
      k.right = held.has('ArrowRight') || held.has('KeyD');
      k.up = held.has('ArrowUp') || held.has('KeyW');
      k.down = held.has('ArrowDown') || held.has('KeyS');
    };
    const clear = () => {
      held.clear();
      sync();
    };
    const keyOf = (event: KeyboardEvent) =>
      event.key?.startsWith('Arrow') ? event.key : event.code;
    const down = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        isEditableTarget(event.target) ||
        document.hidden
      )
        return;
      const code = keyOf(event);
      if (
        !['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(code) &&
        !(vertical && ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(code))
      )
        return;
      event.preventDefault();
      if (event.repeat) return;
      // After steering away from Retry, Space belongs to the board.
      if (event.target instanceof HTMLButtonElement) board.current?.focus({ preventScroll: true });
      held.add(code);
      sync();
      wake?.();
    };
    const up = (event: KeyboardEvent) => {
      if (held.delete(keyOf(event))) {
        sync();
        wake?.();
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      clear();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [board, vertical, wake, enabled]);
  return keys;
}
