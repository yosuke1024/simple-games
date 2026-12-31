import catalog from './houseCatalog.json';

type App = keyof typeof catalog.apps;
export type HouseBanner = { id: App; name: string; url: string };

const listeners = new Set<() => void>();
let current: HouseBanner | null = null;
let previous: App | undefined;

export function subscribeHouseBanner(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getHouseBanner(): HouseBanner | null {
  return current;
}

export function clearHouseBanner(): void {
  if (!current) return;
  current = null;
  for (const listener of listeners) listener();
}

/** Only the native banner controller calls this after a confirmed inventory
 * miss. The catalog contains public store links for other apps only. */
export function showHouseBanner(platform: 'android' | 'ios'): void {
  if (import.meta.env.MODE === 'web' || current) return;
  const apps = catalog.apps;
  const available = (Object.keys(apps) as App[]).filter((key) => apps[key][platform]);
  const choices = available.length > 1 ? available.filter((key) => key !== previous) : available;
  const id = choices[Math.floor(Math.random() * choices.length)];
  if (!id) return;
  const url = apps[id][platform];
  if (!url) return;
  previous = id;
  current = { id, name: apps[id].name, url };
  for (const listener of listeners) listener();
}
