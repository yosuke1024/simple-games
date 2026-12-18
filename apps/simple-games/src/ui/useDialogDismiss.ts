/* The keyboard half of the shell's two dialogs, ConfirmDialog and the ↻'s
   RestartDialog, and of the Club's RemoveDialog (docs/ARCHITECTURE.md「モーダルの間、盤面は inert」): Escape
   answers exactly as Cancel does, and closing hands the focus back to the
   control that opened the dialog — the ↻ in a game's top bar, a row in
   Settings — so a keyboard or screen-reader user keeps their place instead of
   starting again from the top of the page.

   Call it from a component that exists only while the dialog is open. The
   opener is read on that component's first render, because by the time any
   effect runs, Cancel's autoFocus has already moved the focus into the dialog.
   A press that does not focus the button
   it presses — a click or a tap in WebKit (Safari, every iOS browser) —
   leaves no opener, and then nothing here hands the focus back; a game that
   wants it on the ↻ even then places it itself (the web-beta Snake does).

   - Escape is taken on the window in the capture phase, before the document
     or anything in it sees it, and goes no further: a `useGameKeys` listener
     left attached behind a `blocked` guard (2048's shape) or an arcade
     board's raw keydown listener never also answers the key that closed the
     dialog. A game that clears a selection with Escape only sees the
     next press, after its dialog closes.
   - The focus goes back only when it would otherwise be lost (on the body, or
     on a node the dialog took away with it). If whatever ran on close put it
     somewhere on purpose, it stays there; an opener that has left the page (a
     confirm that navigated away, a sheet that re-rendered) is skipped. This
     runs in the card's passive cleanup, so "on purpose" means before it: an
     autoFocus, or a layout effect (Peg Solitaire's and Snake's new board).
   - The listener is released when the dialog closes or unmounts
     (docs/GAME_LIFECYCLE.md). */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// Keep the native subscription on the screen that owns it. A retained
// Nearby room can have a mounted dialog behind another screen. It must not
// receive that screen's Back, Tab or Escape.
const questions = new Map<HTMLElement, () => void>();
function visible(element: HTMLElement) {
  return element.isConnected && !element.closest('[hidden], [inert]');
}
export function dismissActiveDialog(): boolean {
  let cancel: (() => void) | undefined;
  for (const [element, onCancel] of questions) {
    if (visible(element)) cancel = onCancel;
  }
  if (!cancel) return false;
  cancel();
  return true;
}

/**
 * Limit Tab to this dialog. The action sheet owns its return focus separately,
 * since unpinning may remove the very button that opened it.
 */
export function useDialogKeys(onCancel: (() => void) | undefined, open = true) {
  const card = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  const dismissible = !!onCancel;
  useLayoutEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);

  useLayoutEffect(() => {
    const element = card.current;
    if (!open || !element || !dismissible) return;
    questions.set(element, () => cancelRef.current?.());
    return () => {
      questions.delete(element);
    };
  }, [open, dismissible]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const dialog = card.current;
      if (!dialog || !visible(dialog)) return;
      // A held key that finished a board must not also activate the focused
      // action on the card that just replaced it.
      if (
        event.repeat &&
        (event.key === 'Enter' || event.key === ' ') &&
        event.target instanceof HTMLButtonElement &&
        dialog.contains(event.target)
      ) {
        event.preventDefault();
        return;
      }
      if (event.key === 'Escape' && cancelRef.current) {
        event.preventDefault();
        event.stopPropagation();
        cancelRef.current();
        return;
      }
      if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
      const active = document.activeElement;
      const controls = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:enabled, a[href], input:enabled, select:enabled, textarea:enabled',
        ),
      ).filter((control) => control.tabIndex >= 0 && visible(control));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      // Some results focus a heading before any action is visible.
      if (
        !(active instanceof HTMLElement) ||
        !controls.includes(active) ||
        active === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        event.stopPropagation();
        (event.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);
  return card;
}

export function useDialogDismiss(onCancel: (() => void) | undefined, open = true) {
  const [opener] = useState(() => {
    if (!open || !onCancel) return null;
    const active = document.activeElement;
    return active instanceof HTMLElement && active !== document.body ? active : null;
  });
  const card = useDialogKeys(onCancel, open);

  useEffect(
    () => () => {
      const active = document.activeElement;
      const lost = active === null || active === document.body || !active.isConnected;
      if (lost && opener && visible(opener)) opener.focus();
    },
    [opener],
  );
  return card;
}
