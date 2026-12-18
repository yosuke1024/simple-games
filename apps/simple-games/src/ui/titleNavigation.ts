import type { KeyboardEvent } from 'react';

const ITEM = '.game-cell, .game-row, .favorite-pick';

export function focusTitle(button?: HTMLElement | null) {
  button?.focus({ preventScroll: true });
  button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

/** Optional shortcuts on the focused controls only. Keep every native
 * button in document/Tab order, including the final incomplete row. */
export function navigateTitles(
  event: KeyboardEvent<HTMLElement>,
  searchFrom?: (button: HTMLButtonElement) => void,
) {
  const { key, currentTarget: root, target } = event;
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    event.keyCode === 229 ||
    !(target instanceof HTMLElement) ||
    !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', '/'].includes(key)
  )
    return;

  if (target.matches('.game-search-field')) {
    if (key !== 'ArrowDown') return;
    const first = document
      .getElementById(target.getAttribute('aria-controls') ?? '')
      ?.querySelector<HTMLElement>(ITEM);
    if (first) {
      event.preventDefault();
      focusTitle(first);
    }
    return;
  }

  if (!(target instanceof HTMLButtonElement)) return;
  const heading = target.matches('.category-toggle');
  if (!heading && !target.matches(ITEM)) return;
  const field = () => root.querySelector<HTMLInputElement>('.game-search-field');
  if (key === '/') {
    if (heading || event.repeat) return;
    const input = field();
    if (!input && !searchFrom) return;
    event.preventDefault();
    if (input) input.focus();
    else searchFrom?.(target);
    return;
  }

  const group = heading ? root : target.parentElement;
  if (!group) return;
  const items = Array.from(
    group.querySelectorAll<HTMLButtonElement>(heading ? '.category-toggle' : ITEM),
  );
  const index = items.indexOf(target);
  if (index < 0) return;
  let next: HTMLElement | null | undefined;
  if (key === 'Home') next = items[0];
  else if (key === 'End') next = items[items.length - 1];
  else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    if (!heading) next = items[index + (key === 'ArrowLeft' ? -1 : 1)];
  } else {
    // Measure on demand so browser zoom, rotation and any column counts
    // in the two pickers need neither a resize listener nor duplicate CSS.
    const firstTop = items[0]!.offsetTop;
    const nextRow = items.findIndex((item) => item.offsetTop !== firstTop);
    const columns = heading ? 1 : nextRow > 0 ? nextRow : items.length;
    const row = index - (index % columns);
    if (key === 'ArrowUp') {
      next =
        items[index - columns] ??
        field() ??
        target.closest('.game-category')?.querySelector<HTMLElement>('.category-toggle');
    } else if (row + columns < items.length) {
      next = items[Math.min(items.length - 1, index + columns)];
    } else if (!heading) {
      next = target
        .closest('.game-category')
        ?.nextElementSibling?.querySelector<HTMLElement>('.category-toggle');
    }
  }
  if (next) {
    event.preventDefault();
    focusTitle(next);
  }
}
