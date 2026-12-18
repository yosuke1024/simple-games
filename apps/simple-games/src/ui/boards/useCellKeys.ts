import { useRef, type FocusEvent, type KeyboardEvent } from 'react';

interface Drag {
  move: (from: number, to: number, extend: boolean) => boolean;
  end?: (from: number, to: number, commit: boolean) => void;
}

/**
 * One Tab entry for a row-major grid of buttons. On tap-only puzzles skip
 * fixed clues. On region puzzles Shift+arrows walk the same orthogonal
 * stroke as a finger. Each game decides what is committed on release.
 */
export function useCellKeys(columns: number | ((grid: HTMLDivElement) => number), drag?: Drag) {
  const stroke = useRef<{ from: number; to: number; wrote: boolean } | null>(null);

  function finish(commit: boolean) {
    const current = stroke.current;
    stroke.current = null;
    if (current) drag?.end?.(current.from, current.to, commit);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.key === 'Shift') return;
    const drawing = drag && event.shiftKey && event.key.startsWith('Arrow');
    if (!drawing || event.altKey || event.ctrlKey || event.metaKey) finish(false);
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.nativeEvent.isComposing ||
      (!drawing && event.shiftKey) ||
      event.currentTarget.closest('[inert]')
    )
      return;

    if (!event.key.startsWith('Arrow') && event.key !== 'Home' && event.key !== 'End') return;
    // Non-playable positions in a sparse grid still occupy a column.
    const cells = Array.from(event.currentTarget.querySelectorAll('button,[data-cell-gap]'));
    let from = cells.findIndex((button) => button === event.target);
    if (from < 0) return;
    const width = typeof columns === 'number' ? columns : columns(event.currentTarget);
    let delta: number;
    switch (event.key) {
      case 'ArrowLeft':
        delta = -1;
        break;
      case 'ArrowRight':
        delta = 1;
        break;
      case 'ArrowUp':
        delta = -width;
        break;
      case 'ArrowDown':
        delta = width;
        break;
      case 'Home':
        from = -1;
        delta = 1;
        break;
      case 'End':
        from = cells.length;
        delta = -1;
        break;
      default:
        return;
    }
    event.preventDefault();
    if (drawing && event.repeat) return;
    const to = from + delta;
    if (
      drag &&
      event.key.startsWith('Arrow') &&
      Math.abs(delta) === 1 &&
      Math.floor(to / width) !== Math.floor(from / width)
    )
      return;
    for (let i = to; i >= 0 && i < cells.length; i += delta) {
      const cell = cells[i]!;
      if (!(cell instanceof HTMLButtonElement) || cell.disabled) continue;
      if (drawing && drag) {
        const run = stroke.current ?? { from, to: i, wrote: false };
        run.to = i;
        if (drag.move(run.from, i, run.wrote)) run.wrote = true;
        stroke.current = run;
      }
      cell.focus();
      return;
    }
  }

  return {
    onKeyDown,
    onFocus(event: FocusEvent<HTMLDivElement>) {
      const to = event.target;
      if (!(to instanceof HTMLButtonElement) || to.tabIndex === 0) return;
      const current = event.currentTarget.querySelector('button[tabindex="0"]');
      if (current instanceof HTMLButtonElement) current.tabIndex = -1;
      to.tabIndex = 0;
    },
    onKeyUp(event: KeyboardEvent<HTMLDivElement>) {
      if (event.key === 'Shift') finish(!event.currentTarget.closest('[inert]'));
    },
    onBlur(event: FocusEvent<HTMLDivElement>) {
      if (
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)
      )
        finish(false);
    },
    onPointerDownCapture: () => finish(false),
    'aria-keyshortcuts': drag
      ? 'Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown'
      : undefined,
  };
}
