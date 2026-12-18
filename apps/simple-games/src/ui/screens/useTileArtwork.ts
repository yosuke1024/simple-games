import { useMemo } from 'react';

export type WatchTile = (tile: HTMLElement, show: () => void) => () => void;

/** Titles and their buttons are always ready. Illustrations outside the
 * first screen wait until they approach it. No scroll listener or per-frame
 * position reads, and no game logic or additional network requests. */
export function useTileArtwork() {
  return useMemo(() => {
    const pending = new Map<Element, () => void>();
    let observer: IntersectionObserver | undefined;
    const watch: WatchTile = (tile, show) => {
      observer ??= new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) pending.get(entry.target)?.();
          }
        },
        { rootMargin: '1200px 0px' },
      );
      pending.set(tile, show);
      observer.observe(tile);
      return () => {
        pending.delete(tile);
        observer?.unobserve(tile);
      };
    };
    // A direct focus jump can cross many screens before the observer
    // runs. Include the rows on both sides, even if the browser scrolls
    // after dispatching focus. Ordinary focus changes cost one lookup.
    const reveal = (anchor?: Element) => {
      if (anchor && !pending.has(anchor)) return;
      const position = anchor?.getBoundingClientRect();
      const top = position ? position.top - window.innerHeight : 0;
      const bottom = (position?.bottom ?? 0) + window.innerHeight;
      for (const [tile, show] of pending) {
        const rect = tile.getBoundingClientRect();
        if (rect.top < bottom + 100 && rect.bottom > top - 100) show();
      }
    };
    return { watch: typeof IntersectionObserver === 'function' ? watch : undefined, reveal };
  }, []);
}
