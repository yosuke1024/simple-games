import { useLayoutEffect, useRef } from 'react';

/**
 * A keyboard selection or requested hint can be outside the board window.
 * Only move the board's own scrollport, only when needed. Leave the page,
 * the action bar and the player's focus where they were.
 */
export function useBoardReveal(target: object | number | null, selector: string, partner?: string) {
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const port = area.current;
    if (target === null || !port) return;
    const horizontal = port.scrollWidth > port.clientWidth;
    const vertical = port.scrollHeight > port.clientHeight;
    if (!horizontal && !vertical) return;
    const cell = port.querySelector(selector);
    if (!cell) return;
    revealWithin(port, cell, partner ? (port.querySelector(partner) ?? undefined) : undefined);
  }, [target, selector, partner]);
  return area;
}

/** Leave room for a neighbour without pushing the mark past the other edge.
 * For a two-cell hint, keep both in view on any axis where they fit. */
export function revealWithin(port: HTMLElement, cell: Element, partner?: Element) {
  const view = port.getBoundingClientRect();
  const mark = cell.getBoundingClientRect();
  const other = partner?.getBoundingClientRect();
  let { top, bottom, left, right } = mark;
  if (other) {
    if (Math.max(bottom, other.bottom) - Math.min(top, other.top) <= view.height) {
      top = Math.min(top, other.top);
      bottom = Math.max(bottom, other.bottom);
    }
    if (Math.max(right, other.right) - Math.min(left, other.left) <= view.width) {
      left = Math.min(left, other.left);
      right = Math.max(right, other.right);
    }
  }
  if (port.scrollHeight > port.clientHeight && (top < view.top || bottom > view.bottom)) {
    const edge = top < view.top ? top - view.top : bottom - view.bottom;
    const gap = Math.min(mark.height, Math.max(0, view.height - (bottom - top)));
    port.scrollTop += edge + Math.sign(edge) * gap;
  }
  if (port.scrollWidth > port.clientWidth && (left < view.left || right > view.right)) {
    const edge = left < view.left ? left - view.left : right - view.right;
    const gap = Math.min(mark.width, Math.max(0, view.width - (right - left)));
    port.scrollLeft += edge + Math.sign(edge) * gap;
  }
}
