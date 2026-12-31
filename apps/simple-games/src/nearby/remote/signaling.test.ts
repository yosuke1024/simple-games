import { Capacitor } from '@capacitor/core';
import { INTERNAL_BUILD } from '../../app/internalGames';
import { PROTOCOL_VERSION } from '../session';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  signaling,
  SIGNAL_ORIGIN,
  createOnlineSignaling,
  searchOnlineListings,
  PublicRequestError,
  ClubStoppedError,
} from './signaling';
import { INVITATION_MS, RESUME_MS } from './invitation';
class Socket {
  static OPEN = 1;
  static sockets: Socket[] = [];
  readyState = 1;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onopen: (() => void) | null = null;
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
  it('waits for directory ready, acknowledges duplicate notifications once, and detects lost presence acknowledgements', async () => {
    const lobby = { id, hostToken: token, expires: Date.now() + 600000 };
    const reserved = vi.fn(),
      failed = vi.fn(),
      opened = vi.fn();
    const control = signaling.public!.open('ludo', lobby, reserved, failed);
    void control.ready.then(opened);
    const socket = Socket.sockets[0]!;
    expect(socket.protocols[0]).toBe('sg-lobby.v2');
    socket.onopen?.();
    await Promise.resolve();
    expect(opened).not.toHaveBeenCalled();
    socket.receive({ type: 'ready', expires: lobby.expires, presenceExpires: Date.now() + 90000 });
    await control.ready;
    expect(opened).toHaveBeenCalledOnce();
    const notification = {
      type: 'reserved',
      reservation: {
        id: 'c'.repeat(32),
        seat: 1,
        guestKey: 'BA' + 'A'.repeat(85),
        exchangeKey: 'BA' + 'A'.repeat(85),
        expires: Date.now() + 90000,
      },
    };
    socket.receive(notification);
    socket.receive(notification);
    expect(reserved).toHaveBeenCalledOnce();
    expect(socket.send).toHaveBeenCalledTimes(2);
    control.presence({ seats: [1], humans: 1, keepRooms: [] });
    socket.receive({
      type: 'presence',
      expires: lobby.expires,
      presenceExpires: Date.now() + 90000,
    });
    await vi.advanceTimersByTimeAsync(30000);
    expect(failed).not.toHaveBeenCalled();
    control.presence({ seats: [1], humans: 1, keepRooms: [] });
    await vi.advanceTimersByTimeAsync(15001);
    expect(failed).toHaveBeenCalledOnce();
    expect(socket.close).toHaveBeenCalledOnce();
  });
  it('bounds a control socket that opens without directory ready to fifteen seconds', async () => {
    const failed = vi.fn();
    const control = signaling.public!.open(
      'ludo',
      { id, hostToken: token, expires: Date.now() + 600000 },
      vi.fn(),
      failed,
    );
    const rejected = expect(control.ready).rejects.toThrow('public-closed');
    Socket.sockets[0]!.onopen?.();
    await vi.advanceTimersByTimeAsync(15000);
    await rejected;
    expect(failed).toHaveBeenCalledOnce();
  });
  it('keeps HTTP retry metadata only for transient errors and honors explicit cancellation', async () => {
    const api = signaling.public!;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 429, headers: { 'Retry-After': '20' } })),
    );
    await expect(api.search(null, null, new AbortController().signal)).rejects.toMatchObject({
      retryAfterMs: 20000,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 403 })),
    );
    await expect(api.search(null, null, new AbortController().signal)).rejects.not.toBeInstanceOf(
      PublicRequestError,
    );
    const abort = new AbortController();
    abort.abort();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('Aborted', 'AbortError');
      }),
    );
    await expect(api.search(null, null, new AbortController().signal)).rejects.toBeInstanceOf(
      PublicRequestError,
    );
    await expect(api.search(null, null, abort.signal)).rejects.not.toBeInstanceOf(
      PublicRequestError,
    );
  });
  it('passes retained IDs only when requested and forwards cancellation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ candidates: [] }))),
    );
    const signal = new AbortController();
    await signaling.public!.search(null, null, signal.signal, [id]);
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string).retainIds).toEqual([id]);
  });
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

