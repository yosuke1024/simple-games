import { useLayoutEffect, useRef } from 'react';
import { useCellKeys } from './boards/useCellKeys';
import { revealWithin } from './useBoardReveal';

function levelColumns(grid: HTMLDivElement) {
  return Number(getComputedStyle(grid).getPropertyValue('--level-columns')) || 5;
}

/**
 * Open a long list at the same level the home offers. Keep focus where the
 * player left it, and let a manually scrolled list stay put on re-render.
 * A tiered list has its own Tab stop in each grid, no single current level.
 */
export function useLevelList() {
  const listRef = useRef<HTMLDivElement>(null);
  const gridKeys = useCellKeys(levelColumns);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const current = list.querySelector('[aria-current="step"]');
    let lastTop = list.scrollTop;
    function reveal(list: HTMLDivElement) {
      const target =
        list.querySelector('button:focus') ?? (list.scrollTop === lastTop ? current : null);
      if (!target) return;
      revealWithin(list, target);
      lastTop = list.scrollTop;
    }
    reveal(list);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => reveal(list));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return { listRef, gridKeys };
}
