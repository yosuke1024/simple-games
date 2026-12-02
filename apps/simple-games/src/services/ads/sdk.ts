import { AdMob } from '@capacitor-community/admob';

let initialized = false;
let initializing: Promise<boolean> | null = null;

/** Callers decide whether an ad is allowed; concurrent surfaces share one SDK. */
export function ensureAdSdkInitialized(): Promise<boolean> {
  if (initialized) return Promise.resolve(true);
  if (initializing) return initializing;
  initializing = AdMob.initialize({})
    .then(() => {
      initialized = true;
      return true;
    })
    .catch(() => false)
    .finally(() => {
      initializing = null;
    });
  return initializing;
}
