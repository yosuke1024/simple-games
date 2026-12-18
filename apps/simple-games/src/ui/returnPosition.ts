/** Visible document space after safe areas and the web anchor. */
export function visiblePageBounds() {
  const viewport = getComputedStyle(document.documentElement);
  return {
    top: parseFloat(viewport.scrollPaddingTop) || 0,
    bottom: window.innerHeight - (parseFloat(viewport.scrollPaddingBottom) || 0),
  };
}

/**
 * Keep the selected item where the player tapped it. If the screen rotated
 * or another row appeared, fit the entire target above the reserved inset.
 */
export function returnPosition(target: HTMLElement, place: { top: number; atStart: boolean }) {
  const rect = target.getBoundingClientRect();
  const top = rect.top + window.scrollY;
  const { top: first, bottom } = visiblePageBounds();
  if (place.atStart && top + rect.height <= bottom) return 0;
  const position = Math.max(first, Math.min(place.top, bottom - rect.height));
  return Math.max(0, top - position);
}