describe('public directory boundary', () => {
  it('limits all-game Club search to games available on this client', async () => {
    const credentials = {
      clubId: 'club',
      memberId: 'member',
      accessToken: 'member-access',
      expires: Date.now() + 300000,
    };
    const native = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const ios = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ candidates: [] }))),
    );
    try {
      await searchOnlineListings(credentials, null, [id]);
      await searchOnlineListings(credentials, 'yacht');
      const bodies = vi
        .mocked(fetch)
        .mock.calls.map(([, options]) => JSON.parse(options!.body as string));
      expect(bodies[0].retainIds).toEqual([id]);
      expect(bodies[0].supportedGames).toContain('yacht');
      expect(bodies[0].supportedGames).not.toContain('blackjack');
      expect(bodies[0].supportedGames).not.toContain('texas-holdem');
      expect(bodies[0].supportedGames.includes('go-9x9')).toBe(INTERNAL_BUILD);
      expect(bodies[1]).not.toHaveProperty('supportedGames');
    } finally {
      native.mockRestore();
      ios.mockRestore();
    }
  });
  it('opens Club lobbies with registered numeric game IDs and rejects unregistered paths', () => {
    const api = createOnlineSignaling({
      clubId: 'club',
      memberId: 'member',
      accessToken: 'member-access',
      expires: Date.now() + 300000,
    }).public!;
    const lobby = { id, hostToken: token, expires: Date.now() + 600000 };
    const channel = api.open('go-9x9', lobby, vi.fn(), vi.fn());
    expect(Socket.sockets[0]!.url).toBe(
      SIGNAL_ORIGIN.replace('https:', 'wss:') + `/v2/lobbies/go-9x9/${id}`,
    );
    channel.close();
    for (const value of ['go-9x9/close', 'unknown', '__proto__']) {
      expect(() => api.open(value as 'go-9x9', lobby, vi.fn(), vi.fn())).toThrow('invalid-lobby');
    }
    expect(Socket.sockets).toHaveLength(1);
  });

  it('accepts the online 150-second reservation across control, reserve, room and ready responses', async () => {
    const now = Date.now();
    const api = createOnlineSignaling({
      clubId: 'club',
      memberId: 'member',
      accessToken: 'member-access',
      expires: now + 300000,
    }).public!;
    const lobby = { id, hostToken: token, expires: now + 600000 };
    const key = 'BA' + 'A'.repeat(85);
    const reservation = {
      id: 'c'.repeat(32),
      seat: 1,
      reservationToken: 'd'.repeat(80),
      expires: now + 150000,
    };
    const reserved = vi.fn(),
      failed = vi.fn();
    const control = api.open('ludo', lobby, reserved, failed);
    Socket.sockets[0]!.receive({
      type: 'ready',
      expires: lobby.expires,
      presenceExpires: now + 90000,
    });
    await control.ready;
    Socket.sockets[0]!.receive({
      type: 'reserved',
      reservation: { ...reservation, guestKey: key, exchangeKey: key },
    });
    expect(reserved).toHaveBeenCalledOnce();
    expect(failed).not.toHaveBeenCalled();
    control.close();
    const request = vi.fn(async () => new Response(JSON.stringify(reservation)));
    vi.stubGlobal('fetch', request);
    const signal = new AbortController().signal;
    request.mockResolvedValueOnce(new Response(JSON.stringify(lobby)));
    await api.create(
      'ludo',
      { capacity: 4, seats: [1], humans: 1, chat: false, hostKey: key },
      signal,
    );
    expect(request).toHaveBeenLastCalledWith(
      SIGNAL_ORIGIN + '/v2/lobbies',
      expect.objectContaining({ body: expect.stringContaining('"hostReturnWaitMs":120000') }),
    );
    await expect(api.reserve('ludo', id, key, key, signal)).resolves.toEqual(reservation);
    expect(request).toHaveBeenLastCalledWith(
      SIGNAL_ORIGIN + `/v2/lobbies/ludo/${id}/reservations`,
      expect.objectContaining({
        body: JSON.stringify({ guestKey: key, exchangeKey: key, hostReturnWaitMs: 120000 }),
      }),
    );
    const room = {
      v: 2,
      id,
      hostToken: token,
      guestToken: 'e'.repeat(80),
      expires: now + RESUME_MS,
      inviteExpires: reservation.expires,
    };
    request.mockResolvedValueOnce(new Response(JSON.stringify(room)));
    await expect(api.room('ludo', lobby, reservation.id, signal)).resolves.toEqual(room);
    const ready = {
      state: 'ready',
      seat: 1,
      expires: reservation.expires,
      envelope: 'encrypted',
      hostKey: key,
      exchangeKey: key,
    };
    request.mockResolvedValueOnce(new Response(JSON.stringify(ready)));
    await expect(api.read('ludo', id, reservation, signal)).resolves.toEqual(ready);
    await expect(signaling.public!.reserve('ludo', id, key, key, signal)).rejects.toThrow(
      'invalid-reservation',
    );
    expect(request).toHaveBeenLastCalledWith(
      SIGNAL_ORIGIN + `/v1/lobbies/ludo/${id}/reservations`,
      expect.objectContaining({ body: JSON.stringify({ guestKey: key, exchangeKey: key }) }),
    );
    request.mockResolvedValueOnce(
      new Response(JSON.stringify({ ...reservation, expires: now + 160001 })),
    );
    await expect(api.reserve('ludo', id, key, key, signal)).rejects.toThrow('invalid-reservation');
  });
  it('parks only a club lobby with its authenticated full seat snapshot and bounded deadline', async () => {
    const now = Date.now(),
      credentials = {
        clubId: 'club',
        memberId: 'member',
        accessToken: 'member-access',
        expires: now + 600000,
      };
    const fetcher = vi.fn(
      async () => new Response(JSON.stringify({ parked: true, expires: now + 300000 })),
    );
    vi.stubGlobal('fetch', fetcher);
    const api = createOnlineSignaling(credentials).public!;
    const lobby = { id, hostToken: token, expires: now + 600000 };
    const presence = { seats: [2, 3], humans: 2, keepRooms: ['c'.repeat(32)] };
    await expect(api.park!('ludo', lobby, presence)).resolves.toBe(now + 300000);
    expect(fetcher).toHaveBeenCalledWith(
      SIGNAL_ORIGIN + `/v2/lobbies/ludo/${id}/park`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(presence),
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer member-access',
          'X-Lobby-Token': token,
        },
      }),
    );
    fetcher.mockResolvedValue(
      new Response(JSON.stringify({ parked: true, expires: now + 700000 })),
    );
    await expect(api.park!('ludo', lobby, presence)).rejects.toThrow('invalid-park');
    await expect(signaling.public!.park!('ludo', lobby, presence)).rejects.toThrow(
      'online-required',
    );
  });
  it('scopes club operations with a member bearer and separate short-lived lobby credential', async () => {
    const credentials = {
      clubId: 'club',
      memberId: 'member',
      accessToken: 'member-access',
      expires: Date.now() + 300000,
    };
    const request = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ closed: true, kept: [] })),
    );
    vi.stubGlobal('fetch', request);
    const api = createOnlineSignaling(credentials);
    await api.public!.close('ludo', { id, hostToken: token, expires: Date.now() + 600000 }, []);
    expect(request.mock.calls[0]?.[0]).toBe(SIGNAL_ORIGIN + `/v2/lobbies/ludo/${id}/close`);
    expect(request.mock.calls[0]?.[1]?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer member-access',
      'X-Lobby-Token': token,
    });
    await expect(api.createRoom(1, new AbortController().signal)).rejects.toThrow(
      'club-invitation-required',
    );
    expect(request).toHaveBeenCalledOnce();
  });
  it('searches all club games without extra requests and shares one refresh for expiring credentials', async () => {
    const refresh = vi.fn(async () => ({
      clubId: 'club',
      memberId: 'member',
      accessToken: 'fresh',
      expires: Date.now() + 300000,
    }));
    const credentials = {
      clubId: 'club',
      memberId: 'member',
      accessToken: 'old',
      expires: Date.now() + 1000,
      refresh,
    };
    const request = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ candidates: [] })),
    );
    vi.stubGlobal('fetch', request);
    const api = createOnlineSignaling(credentials).public!;
    await Promise.all([
      api.search(null, null, new AbortController().signal),
      api.search('ludo', null, new AbortController().signal),
    ]);
    expect(refresh).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toEqual({
      v: 1,
      game: null,
      protocol: PROTOCOL_VERSION,
      chat: null,
      supportedGames: expect.arrayContaining(['ludo']),
    });
    expect(request.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer fresh' });
  });
  it('uses the verified server clock for club credentials, listings and signaling deadlines', async () => {
    const serverNow = Date.now() - 86400000;
    const api = createOnlineSignaling({
      clubId: 'club',
      memberId: 'member',
      accessToken: 'access',
      expires: serverNow + 300000,
      now: () => serverNow,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ id, hostToken: token, expires: serverNow + INVITATION_MS }),
          ),
      ),
    );
    const lobby = await api.public!.create(
      'ludo',
      { capacity: 4, seats: [1, 2, 3], humans: 1, chat: false, hostKey: 'public-key' },
      new AbortController().signal,
    );
    expect(lobby.expires).toBe(serverNow + INVITATION_MS);
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    const exchange = api.open(id, token, 'host', 60000, callbacks);
    Socket.sockets.at(-1)!.receive({ ...ready(), expires: serverNow + 60000 });
    expect(callbacks.ready).toHaveBeenCalledOnce();
    expect(callbacks.failed).not.toHaveBeenCalled();
    exchange.close();
  });
  it('refuses refreshed credentials for a different member or club before any network request', async () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    const credentials = {
      clubId: 'club',
      memberId: 'member',
      accessToken: 'old',
      expires: Date.now(),
      refresh: async () => ({
        clubId: 'other',
        memberId: 'member',
        accessToken: 'fresh',
        expires: Date.now() + 300000,
      }),
    };
    await expect(searchOnlineListings(credentials, null)).rejects.toThrow('club-session-expired');
    expect(request).not.toHaveBeenCalled();
  });
  it('authenticates public guest challenges before ready and keeps proof out of URLs', async () => {
    const proof = vi.fn(async () => 's'.repeat(86));
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    signaling.open(id, token, 'guest', 10000, callbacks, proof);
    const socket = Socket.sockets[0]!;
    socket.receive({ type: 'challenge', challenge: 'd'.repeat(32) });
    await Promise.resolve();
    await Promise.resolve();
    expect(proof).toHaveBeenCalledWith('d'.repeat(32));
    expect(socket.send).toHaveBeenCalledWith(
      JSON.stringify({ type: 'auth', proof: 's'.repeat(86) }),
    );
    socket.receive(ready());
    expect(callbacks.ready).toHaveBeenCalledOnce();
    socket.receive({ type: 'challenge', challenge: 'd'.repeat(32) });
    expect(callbacks.failed).toHaveBeenCalledOnce();
  });
  it('rejects public ready before challenge authentication', () => {
    const callbacks = { ready: vi.fn(), signal: vi.fn(), failed: vi.fn() };
    signaling.open(id, token, 'guest', 10000, callbacks, async () => 's'.repeat(86));
    Socket.sockets[0]!.receive(ready());
    expect(callbacks.ready).not.toHaveBeenCalled();
    expect(callbacks.failed).toHaveBeenCalledOnce();
  });
  it('filters by the game wire version independently of private signaling v2', async () => {
    const candidate = {
      id,
      game: 'ludo',
      protocol: 2,
      capacity: 4,
      occupied: 1,
      chat: false,
      hostKey: 'BA' + 'A'.repeat(85),
      expires: Date.now() + 90000,
    };
    const request = vi.fn(async () => new Response(JSON.stringify({ candidates: [candidate] })));
    vi.stubGlobal('fetch', request);
    await expect(
      signaling.public!.search('ludo', null, new AbortController().signal),
    ).rejects.toThrow('invalid-lobby');
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string)).toEqual({
      v: 1,
      game: 'ludo',
      protocol: PROTOCOL_VERSION,
      chat: null,
    });
    candidate.protocol = PROTOCOL_VERSION;
    expect(
      await signaling.public!.search('ludo', null, new AbortController().signal),
    ).toMatchObject([{ game: 'ludo', protocol: PROTOCOL_VERSION }]);
  });
  it('posts exact public creation fields without invite data and refuses incomplete close retention', async () => {
    const request = vi.fn(
      async () =>
        new Response(JSON.stringify({ id, hostToken: token, expires: Date.now() + INVITATION_MS })),
    );
    vi.stubGlobal('fetch', request);
    const lobby = await signaling.public!.create(
      'ludo',
      { capacity: 4, seats: [1, 2, 3], humans: 1, chat: false, hostKey: 'public-key' },
      new AbortController().signal,
    );
    const init = vi.mocked(fetch).mock.calls[0]![1]!;
    expect(JSON.parse(init.body as string)).toEqual({
      v: 1,
      game: 'ludo',
      protocol: PROTOCOL_VERSION,
      capacity: 4,
      seats: [1, 2, 3],
      humans: 1,
      chat: false,
      hostKey: 'public-key',
    });
    request.mockImplementation(
      async () => new Response(JSON.stringify({ closed: true, kept: [] })),
    );
    await expect(signaling.public!.close('ludo', lobby, ['c'.repeat(32)])).rejects.toThrow(
      'public-close-failed',
    );
  });
});
describe('club-stopped lobby refusal', () => {
  const key = 'BA' + 'A'.repeat(85);
  const online = () =>
    createOnlineSignaling({
      clubId: 'club',
      memberId: 'member',
      accessToken: 'member-access',
      expires: Date.now() + 300000,
    }).public!;
  const answer = (body: string, status = 403) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status })),
    );
  const stoppedBody = JSON.stringify({ error: 'club-stopped' });
  const create = (api: ReturnType<typeof online>) =>
    api.create(
      'ludo',
      { capacity: 4, seats: [1], humans: 1, chat: false, hostKey: key },
      new AbortController().signal,
    );
  const expectPlain = async (request: Promise<unknown>) => {
    const error = await request.then(
      () => null,
      (value: unknown) => value,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('public-unavailable');
    expect(error).not.toBeInstanceOf(ClubStoppedError);
    expect(error).not.toBeInstanceOf(PublicRequestError);
  };
  it('a credentialed lobby create refused with 403 club-stopped throws ClubStoppedError', async () => {
    answer(stoppedBody);
    const request = create(online());
    await expect(request).rejects.toBeInstanceOf(ClubStoppedError);
    await expect(request).rejects.toThrow('public-unavailable');
    await expect(request).rejects.toMatchObject({ code: 'club-stopped' });
    await expect(request).rejects.not.toBeInstanceOf(PublicRequestError);
  });
  it('a credentialed reserve refused with 403 club-stopped throws ClubStoppedError', async () => {
    answer(stoppedBody);
    const request = online().reserve('ludo', id, key, key, new AbortController().signal);
    await expect(request).rejects.toBeInstanceOf(ClubStoppedError);
    await expect(request).rejects.toThrow('public-unavailable');
    await expect(request).rejects.toMatchObject({ code: 'club-stopped' });
    await expect(request).rejects.not.toBeInstanceOf(PublicRequestError);
  });
  it.each([
    JSON.stringify({ error: 'membership' }),
    JSON.stringify({ error: 'game' }),
    '',
    'not json',
    JSON.stringify({ error: 'club-stopped', pad: 'x'.repeat(600) }),
    '[1]',
    JSON.stringify({ error: 'membership', detail: 'club-stopped' }),
    JSON.stringify('club-stopped'),
    JSON.stringify({ message: 'club-stopped' }),
    '{"error":"club-stopped"',
    JSON.stringify({ inner: { error: 'club-stopped' } }),
  ])('other 403 bodies stay plain public-unavailable: %s', async (body) => {
    answer(body);
    await expectPlain(create(online()));
  });
  it('club-stopped with another status, or on the anonymous path, is not a refusal', async () => {
    answer(stoppedBody, 409);
    await expectPlain(create(online()));
    answer(stoppedBody);
    await expectPlain(create(signaling.public!));
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(SIGNAL_ORIGIN + '/v1/lobbies');
  });
  it('a timer firing during the 403 body read does not make it retryable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: RequestInfo | URL, init?: RequestInit) =>
          ({
            ok: false,
            status: 403,
            headers: new Headers(),
            text: () =>
              new Promise<string>((_, reject) =>
                init!.signal!.addEventListener('abort', () =>
                  reject(new DOMException('Aborted', 'AbortError')),
                ),
              ),
          }) as unknown as Response,
      ),
    );
    const request = create(online()).then(
      () => null,
      (value: unknown) => value,
    );
    await vi.advanceTimersByTimeAsync(10000);
    const error = await request;
    expect((error as Error).message).toBe('public-unavailable');
    expect(error).not.toBeInstanceOf(PublicRequestError);
    expect(error).not.toBeInstanceOf(ClubStoppedError);
  });
});
