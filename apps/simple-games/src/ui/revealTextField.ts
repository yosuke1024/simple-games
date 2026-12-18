/** Text inputs in a scrollable form. Never move focus or the page, and
 * leave zooming, hidden screens and buttons being pressed alone. */
export function activeTextField(body: HTMLElement) {
  const field = document.activeElement;
  return field instanceof HTMLElement &&
    body.contains(field) &&
    !field.closest('[inert], [hidden]') &&
    field.matches(
      'input:not([type="checkbox"], [type="radio"], [readonly]), textarea:not([readonly])',
    )
    ? field
    : null;
}

/** Reveal only the portion hidden by the header, keyboard or save row. */
export function revealTextField(body: HTMLElement, cover?: Element | null) {
  const field = activeTextField(body);
  const viewport = window.visualViewport;
  if (!field || (viewport?.scale ?? 1) !== 1) return;
  const rect = field.getBoundingClientRect();
  if (!rect.height) return;
  const area = body.getBoundingClientRect();
  // In landscape the keyboard and web anchor can leave just one row.
  const edge = Math.max(area.top, viewport?.offsetTop ?? 0);
  const inset = Math.max(0, Math.min(6, (area.bottom - edge - rect.height) / 2));
  const start = edge + inset;
  const padding = parseFloat(getComputedStyle(body).scrollPaddingBottom) || 0;
  const bottom = Math.min(
    area.bottom - Math.max(6, padding),
    (cover?.getBoundingClientRect().top ?? Infinity) - 6,
  );
  if (rect.top < start) body.scrollTop += Math.floor(rect.top - start);
  else if (rect.bottom > bottom)
    body.scrollTop += Math.ceil(Math.min(rect.bottom - bottom, rect.top - start));
}
