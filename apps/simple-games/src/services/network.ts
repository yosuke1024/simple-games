/**
 * Online/offline tracking. Offline is a normal state, never an error
 * (docs/OFFLINE_POLICY.md). The shell and the About links share one
 * Capacitor listener. Opening Settings never queries the network.
 */
import { Network } from '@capacitor/network';

let online = typeof navigator !== 'undefined' ? navigator.onLine : true;

const listeners = new Set<() => void>();

function updateOnline(connected: boolean) {
  if (online === connected) return;
  online = connected;
  for (const notify of listeners) notify();
}

export function subscribeOnline(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export async function initNetwork(): Promise<void> {
  try {
    updateOnline((await Network.getStatus()).connected);
    await Network.addListener('networkStatusChange', (status) => {
      updateOnline(status.connected);
    });
  } catch {
    // Plugin unavailable (e.g. plain browser tests): keep navigator.onLine value.
  }
}

export function isOnline(): boolean {
  return online;
}

/** Test hook. */
export function setOnlineForTesting(value: boolean): void {
  updateOnline(value);
}
