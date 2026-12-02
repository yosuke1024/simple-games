import { useCallback, useEffect, useRef, useState } from 'react';
import { showRewardedAd, rewardedAdsAvailable } from '@/services/ads/rewarded';
import type { MessageKey } from '@/i18n';
import { subscribeAdRemovalPurchase } from '@/monetization/adRemoval';
import { OnlineApiError, OnlineClient, type OnlineAccount } from './api';
import {
  changeOnlineIdentity,
  ensureOnlineIdentity,
  onlineGeneration,
  readOnlineIdentity,
  ONLINE_DISCLOSURE_VERSION,
} from './storage';
import './i18n';

export function onlineErrorKey(error: unknown): MessageKey {
  if (error instanceof Error && error.message === 'online-storage') return 'clubOnlineStorageError';
  if (error instanceof OnlineApiError) {
    if (error.code === 'identity-conflict') return 'clubOnlineIdentityError';
    if (error.code === 'insufficient-balance') return 'clubOnlineNoCredits';
  }
  return 'clubOnlineError';
}

function calendarDay(time: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(time));
  return ['year', 'month', 'day']
    .map((key) => parts.find((part) => part.type === key)?.value)
    .join('-');
}

/** One timeout at the server-account midnight, including DST; no polling loop. */
export function nextOnlineDayDelay(time: number, timeZone: string): number {
  const day = calendarDay(time, timeZone);
  let lower = time;
  let upper = time + 48 * 60 * 60 * 1000;
  while (upper - lower > 500) {
    const middle = Math.floor((lower + upper) / 2);
    if (calendarDay(middle, timeZone) === day) lower = middle;
    else upper = middle;
  }
  return Math.max(1000, upper - time + 250);
}

