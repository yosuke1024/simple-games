import { useEffect, useLayoutEffect, useRef } from 'react';
import { useHardwareBackExit } from '../ui/useHardwareBackExit';

/** Only the visible room handles navigation. An IME's Escape cancels the
 * current composition, and a held key must not also close the next screen. */
export function useNearbyBack(back: () => void, visible: boolean) {
  useHardwareBackExit(back, visible);
  const current = useRef(back);
  useLayoutEffect(() => {
    current.current = back;
  }, [back]);
  useEffect(() => {
    if (!visible) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.repeat
      )
        return;
      event.preventDefault();
      current.current();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [visible]);
}
