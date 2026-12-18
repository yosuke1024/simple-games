import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

/** One deliberate press per turn. Holding Enter must not confirm a
 * two-tap move, play again after a reply, or undo several turns. */
export function preventRepeatActivation(event: ReactKeyboardEvent<HTMLElement>): void {
  if (!event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
  if (!isEditableTarget(event.target)) event.preventDefault();
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
