import { useEffect, useLayoutEffect, useState } from 'react';
import { revealTextField } from '@/ui/revealTextField';

/** Keep the scrollable waiting room above the keyboard without changing native ad policy. */
export function useWaitingViewport(enabled: boolean): number | undefined {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    const update = () => {
      if ((viewport?.scale ?? 1) !== 1) return;
      const available = viewport?.height ?? window.innerHeight;
      setHeight(Number.isFinite(available) && available > 0 ? Math.floor(available) : undefined);
    };
    update();
    viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
    };
  }, [enabled]);
  useLayoutEffect(() => {
    if (!enabled || !height) return;
    // Apply after React has sized the waiting room. A browser may have
    // scrolled the name into view *before* the keyboard reduced its space.
    const body = document.activeElement?.closest<HTMLElement>(
      '.nearby-browser-body, .nearby-local .nearby-scroll',
    );
    if (body) revealTextField(body);
  }, [enabled, height]);
  return enabled ? height : undefined;
}
