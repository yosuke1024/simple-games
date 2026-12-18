import { activeTextField, revealTextField } from '@/ui/revealTextField';

/**
 * Some WebViews shrink the whole page for a keyboard, others just the
 * visible viewport. Only reserve the overlap with the existing scroll
 * area. Moving the document itself would also move Back and the ad slot.
 */
export function watchClubEditor(root: HTMLElement) {
  const body = root.querySelector<HTMLElement>('.club-body')!;
  const viewport = window.visualViewport;
  let frame = 0;
  let watching = false;

  function update() {
    frame = 0;
    // Let the user pan a magnified page freely.
    if (viewport && ((viewport.scale ?? 1) !== 1 || viewport.height <= 0)) return;
    const field = activeTextField(body);
    if (!field && !body.style.marginBottom) return;

    const top = viewport?.offsetTop ?? 0;
    const edge = top + (viewport?.height ?? window.innerHeight);
    const reserve = parseFloat(getComputedStyle(root).paddingBottom) || 0;
    const overlap = Math.floor(root.getBoundingClientRect().bottom - reserve - edge);
    body.style.marginBottom = overlap > 0 ? overlap + 'px' : '';
    if (field) revealTextField(body, body.querySelector('.club-save[data-edited]'));
  }

  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }

  function focus() {
    if (!activeTextField(body)) return;
    if (!watching) {
      watching = true;
      window.addEventListener('resize', schedule);
      viewport?.addEventListener('resize', schedule);
      viewport?.addEventListener('scroll', schedule);
    }
    schedule();
  }

  body.addEventListener('focusin', focus);
  focus();
  return () => {
    body.removeEventListener('focusin', focus);
    if (!watching) return;
    window.removeEventListener('resize', schedule);
    viewport?.removeEventListener('resize', schedule);
    viewport?.removeEventListener('scroll', schedule);
    if (frame) window.cancelAnimationFrame(frame);
    body.style.marginBottom = '';
  };
}
