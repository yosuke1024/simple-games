import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixtures = vi.hoisted(() => {
  const plugin = { configureNearby: vi.fn() };
  return { plugin, register: vi.fn(() => plugin), native: true, platform: 'ios' };
});
vi.mock('@capacitor/core', () => ({
  registerPlugin: fixtures.register,
  Capacitor: { isNativePlatform: () => fixtures.native, getPlatform: () => fixtures.platform },
}));
import { matchNotificationsAvailable, parseMatchNotificationAction } from './notifications';

describe('match notification boundary', () => {
  beforeEach(() => {
    fixtures.native = true;
    fixtures.platform = 'ios';
    fixtures.plugin.configureNearby.mockReset().mockResolvedValue(undefined);
  });
  it('registers an inert native plugin without requesting a token or permission', async () => {
    vi.resetModules();
    await import('./notifications');
    expect(fixtures.register).toHaveBeenCalledExactlyOnceWith('MatchNotifications');
    expect(matchNotificationsAvailable()).toBe(true);
    fixtures.native = false;
    expect(matchNotificationsAvailable()).toBe(false);
  });
  it('parses only game and retained room identity, discarding unrelated fields', () => {
    expect(
      parseMatchNotificationAction({
        source: 'online',
        lobbyId: 'room_1',
        game: 'reversi',
        secret: 'ignore',
      }),
    ).toEqual({ source: 'online', lobbyId: 'room_1', game: 'reversi' });
    expect(
      parseMatchNotificationAction({ source: 'nearby', sessionId: 'session-1', game: 'ludo' }),
    ).toEqual({ source: 'nearby', sessionId: 'session-1', game: 'ludo' });
  });
  it('uses the lightweight platform filter without hiding Android-supported games', () => {
    const action = { source: 'online', lobbyId: 'room', game: 'blackjack' };
    expect(parseMatchNotificationAction(action)).toBeNull();
    fixtures.platform = 'android';
    expect(parseMatchNotificationAction(action)).toEqual(action);
  });
  it.each([
    null,
    {},
    { source: 'online', lobbyId: '../bad', game: 'reversi' },
    { source: 'nearby', lobbyId: 'wrong-key', game: 'reversi' },
    { source: 'online', lobbyId: 'room', game: 'unknown' },
    { source: 'online', lobbyId: 'room', game: 'blackjack' },
    { source: 'online', lobbyId: 'x'.repeat(129), game: 'reversi' },
  ])('rejects malformed or unavailable notification routes: %j', (value) => {
    expect(parseMatchNotificationAction(value)).toBeNull();
  });
});

describe('notification room lease ordering', () => {
  beforeEach(() => {
    fixtures.plugin.configureNearby.mockReset().mockResolvedValue(undefined);
    vi.resetModules();
  });
  it('does not let cleanup of an old gathering clear its replacement', async () => {
    const bridge = await import('./notifications');
    let finish!: () => void;
    fixtures.plugin.configureNearby.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const first = bridge.armNearbyNotification('reversi', { title: 'Reversi', body: 'Request' });
    const old = bridge.currentNearbyNotificationTarget()!;
    await Promise.resolve();
    const second = bridge.armNearbyNotification('ludo', { title: 'Ludo', body: 'Request' });
    const current = bridge.currentNearbyNotificationTarget()!;
    await bridge.clearNearbyNotification(old.sessionId);
    expect(bridge.currentNearbyNotificationTarget()).toEqual(current);
    finish();
    expect(await first).toBeNull();
    expect(await second).toEqual(current);
    expect(fixtures.plugin.configureNearby).toHaveBeenCalledTimes(2);
    await bridge.clearNearbyNotification(current.sessionId);
    expect(fixtures.plugin.configureNearby).toHaveBeenLastCalledWith({ enabled: false });
    expect(bridge.currentNearbyNotificationTarget()).toBeNull();
  });
  it('serializes cancellation after a pending native arm and exposes no stale tap target', async () => {
    const bridge = await import('./notifications');
    let finish!: () => void;
    fixtures.plugin.configureNearby.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const arming = bridge.armNearbyNotification('reversi', { title: 'Reversi', body: 'Request' });
    await Promise.resolve();
    const cancel = bridge.clearNearbyNotification(
      bridge.currentNearbyNotificationTarget()!.sessionId,
    );
    expect(bridge.currentNearbyNotificationTarget()).toBeNull();
    finish();
    expect(await arming).toBeNull();
    await cancel;
    expect(fixtures.plugin.configureNearby).toHaveBeenLastCalledWith({ enabled: false });
  });
});
