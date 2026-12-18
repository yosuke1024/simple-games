import { useEffect, useMemo, type DOMAttributes } from 'react';
import { findAvailableGame } from '../../app/gameChannel';
import type { GameDefinition } from '../../app/registry';

export const GAME_MENU_PRESS_MS = 450;
// WebKit may cancel the pointer after just 10px of ordinary thumb drift.
// Keep the touch stream, but a real scroll needs a much smaller allowance.
export const GAME_MENU_MOVE_PX = 24;
export const GAME_MENU_SCROLL_PX = 8;

type ShowMenu = (game: GameDefinition, trigger: HTMLButtonElement, midPress: boolean) => void;
type Button = HTMLButtonElement;
type Point = { clientX: number; clientY: number };

/** One possible hold for the whole shelf. Share the handlers, and listen
 * for interruption outside the button only while that hold is active. */
function createPress(onMenu: ShowMenu) {
  let press: {
    button: Button;
    x: number;
    y: number;
    scroll: number;
    timer: number;
    cancelled: boolean;
  } | null = null;

  function cancel() {
    if (!press) return;
    window.clearTimeout(press.timer);
    press = null;
    window.removeEventListener('scroll', checkScroll, true);
    window.removeEventListener('pointerdown', cancel, true);
    window.removeEventListener('pointerup', cancel, true);
    window.removeEventListener('keydown', cancel, true);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('pagehide', cancel);
    document.removeEventListener('visibilitychange', cancel);
  }

  function checkScroll() {
    if (press && Math.abs(window.scrollY - press.scroll) > GAME_MENU_SCROLL_PX) cancel();
  }

  function move({ clientX, clientY }: Point) {
    if (press && Math.hypot(clientX - press.x, clientY - press.y) > GAME_MENU_MOVE_PX) cancel();
  }

  function show(button: Button, midPress: boolean) {
    cancel();
    // Changing search or folding the category can remove the tile mid-hold.
    if (!button.isConnected || button.closest('[hidden]') || document.hidden) return;
    const game = findAvailableGame(button.dataset.gameId ?? '');
    if (game) onMenu(game, button, midPress);
  }

  function arm(button: Button, { clientX, clientY }: Point) {
    cancel();
    press = {
      button,
      x: clientX,
      y: clientY,
      scroll: window.scrollY,
      cancelled: false,
      timer: window.setTimeout(() => {
        // A scroll event can be queued behind the timer on a busy WebView.
        checkScroll();
        if (button.closest('[inert]')) return cancel();
        if (press?.button === button) show(button, !press.cancelled);
      }, GAME_MENU_PRESS_MS),
    };
    window.addEventListener('scroll', checkScroll, true);
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('pointerup', cancel, true);
    window.addEventListener('keydown', cancel, true);
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', cancel);
  }

  const events: DOMAttributes<Button> = {
    onPointerDown(event) {
      if (event.button <= 0) arm(event.currentTarget, event);
    },
    onTouchStart(event) {
      // Some iOS devices deliver only the touch stream below the fold.
      if (event.touches.length > 1) return cancel();
      const touch = event.touches[0];
      if (touch && !press) arm(event.currentTarget, touch);
    },
    onTouchMove(event) {
      if (event.touches.length > 1) return cancel();
      const touch = event.touches[0];
      if (touch) move(touch);
    },
    onPointerMove: move,
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    onPointerLeave(event) {
      if (event.pointerType !== 'touch') cancel();
    },
    onPointerCancel(event) {
      // On iOS this can happen during a valid hold. The finger is still
      // down, but there will be no trailing click for the sheet to absorb.
      if (event.pointerType !== 'touch') cancel();
      else if (press) press.cancelled = true;
    },
    onContextMenu(event) {
      // Right click or menu key, plus macOS ctrl+click with a click to come.
      event.preventDefault();
      show(event.currentTarget, press?.button === event.currentTarget);
    },
  };

  return { cancel, events };
}

export function useTilePress(onMenu: ShowMenu) {
  const press = useMemo(() => createPress(onMenu), [onMenu]);

  // Keep one passive window listener for all of the document (issue #120).
  // On iPhone 11 / iOS 26.6, buttons beyond the one-viewport React root
  // otherwise missed pointerdown and the 450ms hold started late. This also
  // cancels a hold if another finger lands outside the first tile.
  useEffect(() => {
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length > 1) press.cancel();
    };
    window.addEventListener('touchstart', onTouch, { capture: true, passive: true });
    return () => {
      press.cancel();
      window.removeEventListener('touchstart', onTouch, { capture: true });
    };
  }, [press]);

  return press;
}
