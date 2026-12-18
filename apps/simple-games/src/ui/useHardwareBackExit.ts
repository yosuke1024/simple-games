/**
 * One Android back listener per owner, including a game's GameContext.
 * Consult the top question first, then the screen's latest navigation
 * callback. Changing a screen or dialog never overlaps subscriptions.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { dismissActiveDialog } from './useDialogDismiss';

export function useHardwareBackExit(onExit: () => void, active = true): void {
  const current = useRef(onExit);
  useLayoutEffect(() => {
    current.current = onExit;
  }, [onExit]);
  useEffect(() => {
    if (!active || !Capacitor.isNativePlatform()) return;
    let listening = true;
    const handle = CapacitorApp.addListener('backButton', () => {
      if (listening && !dismissActiveDialog()) current.current();
    });
    return () => {
      listening = false;
      void handle.then((h) => h.remove()).catch(() => undefined);
    };
  }, [active]);
}
