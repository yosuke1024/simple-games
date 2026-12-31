/**
 * Measure just the space left by the toolbar, translated labels and banner.
 * The browser does the layout. No React update or game reset on rotation.
 * CSS size containment keeps children from resizing the box we observe.
 * React 19 calls the ref cleanup on detach, including Strict Mode remounts.
 */
export function measurePlaySpace(element: HTMLElement | null) {
  if (!element || typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    const { width, height } = entry.contentRect;
    element.style.setProperty('--tt-box-width', width + 'px');
    element.style.setProperty('--tt-box-height', height + 'px');
  });
  observer.observe(element);
  return () => observer.disconnect();
}
