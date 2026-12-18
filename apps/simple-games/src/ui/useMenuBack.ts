import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { chromeMenuOpen } from '../services/chrome/web/host';
import { isEditableTarget } from './keyboard';

/**
 * Settings and game homes share the same way out. Enter the app's header
 * ahead of its first button. A return from a subpage keeps its own focus.
 */
export function useMenuBack(onBack: () => void, returnPlace?: RefObject<unknown> | null) {
  const header = useMenuEscape(onBack);
  useLayoutEffect(() => {
    if (!returnPlace?.current) header.current?.focus({ preventScroll: true });
  }, [header, returnPlace]);
  return header;
}

/** A slow load and its error screen can also go back, without moving focus. */
export function useMenuEscape<T extends HTMLElement = HTMLElement>(
  onBack: () => void,
  active = true,
) {
  const surface = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    // After dialog capture and the favorite picker's own handler, before
    // the site's window listener can scroll back to its menu button.
    function escape(event: KeyboardEvent) {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        document.fullscreenElement ||
        !surface.current ||
        surface.current.closest('[hidden], [inert]') ||
        (import.meta.env.MODE === 'web' && chromeMenuOpen())
      )
        return;
      event.stopPropagation();
      if (event.repeat || isEditableTarget(event.target)) return;
      event.preventDefault();
      onBack();
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [active, onBack]);
  return surface;
}
