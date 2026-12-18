import { useLayoutEffect, useRef } from 'react';
import { useDialogDismiss } from './useDialogDismiss';

/**
 * Keep the score in view. Native autoFocus can scroll a long result straight
 * to its action, hiding what happened. Use the game's preferred action only
 * if it fits, otherwise start at the heading and let Tab reach the actions.
 * A game that already dismisses on Escape supplies its own handler.
 */
export function useResultFocus(open: boolean, onDismiss?: () => void) {
  const card = useDialogDismiss(onDismiss, open);
  const focused = useRef<HTMLDivElement | null>(null);

  // Some games need the last result as well as the reveal before mounting.
  // Check the node, but measure and move focus only once per card.
  useLayoutEffect(() => {
    const dialog = card.current;
    if (!open || !dialog || dialog.closest('[hidden], [inert]')) {
      focused.current = null;
      return;
    }
    if (focused.current === dialog) return;
    focused.current = dialog;
    const preferred = dialog.querySelector<HTMLButtonElement>(
      'button[data-result-focus="true"]:enabled',
    );
    if (
      preferred &&
      preferred.getBoundingClientRect().bottom <= dialog.getBoundingClientRect().bottom
    ) {
      preferred.focus({ preventScroll: true });
      return;
    }
    const heading = dialog.querySelector<HTMLElement>('.dialog-title');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  return card;
}
