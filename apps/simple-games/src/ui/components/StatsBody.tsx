import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useSettings } from '@/state/SettingsContext';

/** Expose a long record to the keyboard on browsers that skip scrollable
 * text. A short record needs no extra Tab stop. */
export function StatsBody({ children }: { children: ReactNode }) {
  const { t } = useSettings();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) return;
    const update = () => {
      body.tabIndex = body.scrollHeight > body.clientHeight ? 0 : -1;
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(body);
    for (const section of body.children) observer.observe(section);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="stats-body" role="region" aria-label={t('statistics')}>
      {children}
    </div>
  );
}
