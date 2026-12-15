import { PROTOCOL_VERSION } from '../session';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicLobbyClient, currentOnlineNotificationTarget } from './publicLobby';
import { matchNotifications } from '../notifications';
import { ClubStoppedError, PublicRequestError } from './signaling';
import type { PublicSignaling, PublicReservation } from './signaling';
import {
  createGuestIdentity,
  createExchangeIdentity,
  openPublicInvitation,
  publicChallengeProof,
  sealPublicInvitation,
} from './publicCrypto';
import { createHostIdentity } from './signalCrypto';
import { decodeBytes, type Invitation } from './invitation';
import { metadataGameCode, serializeListing } from '../discovery';
vi.mock('../notifications', () => ({
  matchNotifications: {
    configureOnline: vi.fn(async () => undefined),
    clearOnline: vi.fn(async () => undefined),
  },
}));
const id = (n: number) => n.toString(16).padStart(32, '0');
const label = `P-${metadataGameCode('ludo')}ABCD`;
const listing = serializeListing(label, 'Private table title', 'ludo')!;
const clients: PublicLobbyClient[] = [];
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
});
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close().catch(() => undefined)));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function fixture(now?: () => number, online = false, host = true) {
  let notify!: (r: PublicReservation) => void;
  const control = { ready: Promise.resolve(), presence: vi.fn(), close: vi.fn() };
  const api: PublicSignaling = {
    create: vi.fn(async () => ({
      id: id(1),
      hostToken: 'h'.repeat(80),
      expires: Date.now() + 600000,
    })),
    open: vi.fn((_game, _lobby, reserved) => {
      notify = reserved;
      return control;
    }),
    search: vi.fn(async () => []),
    reserve: vi.fn(async () => ({
      id: id(2),
      seat: 1,
      reservationToken: 'r'.repeat(80),
      expires: Date.now() + 90000,
    })),
    room: vi.fn(async () => ({
      v: 2 as const,
      id: id(3),
      hostToken: 'h'.repeat(80),
      guestToken: 'g'.repeat(80),
      expires: Date.now() + 7200000,
      inviteExpires: Date.now() + 90000,
    })),
    fulfill: vi.fn(async () => undefined),
    read: vi.fn(async () => ({ state: 'pending' as const, seat: 1, expires: Date.now() + 90000 })),
    release: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
    park: vi.fn(async () => Date.now() + 300000),
  };
  let active = true;
  const hooks = {
    ...(now ? { now } : {}),
    context: () => ({
      game: 'ludo' as const,
      host,
      capacity: 4,
      label,
      listing,
      active,
      ...(online ? { online: true } : {}),
    }),
    changed: vi.fn(),
    host: vi.fn(),
    guest: vi.fn(),
    remove: vi.fn(),
  };
  const client = new PublicLobbyClient(api, hooks);
  clients.push(client);
  return {
    client,
    api,
    control,
    hooks,
    reserved: (r: PublicReservation) => notify(r),
    background: () => {
      active = false;
    },
    foreground: () => {
      active = true;
    },
  };
}
async function guestFixture(online = true) {
  const f = fixture(undefined, online, false);
  const host = await createHostIdentity();
  const expires = Date.now() + (online ? 150000 : 90000);
  f.client.candidates = [
    {
      id: id(1),
      game: 'ludo',
      protocol: PROTOCOL_VERSION,
      capacity: 4,
      humans: 1,
      chatEnabled: false,
      hostKey: host.publicKey,
      expires: Date.now() + 600000,
    },
  ];
  vi.mocked(f.api.reserve).mockResolvedValue({
    id: id(2),
    seat: 1,
    reservationToken: 'r'.repeat(80),
    expires,
  });
  vi.mocked(f.api.read).mockResolvedValue({ state: 'pending', seat: 1, expires });
  const ready = async () => {
    const args = vi.mocked(f.api.reserve).mock.calls[0]!;
    const exchange = await createExchangeIdentity();
    const invite: Invitation = {
      v: 2,
      kind: 'offer',
      id: id(3),
      secret: 'a'.repeat(64),
      hostKey: host.publicKey,
      guestToken: 'g'.repeat(80),
      expires,
      resumeExpires: Date.now() + 7200000,
      label,
      listing,
      seat: 1,
    };
    const envelope = await sealPublicInvitation(invite, exchange, {
      lobbyId: id(1),
      reservationId: id(2),
      seat: 1,
      guestKey: args[2],
      guestExchangeKey: args[3],
      hostKey: host.publicKey,
    });
    vi.mocked(f.api.read).mockResolvedValue({
      state: 'ready',
      seat: 1,
      expires,
      envelope,
      exchangeKey: exchange.publicKey,
      hostKey: host.publicKey,
    });
    return invite;
  };
  return { ...f, ready };
}
async function reservation() {
  const guest = await createGuestIdentity();
  return {
    id: id(2),
    seat: 1,
    expires: Date.now() + 90000,
    guestKey: guest.signing.publicKey,
    exchangeKey: guest.exchange.publicKey,
  };
}
describe('public invitation authentication', () => {
  it('opens only for the reserved guest and authenticates lobby, reservation, seat and host pin', async () => {
    const host = await createHostIdentity(),
      guest = await createGuestIdentity(),
      exchange = await createExchangeIdentity();
    const invite: Invitation = {
      v: 2,
      kind: 'offer',
      id: id(3),
      secret: 'a'.repeat(64),
      hostKey: host.publicKey,
      guestToken: 'g'.repeat(80),
      expires: Date.now() + 90000,
      resumeExpires: Date.now() + 7200000,
      label,
      listing,
      seat: 1,
    };
    const binding = {
      lobbyId: id(1),
      reservationId: id(2),
      seat: 1,
      guestKey: guest.signing.publicKey,
      guestExchangeKey: guest.exchange.publicKey,
      hostKey: host.publicKey,
    };
    const envelope = await sealPublicInvitation(invite, exchange, binding);
    expect(envelope).not.toContain(invite.secret);
    expect(await openPublicInvitation(envelope, exchange.publicKey, guest, binding)).toEqual(
      invite,
    );
    for (const patch of [
      { lobbyId: id(4) },
      { reservationId: id(5) },
      { seat: 2 },
      { hostKey: guest.signing.publicKey },
    ])
      await expect(
        openPublicInvitation(envelope, exchange.publicKey, guest, { ...binding, ...patch }),
      ).rejects.toThrow();
    await expect(
      openPublicInvitation(envelope, exchange.publicKey, await createGuestIdentity(), binding),
    ).rejects.toThrow();
    const proof = await publicChallengeProof(id(3), id(9), guest);
    const key = await crypto.subtle.importKey(
      'raw',
      decodeBytes(guest.signing.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        decodeBytes(proof),
        new TextEncoder().encode(`sg-public-v1|${id(3)}|guest|${id(9)}`),
      ),
    ).toBe(true);
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        decodeBytes(proof),
        new TextEncoder().encode(`sg-public-v1|${id(3)}|guest|${id(8)}`),
      ),
    ).toBe(false);
  });
});
describe('public waiting room lifecycle', () => {
  const notifications = {
    deviceId: id(99),
    title: 'Simple Games',
    body: 'Someone wants to join your game.',
    locale: 'en',
  };
  it('retains the same pending online reservation while the guest leaves before the host returns', async () => {
    const f = await guestFixture();
    vi.useFakeTimers();
    const joining = f.client.join(id(1));
    const result = joining.catch(() => null);
    await vi.waitFor(() => expect(f.api.read).toHaveBeenCalledOnce());
    f.background();
    await f.client.background();
    await vi.advanceTimersByTimeAsync(24000);
    expect(f.api.release).not.toHaveBeenCalled();
    expect(f.api.read).toHaveBeenCalledOnce();
    expect(f.client.status).toBe('joining');
    const invite = await f.ready();
    f.foreground();
    await f.client.resume();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(result).resolves.toEqual({ peerId: id(3) });
    expect(f.hooks.guest).toHaveBeenCalledWith(invite, expect.anything());
    expect(f.api.reserve).toHaveBeenCalledOnce();
    expect(f.api.release).not.toHaveBeenCalled();
  });
  it.each(['cancel', 'deadline'] as const)(
    'releases a background guest reservation on %s without restarting it',
    async (action) => {
      const f = await guestFixture();
      vi.useFakeTimers();
      const joining = f.client.join(id(1));
      const rejected = expect(joining).rejects.toThrow();
      await vi.waitFor(() => expect(f.api.read).toHaveBeenCalledOnce());
      f.background();
      await f.client.background();
      expect(f.api.release).not.toHaveBeenCalled();
      if (action === 'cancel') await f.client.close();
      else await vi.advanceTimersByTimeAsync(120001);
      await rejected;
      expect(f.api.release).toHaveBeenCalledOnce();
      f.foreground();
      await f.client.resume();
      await vi.advanceTimersByTimeAsync(10000);
      expect(f.api.reserve).toHaveBeenCalledOnce();
      expect(f.hooks.guest).not.toHaveBeenCalled();
    },
  );
  it('pauses a retry after an in-flight guest read is interrupted by background suspension', async () => {
    const f = await guestFixture();
    let rejectRead!: (error: Error) => void;
    vi.mocked(f.api.read).mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectRead = reject;
        }),
    );
    vi.useFakeTimers();
    const joining = f.client.join(id(1));
    const result = joining.catch(() => null);
    await vi.waitFor(() => expect(f.api.read).toHaveBeenCalledOnce());
    f.background();
    await f.client.background();
    // publicRequest maps an OS AbortError to this transient error only when the
    // caller's own cancellation signal has not been aborted.
    rejectRead(new PublicRequestError());
    await vi.advanceTimersByTimeAsync(24000);
    expect(f.api.read).toHaveBeenCalledOnce();
    expect(f.api.release).not.toHaveBeenCalled();
    const invite = await f.ready();
    f.foreground();
    await f.client.resume();
    await expect(result).resolves.toEqual({ peerId: id(3) });
    expect(f.hooks.guest).toHaveBeenCalledWith(invite, expect.anything());
    expect(f.api.reserve).toHaveBeenCalledOnce();
    expect(f.api.read).toHaveBeenCalledTimes(2);
    expect(f.api.release).not.toHaveBeenCalled();
  });
  it.each([new PublicRequestError(), new DOMException('Suspended', 'AbortError')])(
    'retains a parked host after a lost park response (%s) and resumes the original listing',
    async (failure) => {
      const f = fixture(undefined, true);
      await f.client.publish({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
      vi.mocked(f.api.park!).mockRejectedValueOnce(failure);
      f.background();
      await f.client.background().catch(() => undefined);
      expect(f.api.close).not.toHaveBeenCalled();
      expect(f.client.status).toBe('parked');
      expect(f.control.close).toHaveBeenCalledOnce();
      f.foreground();
      await f.client.resume();
      expect(f.api.create).toHaveBeenCalledOnce();
      expect(f.api.open).toHaveBeenCalledTimes(2);
      expect(f.client.status).toBe('waiting');
    },
  );
  it('retries a stale host control without extending the original parked deadline', async () => {
    const f = fixture(undefined, true);
    await f.client.publish({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
    vi.useFakeTimers();
    const parkedAt = Date.now();
    f.background();
    await f.client.background();
    const failedControl = () => {
      const ready = Promise.reject(new Error('public-closed'));
      void ready.catch(() => undefined);
      return { ready, presence: vi.fn(), close: vi.fn() };
    };
    vi.mocked(f.api.open).mockImplementation(failedControl);
    f.foreground();
    await f.client.resume().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(21001);
    expect(f.api.open).toHaveBeenCalledTimes(5); // Initial publish + four bounded resume attempts.
    expect(f.api.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300000 - (Date.now() - parkedAt) + 1);
    expect(f.api.close).toHaveBeenCalledOnce();
    expect(f.api.open).toHaveBeenCalledTimes(5);
    await f.client.resume();
    expect(f.api.create).toHaveBeenCalledOnce();
  });
  it('recovers a failed first resume and cancels queued control retries on explicit close', async () => {
    const f = fixture(undefined, true);
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    vi.useFakeTimers();
    f.background();
    await f.client.background();
    vi.mocked(f.api.open).mockImplementationOnce(() => {
      const ready = Promise.reject(new Error('public-closed'));
      void ready.catch(() => undefined);
      return { ready, presence: vi.fn(), close: vi.fn() };
    });
    f.foreground();
    await f.client.resume().catch(() => undefined);
    expect(f.api.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3001);
    expect(f.client.status).toBe('waiting');
    expect(f.api.open).toHaveBeenCalledTimes(3);
    f.control.presence.mockImplementationOnce(() => {
      throw new Error('public-closed');
    });
    await vi.advanceTimersByTimeAsync(30000);
    expect(f.client.status).toBe('failed');
    expect(f.api.close).not.toHaveBeenCalled();
    await f.client.close();
    await vi.advanceTimersByTimeAsync(60000);
    expect(f.api.open).toHaveBeenCalledTimes(3);
    expect(f.api.close).toHaveBeenCalledOnce();
  });
  it('retains an online recruitment without optional notifications when the host leaves the app', async () => {
    const f = fixture(undefined, true);
    const configured = vi.mocked(matchNotifications.configureOnline).mock.calls.length;
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    expect(matchNotifications.configureOnline).toHaveBeenCalledTimes(configured);
    f.background();
    await f.client.background();
    expect(f.client.status).toBe('parked');
    expect(f.api.park).toHaveBeenCalledOnce();
    expect(f.api.close).not.toHaveBeenCalled();
    f.foreground();
    await f.client.resume();
    expect(f.client.status).toBe('waiting');
    expect(f.api.create).toHaveBeenCalledOnce();
    expect(f.api.open).toHaveBeenCalledTimes(2);
  });
  it.each(['resume', 'cancel'] as const)(
    'retains in-flight invitation preparation while parked until %s',
    async (action) => {
      const f = fixture(undefined, true);
      const room = await f.api.room(
        'ludo',
        { id: id(1), hostToken: 'h'.repeat(80), expires: Date.now() + 600000 },
        id(2),
        new AbortController().signal,
      );
      let finish!: () => void;
      vi.mocked(f.api.room)
        .mockClear()
        .mockImplementation(
          () =>
            new Promise((resolve) => {
              finish = () => resolve(room);
            }),
        );
      await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
      const r = await reservation();
      f.reserved(r);
      f.background();
      await f.client.background();
      if (action === 'cancel') await f.client.close();
      finish();
      if (action === 'cancel') {
        await vi.waitFor(() => expect(f.api.release).toHaveBeenCalled());
        expect(f.api.fulfill).not.toHaveBeenCalled();
        expect(f.hooks.host).not.toHaveBeenCalled();
        f.foreground();
        await f.client.resume();
        expect(f.api.open).toHaveBeenCalledOnce();
        expect(f.client.pendingCount).toBe(0);
        return;
      }
      await vi.waitFor(() => expect(f.api.fulfill).toHaveBeenCalledOnce());
      expect(f.hooks.host).toHaveBeenCalledOnce();
      expect(f.api.release).not.toHaveBeenCalled();
      f.foreground();
      await f.client.resume();
      f.reserved(r);
      expect(f.api.room).toHaveBeenCalledOnce();
      expect(f.client.pendingCount).toBe(1);
    },
  );
  it('arms only an opted-in lobby, parks in background and resumes the same identity and room', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1, 2, 3], humans: 1, chatEnabled: false, notifications });
    expect(f.api.create).toHaveBeenCalledWith(
      'ludo',
      expect.objectContaining({ notificationDeviceId: id(99) }),
      expect.any(AbortSignal),
    );
    expect(matchNotifications.configureOnline).toHaveBeenCalledWith(
      expect.objectContaining({ lobbyId: id(1), game: 'ludo', title: notifications.title }),
    );
    expect(currentOnlineNotificationTarget()?.lobbyId).toBe(id(1));
    f.background();
    await f.client.background();
    expect(f.client.status).toBe('parked');
    expect(f.api.park).toHaveBeenCalledWith('ludo', expect.objectContaining({ id: id(1) }), {
      seats: [1, 2, 3],
      humans: 1,
      keepRooms: [],
    });
    expect(f.api.close).not.toHaveBeenCalled();
    const r = await reservation();
    f.reserved(r); // A frame acknowledged just as the app left is retained locally.
    expect(f.api.room).not.toHaveBeenCalled();
    f.foreground();
    await f.client.resume();
    expect(f.client.status).toBe('waiting');
    expect(f.api.create).toHaveBeenCalledTimes(1);
    expect(f.api.open).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(f.api.fulfill).toHaveBeenCalledTimes(1));
    await f.client.close();
    expect(currentOnlineNotificationTarget()).toBeNull();
    await vi.waitFor(() => expect(matchNotifications.clearOnline).toHaveBeenCalled());
  });
  it('keeps explicit cancellation authoritative over a delayed park response', async () => {
    const f = fixture();
    let resolve!: (expires: number) => void;
    vi.mocked(f.api.park!).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false, notifications });
    f.background();
    const parking = f.client.background();
    await f.client.close();
    resolve(Date.now() + 300000);
    await parking;
    f.foreground();
    await f.client.resume();
    expect(f.api.open).toHaveBeenCalledTimes(1);
    expect(currentOnlineNotificationTarget()).toBeNull();
    expect(f.client.status).toBe('idle');
  });
  it('checks notification expiry against the online server clock', async () => {
    let serverNow = Date.now() - 86400000;
    const f = fixture(() => serverNow);
    vi.mocked(f.api.create).mockResolvedValue({
      id: id(1),
      hostToken: 'h'.repeat(80),
      expires: serverNow + 600000,
    });
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false, notifications });
    expect(currentOnlineNotificationTarget()?.lobbyId).toBe(id(1));
    expect(matchNotifications.configureOnline).toHaveBeenLastCalledWith(
      expect.objectContaining({ serverNow }),
    );
    serverNow += 600001;
    expect(currentOnlineNotificationTarget()).toBeNull();
  });
  it('opens only one control when two resume requests wait for the same park response', async () => {
    const f = fixture();
    let resolve!: (expires: number) => void;
    vi.mocked(f.api.park!).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false, notifications });
    f.background();
    const parking = f.client.background();
    f.foreground();
    const a = f.client.resume(),
      b = f.client.resume();
    resolve(Date.now() + 300000);
    await Promise.all([parking, a, b]);
    expect(f.api.open).toHaveBeenCalledTimes(2);
    expect(f.client.status).toBe('waiting');
    await f.client.close();
    await vi.waitFor(() =>
      expect(matchNotifications.clearOnline).toHaveBeenLastCalledWith({ lobbyId: id(1) }),
    );
  });
  it('does not resume after the parked deadline and retains ordinary background close behavior', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false, notifications });
    vi.useFakeTimers();
    f.background();
    await f.client.background();
    await vi.advanceTimersByTimeAsync(300001);
    f.foreground();
    await f.client.resume();
    expect(f.api.open).toHaveBeenCalledTimes(1);
    expect(f.api.close).toHaveBeenCalledTimes(1);
    expect(currentOnlineNotificationTarget()).toBeNull();
    vi.useRealTimers();
    const ordinary = fixture();
    await ordinary.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    ordinary.background();
    await ordinary.client.background();
    expect(ordinary.api.park).not.toHaveBeenCalled();
    expect(ordinary.api.close).toHaveBeenCalledTimes(1);
  });
  it('recovers a transient host setup failure without handling a reservation twice', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    const notification = await reservation();
    vi.mocked(f.api.room).mockRejectedValueOnce(new PublicRequestError());
    vi.useFakeTimers();
    f.reserved(notification);
    f.reserved(notification);
    expect(f.client.pendingCount).toBe(1);
    await vi.advanceTimersByTimeAsync(1001);
    await vi.waitFor(() => expect(f.api.fulfill).toHaveBeenCalledOnce());
    expect(f.api.room).toHaveBeenCalledTimes(2);
    expect(f.hooks.host).toHaveBeenCalledOnce();
    expect(f.api.release).not.toHaveBeenCalled();
    f.client.joined(id(3));
    expect(f.client.pendingCount).toBe(0);
  });
  it('stays publishing until the directory acknowledges opening', async () => {
    const f = fixture();
    let ready!: () => void;
    f.control.ready = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const publishing = f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    await vi.waitFor(() => expect(f.api.open).toHaveBeenCalledOnce());
    expect(f.client.status).toBe('publishing');
    ready();
    await publishing;
    expect(f.client.status).toBe('waiting');
  });
  it('cleans up when the directory cannot acknowledge opening', async () => {
    const f = fixture();
    let fail!: () => void;
    f.control.ready = new Promise<void>((_resolve, reject) => {
      fail = () => reject(new Error('offline'));
    });
    const publishing = f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    const rejected = expect(publishing).rejects.toThrow('offline');
    await vi.waitFor(() => expect(f.api.open).toHaveBeenCalledOnce());
    fail();
    await rejected;
    expect(f.client.status).toBe('failed');
    expect(f.api.close).toHaveBeenCalledOnce();
    expect(f.control.close).toHaveBeenCalledOnce();
  });
  it('revalidates an expired search snapshot by reserving the exact selected lobby', async () => {
    const f = fixture();
    f.hooks.context = () => ({
      game: 'ludo',
      host: false,
      capacity: 4,
      label,
      listing,
      active: true,
    });
    f.client.candidates = [
      {
        id: id(1),
        game: 'ludo',
        protocol: PROTOCOL_VERSION,
        capacity: 4,
        humans: 1,
        chatEnabled: false,
        hostKey: (await createHostIdentity()).publicKey,
        expires: Date.now() - 1000,
      },
    ];
    vi.mocked(f.api.reserve).mockRejectedValue(new Error('closed'));
    await expect(f.client.join(id(1))).rejects.toThrow('closed');
    expect(f.api.reserve).toHaveBeenCalledOnce();
    expect(f.client.refusal).toBeNull();
    expect(vi.mocked(f.api.reserve).mock.calls[0]?.slice(0, 2)).toEqual(['ludo', id(1)]);
    expect(f.api.search).not.toHaveBeenCalled();
  });
  it('retries transient reservation responses with identical keys, and aborts retry waits on close', async () => {
    const f = fixture();
    f.hooks.context = () => ({
      game: 'ludo',
      host: false,
      capacity: 4,
      label,
      listing,
      active: true,
    });
    f.client.candidates = [
      {
        id: id(1),
        game: 'ludo',
        protocol: PROTOCOL_VERSION,
        capacity: 4,
        humans: 1,
        chatEnabled: false,
        hostKey: (await createHostIdentity()).publicKey,
        expires: Date.now() + 90000,
      },
    ];
    vi.mocked(f.api.reserve).mockRejectedValueOnce(new PublicRequestError(2000));
    vi.mocked(f.api.read).mockRejectedValue(new PublicRequestError(30000));
    vi.useFakeTimers();
    const joining = f.client.join(id(1));
    const rejected = expect(joining).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(f.api.reserve).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.api.reserve).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.api.reserve).toHaveBeenCalledTimes(2);
    expect(vi.mocked(f.api.reserve).mock.calls[0]).toEqual(vi.mocked(f.api.reserve).mock.calls[1]);
    expect(f.api.read).toHaveBeenCalledOnce();
    await f.client.close();
    await rejected;
    const reads = vi.mocked(f.api.read).mock.calls.length;
    await vi.advanceTimersByTimeAsync(60000);
    expect(f.api.read).toHaveBeenCalledTimes(reads);
  });
  it('bounds transient poll retries and releases its seat', async () => {
    const f = fixture();
    f.hooks.context = () => ({
      game: 'ludo',
      host: false,
      capacity: 4,
      label,
      listing,
      active: true,
    });
    f.client.candidates = [
      {
        id: id(1),
        game: 'ludo',
        protocol: PROTOCOL_VERSION,
        capacity: 4,
        humans: 1,
        chatEnabled: false,
        hostKey: (await createHostIdentity()).publicKey,
        expires: Date.now() + 90000,
      },
    ];
    vi.mocked(f.api.read).mockRejectedValue(new PublicRequestError());
    vi.useFakeTimers();
    const joining = f.client.join(id(1));
    const rejected = expect(joining).rejects.toThrow('public-temporarily-unavailable');
    await vi.waitFor(() => expect(f.api.read).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(3001);
    await rejected;
    expect(f.api.read).toHaveBeenCalledTimes(3);
    expect(f.api.release).toHaveBeenCalledOnce();
    expect(f.client.status).toBe('failed');
  });
  it('sends presence only while recruiting and closes with only controller-joined room IDs', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1, 2, 3], humans: 1, chatEnabled: true });
    f.reserved(await reservation());
    await vi.waitFor(() => expect(f.api.fulfill).toHaveBeenCalled());
    f.client.joined(id(3));
    f.client.update([2, 3], 2);
    expect(f.control.presence).toHaveBeenLastCalledWith({
      seats: [2, 3],
      humans: 2,
      keepRooms: [id(3)],
    });
    expect(f.hooks.remove).not.toHaveBeenCalled();
    await f.client.close();
    expect(f.api.close).toHaveBeenLastCalledWith('ludo', expect.anything(), [id(3)]);
    expect(f.control.close).toHaveBeenCalledOnce();
    expect(f.client.status).toBe('idle');
  });
  it('invalidates an old reservation across CPU then open even when room creation completes late', async () => {
    const f = fixture();
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    const room = f.api.room;
    f.api.room = vi.fn(async (...args: Parameters<PublicSignaling['room']>) => {
      await wait;
      return room(...args);
    });
    await f.client.publish({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
    f.reserved(await reservation());
    expect(f.api.room).toHaveBeenCalledOnce();
    f.client.update([2, 3], 1);
    f.client.update([1, 2, 3], 1);
    release();
    await vi.waitFor(() => expect(f.api.release).toHaveBeenCalled());
    expect(f.hooks.host).not.toHaveBeenCalled();
    expect(f.api.fulfill).not.toHaveBeenCalled();
  });
  it('invalidates reservation work immediately on background and waits for close success', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    let release!: () => void;
    f.api.close = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    f.background();
    const closing = f.client.close();
    expect(f.client.status).toBe('idle');
    f.reserved(await reservation());
    expect(f.api.room).not.toHaveBeenCalled();
    expect(f.control.close).not.toHaveBeenCalled();
    release();
    await closing;
    expect(f.control.close).toHaveBeenCalledOnce();
  });
  it('does not periodically refresh search and enforces an explicit refresh cooldown', async () => {
    const f = fixture();
    f.hooks.context = () => ({
      game: 'ludo',
      host: false,
      capacity: 4,
      label,
      listing,
      active: true,
    });
    vi.useFakeTimers();
    await f.client.search();
    await expect(f.client.search()).rejects.toThrow('search-cooldown');
    await vi.advanceTimersByTimeAsync(60000);
    expect(f.api.search).toHaveBeenCalledOnce();
    await f.client.search();
    expect(f.api.search).toHaveBeenCalledTimes(2);
  });
  it('does not create a new listing if backgrounded while an earlier close is pending', async () => {
    const f = fixture();
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    let finish!: () => void;
    f.api.close = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const closing = f.client.close();
    const publishing = f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    const rejected = expect(publishing).rejects.toThrow('public-unavailable');
    f.background();
    finish();
    await closing;
    await rejected;
    expect(f.api.create).toHaveBeenCalledOnce();
  });
  it.each([
    { online: false, reservationMs: 90000, waitMs: 60000 },
    { online: true, reservationMs: 150000, waitMs: 120000 },
    { online: true, reservationMs: 90000, waitMs: 90000 },
  ])(
    'bounds host-return polling to $waitMs ms with a $reservationMs ms reservation (online=$online)',
    async ({ online, reservationMs, waitMs }) => {
      const f = fixture(undefined, online);
      const host = await createHostIdentity();
      f.hooks.context = () => ({
        game: 'ludo',
        host: false,
        capacity: 4,
        label,
        listing,
        active: true,
        ...(online ? { online: true } : {}),
      });
      f.client.candidates = [
        {
          id: id(1),
          game: 'ludo',
          protocol: PROTOCOL_VERSION,
          capacity: 4,
          humans: 1,
          chatEnabled: false,
          hostKey: host.publicKey,
          expires: Date.now() + 600000,
        },
      ];
      const reservationExpires = Date.now() + reservationMs;
      vi.mocked(f.api.reserve).mockResolvedValue({
        id: id(2),
        seat: 1,
        reservationToken: 'r'.repeat(80),
        expires: reservationExpires,
      });
      vi.mocked(f.api.read).mockResolvedValue({
        state: 'pending',
        seat: 1,
        expires: reservationExpires,
      });
      vi.useFakeTimers();
      const joining = f.client.join(id(1));
      const rejected = expect(joining).rejects.toThrow();
      await vi.waitFor(() => expect(f.api.read).toHaveBeenCalled());
      if (online) {
        await vi.advanceTimersByTimeAsync(60000);
        expect(f.api.release).not.toHaveBeenCalled();
        expect(f.client.status).toBe('joining');
      }
      await vi.advanceTimersByTimeAsync(waitMs - (online ? 60000 : 0) + 1);
      await rejected;
      expect(f.api.release).toHaveBeenCalledOnce();
      expect(f.client.status).toBe('failed');
      const reads = vi.mocked(f.api.read).mock.calls.length;
      expect(reads).toBeLessThanOrEqual(waitMs / 2000 + 1);
      await vi.advanceTimersByTimeAsync(60000);
      expect(f.api.read).toHaveBeenCalledTimes(reads);
    },
  );
});
describe('club-stopped refusal reason', () => {
  const statuses = (f: ReturnType<typeof fixture>) => {
    const seen: { status: string; refusal: string | null }[] = [];
    f.hooks.changed.mockImplementation(() =>
      seen.push({ status: f.client.status, refusal: f.client.refusal }),
    );
    return seen;
  };
  const refusedPublish = async (f: ReturnType<typeof fixture>) => {
    vi.mocked(f.api.create).mockRejectedValueOnce(new ClubStoppedError());
    await expect(f.client.publish({ seats: [1], humans: 1, chatEnabled: false })).rejects.toThrow(
      'public-unavailable',
    );
    expect(f.client.status).toBe('failed');
    expect(f.client.refusal).toBe('club-stopped');
  };
  const refusedReserve = async (f: Awaited<ReturnType<typeof guestFixture>>) => {
    vi.mocked(f.api.reserve).mockRejectedValueOnce(new ClubStoppedError());
    await expect(f.client.join(id(1))).rejects.toBeInstanceOf(ClubStoppedError);
    expect(f.api.reserve).toHaveBeenCalledOnce();
    expect(f.client.status).toBe('failed');
    expect(f.client.refusal).toBe('club-stopped');
  };
  it('a refused publish sets failed with refusal club-stopped, and the next publish clears it', async () => {
    const f = fixture(undefined, true);
    const seen = statuses(f);
    await refusedPublish(f);
    expect(f.api.close).not.toHaveBeenCalled();
    const from = seen.findIndex((entry) => entry.status === 'publishing');
    expect(seen.slice(from).map((entry) => entry.status)).toEqual(['publishing', 'idle', 'failed']);
    seen.length = 0;
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    expect(seen.find((entry) => entry.status === 'publishing')?.refusal).toBeNull();
    expect(f.client.status).toBe('waiting');
    expect(f.client.refusal).toBeNull();
  });
  it('a refused reserve is not retried and sets the refusal', async () => {
    const f = await guestFixture();
    await refusedReserve(f);
  });
  it('a local failure after a refusal does not reuse it', async () => {
    const inactive = fixture(undefined, true);
    await refusedPublish(inactive);
    inactive.background();
    await expect(
      inactive.client.publish({ seats: [1], humans: 1, chatEnabled: false }),
    ).rejects.toThrow('public-unavailable');
    expect(inactive.client.status).toBe('failed');
    expect(inactive.client.refusal).toBeNull();

    const seats = fixture(undefined, true);
    await refusedPublish(seats);
    await expect(
      seats.client.publish({ seats: [], humans: 1, chatEnabled: false }),
    ).rejects.toThrow('invalid-seats');
    expect(seats.client.status).toBe('idle');
    expect(seats.client.refusal).toBeNull();

    const unknown = await guestFixture();
    await refusedReserve(unknown);
    await expect(unknown.client.join('unknown-id')).rejects.toThrow('public-unavailable');
    expect(unknown.client.status).toBe('failed');
    expect(unknown.client.refusal).toBeNull();

    const cooling = await guestFixture();
    await refusedReserve(cooling);
    cooling.client.searchAvailableAt = Date.now() + 10000;
    await expect(cooling.client.search()).rejects.toThrow('search-cooldown');
    expect(cooling.client.status).toBe('failed');
    expect(cooling.client.refusal).toBeNull();
  });
  it('a failed status raised without a reason clears a held one', async () => {
    const f = fixture(undefined, true);
    const seen = statuses(f);
    await f.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    expect(f.client.status).toBe('waiting');
    f.client.refusal = 'club-stopped';
    vi.mocked(f.api.close).mockRejectedValueOnce(new Error('offline'));
    seen.length = 0;
    await f.client.close().catch(() => undefined);
    // close() first idles (which keeps the reason), then fails without one.
    expect(seen.map((entry) => entry.status)).toEqual(['idle', 'failed']);
    expect(seen[0]!.refusal).toBe('club-stopped');
    expect(f.client.status).toBe('failed');
    expect(f.client.refusal).toBeNull();
  });
  it.each([
    new Error('public-unavailable'),
    new Error('invalid-public-response'),
    new PublicRequestError(),
  ])('a publish failure that is not the stopped refusal carries no reason (%s)', async (error) => {
    const f = fixture(undefined, true);
    vi.mocked(f.api.create).mockRejectedValueOnce(error);
    await expect(f.client.publish({ seats: [1], humans: 1, chatEnabled: false })).rejects.toBe(
      error,
    );
    expect(f.client.status).toBe('failed');
    expect(f.client.refusal).toBeNull();
  });
  it('a reserve failure that is not the stopped refusal carries no reason', async () => {
    const f = await guestFixture();
    vi.mocked(f.api.reserve).mockRejectedValueOnce(new Error('public-unavailable'));
    await expect(f.client.join(id(1))).rejects.toThrow('public-unavailable');
    expect(f.client.status).toBe('failed');
    expect(f.client.refusal).toBeNull();
  });
  it('a reserve that runs out of retries carries no reason', async () => {
    const retried = await guestFixture();
    vi.mocked(retried.api.reserve).mockRejectedValue(new PublicRequestError());
    vi.useFakeTimers();
    const joining = retried.client.join(id(1));
    const rejected = expect(joining).rejects.toBeInstanceOf(PublicRequestError);
    await vi.waitFor(() => expect(retried.api.reserve).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() => expect(retried.api.reserve).toHaveBeenCalledTimes(2));
    await vi.advanceTimersByTimeAsync(2000);
    await rejected;
    expect(retried.api.reserve).toHaveBeenCalledTimes(3);
    expect(retried.client.status).toBe('failed');
    expect(retried.client.refusal).toBeNull();
  });
  it('going to the background after a refusal keeps the reason', async () => {
    const host = fixture(undefined, true);
    await refusedPublish(host);
    await host.client.background();
    expect(host.client.status).toBe('idle');
    expect(host.client.refusal).toBe('club-stopped');
    await host.client.publish({ seats: [1], humans: 1, chatEnabled: false });
    expect(host.client.status).toBe('waiting');
    expect(host.client.refusal).toBeNull();

    const guest = await guestFixture();
    await refusedReserve(guest);
    await guest.client.background();
    expect(guest.client.status).toBe('idle');
    expect(guest.client.refusal).toBe('club-stopped');
    vi.mocked(guest.api.reserve).mockClear();
    vi.useFakeTimers();
    const joining = guest.client.join(id(1));
    await vi.waitFor(() => expect(guest.api.read).toHaveBeenCalledOnce());
    expect(guest.client.status).toBe('joining');
    expect(guest.client.refusal).toBeNull();
    await guest.ready();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(joining).resolves.toEqual({ peerId: id(3) });
    expect(guest.client.refusal).toBeNull();
  });
});
