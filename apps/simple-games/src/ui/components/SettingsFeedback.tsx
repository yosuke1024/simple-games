import { useLayoutEffect, useRef } from 'react';
import type { MessageKey } from '../../i18n';
import { useSettings } from '../../state/SettingsContext';

export function SaveFailure({ retry, label }: { retry: () => void; label?: string }) {
  return <SettingsFeedback message="settingsSaveFailed" label={label} onRetry={retry} />;
}

export function SettingsFeedback({
  message,
  label,
  onCancel,
  onRetry,
  startY,
}: {
  message: MessageKey;
  label?: string;
  onCancel?: () => void;
  onRetry?: () => void;
  startY?: number;
}) {
  const { t } = useSettings();
  const note = useRef<HTMLDivElement>(null);
  const canRetry = !!onRetry;
  const followY = useRef(startY);
  useLayoutEffect(() => {
    const line = note.current;
    if (!line || !canRetry) return;
    const origin = document.activeElement;
    return () => {
      // Only replace focus we are about to remove. A slow retry can finish
      // after the player has moved on, or a filter can hide the old choice.
      if (!line.contains(document.activeElement)) return;
      const filter = line.closest('.settings-filter');
      const screen = line.closest('.screen');
      if (origin instanceof HTMLElement && origin.tabIndex >= 0 && screen?.contains(origin)) {
        origin.focus();
        return;
      }
      const target =
        filter?.querySelector('input') ??
        screen?.querySelector<HTMLElement>(
          '.settings-select, .game-search-field, .home-header-actions button',
        );
      target?.focus();
    };
  }, [canRetry]);
  useLayoutEffect(() => {
    const line = note.current;
    const active = document.activeElement;
    if (!line || line.closest('.settings-filter')) return;
    if (line.closest('.collection-screen')) {
      // Only follow the tile if the user is still there when the save
      // finishes. A slow write must never pull them away from another task.
      const tile = line.parentElement?.previousElementSibling;
      if (tile && tile === active && tile.matches('.game-cell'))
        line.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    if (
      active === document.body ||
      (message === 'settingsSaveFailed'
        ? active?.closest('.settings-main')
        : line.parentElement?.contains(active))
    ) {
      // Disabling the opener leaves focus on the body. Follow a delayed
      // operation only while the reader stays put, including any movement
      // we made to reveal the progress before the result arrived.
      if (followY.current !== undefined && Math.abs(window.scrollY - followY.current) > 1) return;
      line.scrollIntoView?.({ block: 'nearest' });
      if (followY.current !== undefined) followY.current = window.scrollY;
    }
  }, [message]);
  return (
    <div className="settings-feedback" ref={note}>
      <p className="settings-status" role="status">
        {label && <strong>{label} · </strong>}
        {t(message)}
      </p>
      {(onRetry || onCancel) && (
        <button type="button" className="btn btn-ghost" onClick={onRetry ?? onCancel}>
          {t(onRetry ? 'gameLoadRetry' : 'cancel')}
        </button>
      )}
    </div>
  );
}