export function useOnline(enabled: boolean, activeSession = false) {
  const [account, setAccount] = useState<OnlineAccount | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rewardBusy, setRewardBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const alive = useRef(true);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const requestBusy = useRef(false);
  const consentLock = useRef(false);
  const rewardLock = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const serverClock = useRef({ time: Date.now(), observed: performance.now() });
  const attemptedDay = useRef<string | null>(null);
  const purchaseBusy = useRef(false);
  const purchasePending = useRef(false);
  const active = useCallback(() => alive.current && enabledRef.current, []);
  const foreground = useCallback(
    () => active() && document.visibilityState === 'visible',
    [active],
  );
  const [client] = useState(
    () =>
      new OnlineClient(fetch, (value) => {
        if (!active()) return;
        // A monotonic clock avoids repeating date requests when the device clock changes.
        serverClock.current = { time: value.serverTime, observed: performance.now() };
        setAccount(value);
      }),
  );
  const checkPurchase = useCallback(async () => {
    purchasePending.current = true;
    if (purchaseBusy.current || !foreground()) return;
    purchaseBusy.current = true;
    try {
      // Only visits or store-completion events request this work. A store/network
      // failure does not schedule another attempt or block the existing balance.
      while (purchasePending.current && foreground()) {
        purchasePending.current = false;
        try {
          const confirmed = await client.syncPurchase(foreground);
          if (confirmed && active())
            setNotice((current) => (current === 'clubOnlinePurchasePending' ? null : current));
        } catch {
          if (active()) setNotice('clubOnlinePurchasePending');
        }
      }
    } finally {
      purchaseBusy.current = false;
    }
  }, [client, foreground, active]);
  const refresh = useCallback(async () => {
    if (!foreground() || requestBusy.current) return;
    requestBusy.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await client.account();
      if (!foreground()) return;
      const identity = await readOnlineIdentity();
      if (!foreground()) return;
      setConsent(identity?.consentVersion === ONLINE_DISCLOSURE_VERSION);
      void checkPurchase();
      await client.resumeRewards(foreground);
    } catch (error) {
      if (active()) setNotice(onlineErrorKey(error));
    } finally {
      requestBusy.current = false;
      if (active()) setBusy(false);
    }
  }, [client, foreground, active, checkPurchase]);
  useEffect(
    () =>
      subscribeAdRemovalPurchase(() => {
        void checkPurchase();
      }),
    [checkPurchase],
  );
  useEffect(() => {
    alive.current = true;
    if (enabled) void refresh();
    else {
      setAccount(null);
      setConsent(false);
    }
    const visible = () => {
      if (foreground()) void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive.current = false;
      abort.current?.abort();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [enabled, refresh, foreground]);
  useEffect(() => {
    if (!enabled || !account) return;
    const now = () =>
      serverClock.current.time + Math.max(0, performance.now() - serverClock.current.observed);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      if (!foreground()) return;
      const day = calendarDay(now(), account.timeZone);
      if (day !== account.day) {
        // Failed daily requests need explicit Refresh or foreground return, not a retry loop.
        if (attemptedDay.current !== day) {
          attemptedDay.current = day;
          void refresh();
        }
        return;
      }
      timer = setTimeout(check, nextOnlineDayDelay(now(), account.timeZone));
    };
    check();
    return () => clearTimeout(timer);
  }, [enabled, account, refresh, foreground]);

  const accept = async () => {
    if (!foreground() || consentLock.current) return;
    consentLock.current = true;
    const generation = onlineGeneration();
    setBusy(true);
    setNotice(null);
    try {
      await ensureOnlineIdentity();
      if (!active() || generation !== onlineGeneration()) return;
      await changeOnlineIdentity((identity) => {
        if (!identity) throw new Error('online-storage');
        return { ...identity, consentVersion: ONLINE_DISCLOSURE_VERSION };
      }, generation);
      if (active() && generation === onlineGeneration()) setConsent(true);
    } catch (error) {
      if (active()) setNotice(onlineErrorKey(error));
    } finally {
      consentLock.current = false;
      if (active()) setBusy(false);
    }
  };

  const watch = async () => {
    if (!foreground() || rewardLock.current || requestBusy.current || consentLock.current) return;
    rewardLock.current = true;
    const generation = onlineGeneration();
    const current = () => active() && generation === onlineGeneration();
    setRewardBusy(true);
    setNotice(null);
    const controller = new AbortController();
    abort.current = controller;
    try {
      if (!rewardedAdsAvailable()) {
        setNotice('clubOnlineAdUnavailable');
        return;
      }
      const prepared = await client.prepareReward();
      if (controller.signal.aborted || !current() || !foreground()) return;
      const result = await showRewardedAd({
        userId: prepared.userId,
        customData: prepared.customData,
        signal: controller.signal,
      });
      if (!current() || controller.signal.aborted) return;
      if (result.status !== 'earned') {
        setNotice(
          result.status === 'cancelled' ? 'clubOnlineAdCancelled' : 'clubOnlineAdUnavailable',
        );
        return;
      }
      setNotice('clubOnlineAdPending');
      // Bounded, foreground-only SSV confirmation; no client-side grant.
      for (let attempt = 0; attempt < 6; attempt++) {
        if (!current() || !foreground() || controller.signal.aborted) return;
        if (attempt)
          await new Promise<void>((resolve) => {
            const done = () => {
              clearTimeout(timer);
              controller.signal.removeEventListener('abort', done);
              resolve();
            };
            const timer = setTimeout(done, 2000);
            controller.signal.addEventListener('abort', done, { once: true });
          });
        if (!current() || !foreground() || controller.signal.aborted) return;
        const status = await client.reward(prepared.rewardId);
        if (!current()) return;
        if (status.status !== 'pending') {
          setNotice(
            status.status === 'granted' ? 'clubOnlineAdGranted' : 'clubOnlineAdUnavailable',
          );
          break;
        }
      }
    } catch (error) {
      if (current()) setNotice(onlineErrorKey(error));
    } finally {
      rewardLock.current = false;
      if (abort.current === controller) abort.current = null;
      if (active()) setRewardBusy(false);
    }
  };
  return {
    client,
    account,
    consent,
    busy,
    rewardBusy,
    activeSession,
    notice,
    refresh,
    accept,
    watch,
  };
}
export type OnlineModel = ReturnType<typeof useOnline>;
