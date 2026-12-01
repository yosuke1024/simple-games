import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_LINK_SCHEME } from '@simple-games/brand';

const fixture = vi.hoisted(() => ({
  launch: undefined as string | undefined,
  listeners: new Map<string, Set<(event: { url: string }) => void>>(),
  mounts: 0,
}));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: { ...actual.Capacitor, isNativePlatform: () => true, getPlatform: () => 'android' },
  };
});
vi.mock('@capacitor/app', () => ({
  App: {
    getLaunchUrl: async () => (fixture.launch ? { url: fixture.launch } : undefined),
    getInfo: async () => ({ version: 'test' }),
    minimizeApp: vi.fn(),
    addListener: (name: string, listener: (event: { url: string }) => void) => {
      if (!fixture.listeners.has(name)) fixture.listeners.set(name, new Set());
      fixture.listeners.get(name)!.add(listener);
      return Promise.resolve({ remove: () => fixture.listeners.get(name)?.delete(listener) });
    },
  },
}));
vi.mock('./nearbyGate', async (original) => ({
  ...(await original<typeof import('./nearbyGate')>()),
  getNearbyRoot: () => FakeNearby,
}));
vi.mock('../ui/screens/CollectionHomeScreen', () => ({
  CollectionHomeScreen: () => <p>Collection</p>,
}));

import { App } from './App';
import { SettingsProvider } from '../state/SettingsContext';
import { settingsSchema } from '../storage/schemas';
import { initShortcutLaunch, resetShortcutLaunchForTesting } from './shortcutLaunch';
import { resetRecentGamesForTesting } from './recentGames';

function FakeNearby({
  gameId,
  visible,
  remoteLink,
  onExit,
  onActiveChange,
}: {
  gameId: string;
  visible: boolean;
  remoteLink?: string | null;
  onExit: () => void;
  onActiveChange: (active: boolean) => void;
}) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    fixture.mounts++;
  }, []);
  useEffect(() => onActiveChange(active), [active, onActiveChange]);
  return (
    <section data-testid="remote-room" data-visible={visible}>
      <p data-testid="remote-game">{gameId}</p>
      <p data-testid="remote-link">{remoteLink}</p>
      <button onClick={() => setActive(true)}>Connect</button>
      <button onClick={onExit}>Back</button>
    </section>
  );
}
const link = (kind: 'offer' | 'answer', gameId = 'yacht') =>
  `${APP_LINK_SCHEME}://remote#` +
  btoa(
    JSON.stringify({
      v: kind === 'answer' ? 1 : 2,
      kind,
      id: 'a'.repeat(32),
      listing: JSON.stringify({ gameId }),
    }),
  )
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const open = (url: string) =>
  act(() => {
    for (const listener of fixture.listeners.get('appUrlOpen') ?? []) listener({ url });
  });
const renderApp = () =>
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <App />
    </SettingsProvider>,
  );
beforeEach(() => {
  fixture.launch = undefined;
  fixture.listeners.clear();
  fixture.mounts = 0;
  resetShortcutLaunchForTesting();
  resetRecentGamesForTesting();
});
afterEach(cleanup);
describe('native remote invitation delivery', () => {
  it('opens a cold-start invitation in its game setup with the link still available for consent', async () => {
    fixture.launch = link('offer', 'ludo');
    await initShortcutLaunch();
    renderApp();
    expect(await screen.findByTestId('remote-game')).toHaveTextContent('ludo');
    expect(screen.getByTestId('remote-link')).toHaveTextContent(fixture.launch);
  });
  it('delivers a warm reply to a retained room without remounting or replacing its game', async () => {
    renderApp();
    open(link('offer'));
    expect(await screen.findByTestId('remote-game')).toHaveTextContent('yacht');
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    const mounted = fixture.mounts;
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    open(link('answer'));
    expect(screen.getByTestId('remote-room')).toHaveAttribute('data-visible', 'true');
    expect(screen.getByTestId('remote-link')).toHaveTextContent(link('answer'));
    open(link('offer', 'ludo'));
    expect(screen.getByTestId('remote-game')).toHaveTextContent('yacht');
    expect(fixture.mounts).toBe(mounted);
  });
  it('does not create a room for an orphan reply or malformed invitation', () => {
    renderApp();
    open(link('answer'));
    open(`${APP_LINK_SCHEME}://remote#broken`);
    expect(screen.queryByTestId('remote-room')).not.toBeInTheDocument();
  });
});
