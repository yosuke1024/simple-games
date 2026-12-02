import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import type { OnlineNotificationSetup, OnlineNotificationToken } from '@/ui/clubOnlineBridge';
import { useNearbyText } from './i18n';
import { matchNotifications, matchNotificationsAvailable } from './notifications';

export interface OnlineNotificationChoiceProps {
  value?: OnlineNotificationSetup;
  disabled: boolean;
  prepare(): Promise<boolean>;
  register(token: OnlineNotificationToken, locale: string): Promise<string>;
  onChange(value?: OnlineNotificationSetup): void;
  onBusy(value: boolean): void;
}

/** Permission and registration happen only after this recruitment's explicit opt-in. */
export function OnlineNotificationChoice({
  value,
  disabled,
  prepare,
  register,
  onChange,
  onBusy,
}: OnlineNotificationChoiceProps) {
  const n = useNearbyText();
  const { locale } = useSettings();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'matchNotifyUnavailable' | 'matchNotifyPermission' | null>(
    null,
  );
  const generation = useRef({ id: 0 });
  const active = useRef(false);
  const busyRef = useRef(false);
  const busyCallback = useRef(onBusy);
  busyCallback.current = onBusy;
  useEffect(() => {
    const pending = generation.current;
    active.current = true;
    return () => {
      active.current = false;
      pending.id++;
      if (busyRef.current) {
        busyRef.current = false;
        busyCallback.current(false);
      }
    };
  }, []);
  const choose = async (enabled: boolean) => {
    if (busyRef.current || disabled) return;
    const attempt = ++generation.current.id;
    setNotice(null);
    if (!enabled) {
      onChange(undefined);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    onBusy(true);
    const current = () => active.current && generation.current.id === attempt;
    try {
      if (!matchNotificationsAvailable() || !(await prepare())) throw new Error('unavailable');
      if (!current()) return;
      const status = await matchNotifications.requestPermission({ online: true });
      if (!current()) return;
      if (status.permission !== 'granted') {
        setNotice('matchNotifyPermission');
        return;
      }
      if (!status.pushAvailable || !status.token) throw new Error('unavailable');
      const deviceId = await register(status.token, locale);
      if (current())
        onChange({ deviceId, locale, title: 'Simple Games', body: n('matchNotifyBody') });
    } catch {
      if (current()) setNotice('matchNotifyUnavailable');
    } finally {
      if (current()) {
        busyRef.current = false;
        setBusy(false);
        busyCallback.current(false);
      }
    }
  };
  return (
    <>
      <label className="club-choice">
        <input
          type="checkbox"
          checked={!!value}
          disabled={disabled || busy}
          onChange={(event) => void choose(event.target.checked)}
        />
        {n('matchNotifyRequests')}
      </label>
      {notice ? (
        <p className="club-quiet" role="status">
          {n(notice)}
        </p>
      ) : value ? (
        <p className="club-quiet">{n('matchNotifyParked')}</p>
      ) : null}
    </>
  );
}
