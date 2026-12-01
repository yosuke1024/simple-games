import { PROTOCOL_VERSION } from '../session';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicLobbyClient } from './publicLobby';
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
function fixture() {
  let notify!: (r: PublicReservation) => void;
  const control = { presence: vi.fn(), close: vi.fn() };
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
  };
  let active = true;
  const hooks = {
    context: () => ({ game: 'ludo' as const, host: true, capacity: 4, label, listing, active }),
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
  };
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
  it('bounds guest reservation polling to one minute and releases the failed seat', async () => {
    const f = fixture();
    const host = await createHostIdentity();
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
        hostKey: host.publicKey,
        expires: Date.now() + 600000,
      },
    ];
    vi.useFakeTimers();
    const joining = f.client.join(id(1));
    const rejected = expect(joining).rejects.toThrow();
    await vi.waitFor(() => expect(f.api.read).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(60001);
    await rejected;
    expect(f.api.release).toHaveBeenCalledOnce();
    expect(f.client.status).toBe('failed');
    const reads = vi.mocked(f.api.read).mock.calls.length;
    expect(reads).toBeLessThanOrEqual(31);
    await vi.advanceTimersByTimeAsync(60000);
    expect(f.api.read).toHaveBeenCalledTimes(reads);
  });
});
