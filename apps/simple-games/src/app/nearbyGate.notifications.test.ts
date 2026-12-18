import { beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  native: true,
  nearby: null as null | { sessionId: string; game: string },
  online: null as null | { lobbyId: string; game: string; expires: number },
  listen: vi.fn(),
  consume: vi.fn(),
  remove: vi.fn(),
  visitOnline: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => state.native, getPlatform: () => 'android' },
}));
vi.mock('../nearby/notifications', () => ({
  parseMatchNotificationAction: (raw: unknown) => raw,
  currentNearbyNotificationTarget: () => state.nearby,
  matchNotifications: { addListener: state.listen, consumeLaunch: state.consume },
}));
vi.mock('../nearby/remoteGate', () => ({ withCurrentOnlineNotificationTarget: state.visitOnline }));
import { listenForMatchReturn } from './nearbyGate';
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
beforeEach(() => {
  state.native = true;
  state.nearby = null;
  state.online = null;
  state.listen.mockReset().mockResolvedValue({ remove: state.remove });
  state.consume.mockReset().mockResolvedValue({ action: null });
  state.remove.mockReset();
  state.visitOnline.mockReset().mockImplementation(async (callback) => callback(state.online));
});
describe('notification return gate', () => {
  it('does not register native listeners on the web', async () => {
    state.native = false;
    await listenForMatchReturn(vi.fn());
    expect(state.listen).not.toHaveBeenCalled();
    expect(state.consume).not.toHaveBeenCalled();
  });
  it('returns only to the matching retained Nearby room and stops after cleanup', async () => {
    const back = vi.fn();
    const stop = await listenForMatchReturn(back);
    const receive = state.listen.mock.calls[0]![1];
    state.nearby = { sessionId: 'new-room', game: 'reversi' };
    receive({ source: 'nearby', sessionId: 'old-room', game: 'reversi' });
    receive({ source: 'nearby', sessionId: 'new-room', game: 'gomoku' });
    expect(back).not.toHaveBeenCalled();
    receive({ source: 'nearby', ...state.nearby });
    expect(back).toHaveBeenCalledOnce();
    stop();
    receive({ source: 'nearby', ...state.nearby });
    expect(back).toHaveBeenCalledOnce();
    expect(state.remove).toHaveBeenCalledOnce();
  });
  it('checks the current online room after lazy work, rejecting an old tap and a disposed listener', async () => {
    const back = vi.fn();
    const stop = await listenForMatchReturn(back);
    const receive = state.listen.mock.calls[0]![1];
    let complete: (() => void) | undefined;
    state.visitOnline.mockImplementationOnce(
      (callback) =>
        new Promise<void>((resolve) => {
          complete = () => {
            callback(state.online);
            resolve();
          };
        }),
    );
    receive({ source: 'online', lobbyId: 'old-room', game: 'reversi' });
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'));
    state.online = { lobbyId: 'new-room', game: 'reversi', expires: 1 };
    complete!();
    await flush();
    expect(back).not.toHaveBeenCalled();
    // The remote getter already uses server-corrected time; the gate must not compare device time.
    receive({ source: 'online', lobbyId: 'new-room', game: 'reversi' });
    await vi.waitFor(() => expect(back).toHaveBeenCalledOnce());
    complete = undefined;
    state.visitOnline.mockImplementationOnce(
      (callback) =>
        new Promise<void>((resolve) => {
          complete = () => {
            callback(state.online);
            resolve();
          };
        }),
    );
    receive({ source: 'online', lobbyId: 'new-room', game: 'reversi' });
    await vi.waitFor(() => expect(complete).toBeTypeOf('function'));
    stop();
    complete!();
    await flush();
    expect(back).toHaveBeenCalledOnce();
  });
  it('ignores a cold launch whose room was not retained', async () => {
    state.consume.mockResolvedValue({
      action: { source: 'online', lobbyId: 'ended', game: 'reversi' },
    });
    const back = vi.fn();
    const stop = await listenForMatchReturn(back);
    await flush();
    expect(back).not.toHaveBeenCalled();
    stop();
  });
});
