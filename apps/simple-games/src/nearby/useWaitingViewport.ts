import { useEffect, useState } from 'react';

/** Keep the scrollable waiting room above the keyboard without changing native ad policy. */
export function useWaitingViewport(enabled: boolean): number | undefined {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    const update = () => {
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
  return enabled ? height : undefined;
}
