import { useCallback, useEffect, useRef, useState } from 'react';
import type { NearbyGameId } from './gameTypes';
import {
  armNearbyNotification,
  clearNearbyNotification,
  currentNearbyNotificationTarget,
  matchNotifications,
  matchNotificationsAvailable,
} from './notifications';
import { useNearbyText } from './i18n';

/** Per-gathering opt-in. An OS prompt happens on the checkbox gesture, never on resume. */
export function useNearbyNotifications(game: NearbyGameId, title: string) {
  const n = useNearbyText();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'matchNotifyPermission' | 'matchNotifyUnavailable' | null>(
    null,
  );
  const live = useRef(true);
  const generation = useRef(0);
  const lease = useRef<string | null>(null);
  const clear = useCallback(async () => {
    const id = lease.current;
    lease.current = null;
    if (id) await clearNearbyNotification(id).catch(() => undefined);
  }, []);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      // Cancel whichever permission/arming operation is pending at unmount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;
      void clear();
    };
  }, [clear]);
  const toggle = async (checked: boolean) => {
    if (busy) return;
    const attempt = ++generation.current;
    setNotice(null);
    if (!checked) {
      setEnabled(false);
      await clear();
      return;
    }
    setBusy(true);
    try {
      const result = await matchNotifications.requestPermission({ online: false });
      if (!live.current || generation.current !== attempt) return;
      setEnabled(result.permission === 'granted');
      if (result.permission !== 'granted') setNotice('matchNotifyPermission');
    } catch {
      if (live.current && generation.current === attempt) setNotice('matchNotifyUnavailable');
    } finally {
      if (live.current && generation.current === attempt) setBusy(false);
    }
  };
  const arm = async () => {
    await clear();
    if (!live.current || !enabled || !matchNotificationsAvailable()) return;
    const attempt = generation.current;
    try {
      const status = await matchNotifications.getStatus();
      if (!live.current || attempt !== generation.current) return;
      if (status.permission !== 'granted') {
        setEnabled(false);
        setNotice('matchNotifyPermission');
        return;
      }
      const operation = armNearbyNotification(game, { title, body: n('matchNotifyBody') });
      // Own the lease before the asynchronous native call so unmount can cancel it.
      lease.current = currentNearbyNotificationTarget()?.sessionId ?? null;
      await operation;
    } catch {
      if (live.current) setNotice('matchNotifyUnavailable');
    }
  };
  const control = matchNotificationsAvailable() ? (
    <>
      <label className="nearby-check">
        <input
          type="checkbox"
          checked={enabled}
          disabled={busy}
          onChange={(event) => void toggle(event.target.checked)}
        />
        {n('matchNotifyRequests')}
      </label>
      {notice ? (
        <p role="status" className="nearby-note">
          {n(notice)}
        </p>
      ) : null}
    </>
  ) : null;
  return { enabled, busy, arm, clear, control };
}
