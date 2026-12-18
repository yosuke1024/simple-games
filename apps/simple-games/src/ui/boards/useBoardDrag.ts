import { useCallback, useEffect, useRef, type PointerEvent } from 'react';

type Board = HTMLCanvasElement | SVGSVGElement;

/**
 * A single controlling pointer. Only its release may commit a shot.
 * Losing the window, capture or visibility cancels the gesture instead.
 */
export function useBoardDrag<T extends Board = HTMLCanvasElement>(
  begin: (event: PointerEvent<T>) => boolean | void,
  move: (event: PointerEvent<T>) => void,
  release?: (event: PointerEvent<T>) => void,
  cancel?: () => void,
) {
  const pointer = useRef<number | null>(null);
  const reset = useCallback(() => {
    if (pointer.current === null) return;
    pointer.current = null;
    cancel?.();
  }, [cancel]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reset]);

  function onPointerDown(event: PointerEvent<T>) {
    if (event.button > 0 || pointer.current !== null || document.hidden) return;
    if (begin(event) === false) return;
    pointer.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // A very short tap may already have ended. Keep handling any events
      // delivered to this board even if the platform cannot capture.
    }
  }

  function onPointerMove(event: PointerEvent<T>) {
    if (event.pointerId === pointer.current) move(event);
  }

  function onPointerUp(event: PointerEvent<T>) {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    release?.(event);
  }

  function onPointerCancel(event: PointerEvent<T>) {
    if (event.pointerId === pointer.current) reset();
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture: onPointerCancel,
  };
}
