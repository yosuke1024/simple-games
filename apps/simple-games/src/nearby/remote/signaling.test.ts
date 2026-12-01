import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signaling, SIGNAL_ORIGIN } from './signaling';
import { INVITATION_MS, RESUME_MS } from './invitation';
class Socket {
  static OPEN = 1;
  static sockets: Socket[] = [];
  readyState = 1;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn();
  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    Socket.sockets.push(this);
  }
  receive(value: unknown) {
    this.onmessage?.({ data: JSON.stringify(value) });
  }
}
const id = 'a'.repeat(32),
  token = 'b'.repeat(80);
const ready = () => ({ type: 'ready', attempt: 'c'.repeat(32), expires: Date.now() + 60000 });
beforeEach(() => {
  vi.useFakeTimers();
  Socket.sockets = [];
  vi.stubGlobal('WebSocket', Socket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('bounded signaling API boundary', () => {
  it('uses one fixed origin, keeps credentials out of URL and rejects duplicate signals', () => {
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    const exchange = signaling.open(id, token, 'host', 40000, callbacks);
    const socket = Socket.sockets[0]!;
    expect(socket.url).toBe(SIGNAL_ORIGIN.replace('https:', 'wss:') + '/v1/rooms/' + id);
    expect(socket.url).not.toContain(token);
    expect(socket.protocols).toEqual(['sg-signal.v2', `sg-token.${token}`]);
    socket.receive(ready());
    exchange.send('encrypted_signal');
    expect(() => exchange.send('second_signal')).toThrow();
    socket.receive({ type: 'signal', from: 'guest', payload: 'encrypted_answer' });
    expect(callbacks.signal).toHaveBeenCalledTimes(1);
    socket.receive({ type: 'signal', from: 'guest', payload: 'encrypted_answer' });
    expect(callbacks.failed).toHaveBeenCalledTimes(1);
  });
  it('never extends the overall recovery deadline when ready arrives near its end', async () => {
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    signaling.open(id, token, 'host', 10000, callbacks);
    await vi.advanceTimersByTimeAsync(9000);
    Socket.sockets[0]!.receive(ready());
    await vi.advanceTimersByTimeAsync(1001);
    expect(callbacks.failed).toHaveBeenCalledTimes(1);
    expect(Socket.sockets[0]!.close).toHaveBeenCalledTimes(1);
  });
  it('closes on success without polling, and ignores server shutdown after direct connection', async () => {
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    const exchange = signaling.open(id, token, 'guest', 10000, callbacks);
    const socket = Socket.sockets[0]!;
    socket.receive(ready());
    exchange.send('encrypted_answer');
    exchange.done();
    expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ type: 'done' }));
    expect(socket.close).toHaveBeenCalledWith(1000);
    expect(socket.onclose).toBeNull();
    await vi.advanceTimersByTimeAsync(600000);
    expect(callbacks.failed).not.toHaveBeenCalled();
    expect(Socket.sockets).toHaveLength(1);
  });
  it('rejects wrong-role, oversized and binary frames', () => {
    for (const bad of [
      { type: 'signal', from: 'host', payload: 'data' },
      { type: 'signal', from: 'guest', payload: 'x'.repeat(8193) },
    ]) {
      const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
      signaling.open(id, token, 'host', 10000, callbacks);
      const socket = Socket.sockets.at(-1)!;
      socket.receive(ready());
      socket.receive(bad);
      expect(callbacks.failed).toHaveBeenCalledOnce();
    }
  });
  it('creates and revokes only bounded rooms with no identity, game state or invite secret in requests', async () => {
    const request = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            v: 2,
            id,
            hostToken: token,
            guestToken: 'g'.repeat(80),
            expires: Date.now() + RESUME_MS,
            inviteExpires: Date.now() + INVITATION_MS,
          }),
        ),
    );
    vi.stubGlobal('fetch', request);
    const room = await signaling.createRoom(2, new AbortController().signal);
    expect(room.id).toBe(id);
    expect(request.mock.calls[0]?.[0]).toBe(SIGNAL_ORIGIN + '/v1/rooms');
    expect(request.mock.calls[0]?.[1]).toMatchObject({
      body: JSON.stringify({ v: 2, seat: 2 }),
      credentials: 'omit',
      redirect: 'error',
    });
    await signaling.revoke(id, token);
    expect(request.mock.calls[1]?.[0]).toBe(SIGNAL_ORIGIN + '/v1/rooms/' + id);
  });
});
