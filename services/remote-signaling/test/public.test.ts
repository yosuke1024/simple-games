import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from 'ws';
import { applyQuota, GAME_CAPACITY, PUBLIC_GAME_PROTOCOL } from '../src/publicPolicy.ts';
import { signValue } from '../src/auth.ts';

const origin = 'https://localhost',
  secret = 'public-tests-only-signing-secret-at-least-32-characters';
let mf: Miniflare, base: string, script: string, dir: string;
const sockets = new Set<WebSocket>();
type Lobby = { id: string; hostToken: string; expires: number; game: string };
type Reservation = { id: string; reservationToken: string; seat: number; expires: number };
type Room = {
  id: string;
  hostToken: string;
  guestToken: string;
  expires: number;
  inviteExpires: number;
};
async function key() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  return {
    pair,
    public: Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url'),
  };
}
async function request(path: string, method = 'GET', body?: unknown, token?: string) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: origin,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
async function created(game = 'ludo', seats = [1, 2, 3], humans = 1, chat = false) {
  const host = await key();
  const response = await request('/v1/lobbies', 'POST', {
    v: 1,
    game,
    protocol: 7,
    capacity: GAME_CAPACITY[game],
    seats,
    humans,
    chat,
    hostKey: host.public,
  });
  assert.equal(response.status, 201);
  return { ...((await response.json()) as Lobby), game };
}
class Peer {
  ws: WebSocket;
  opened: Promise<void>;
  closed: Promise<number>;
  queue: unknown[] = [];
  waiting: Array<(value: any) => void> = [];
  constructor(path: string, protocol: string, token: string) {
    const options: WebSocket.ClientOptions & { closeTimeout: number } = {
      origin,
      closeTimeout: 500,
    };
    this.ws = new WebSocket(
      base.replace('http:', 'ws:') + path,
      [protocol, 'sg-token.' + token],
      options,
    );
    sockets.add(this.ws);
    this.opened = new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.closed = new Promise((resolve) => this.ws.once('close', (code) => resolve(code)));
    this.ws.on('message', (raw) => {
      const value = JSON.parse(raw.toString()),
        take = this.waiting.shift();
      if (take) take(value);
      else this.queue.push(value);
    });
  }
  next(): Promise<any> {
    if (this.queue.length) return Promise.resolve(this.queue.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('message timeout')), 3000);
      this.waiting.push((value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });
  }
  send(value: unknown) {
    this.ws.send(JSON.stringify(value));
  }
}
const path = (l: Lobby) => `/v1/lobbies/${l.game}/${l.id}`;
async function control(l: Lobby, version = 1) {
  const peer = new Peer(path(l), `sg-lobby.v${version}`, l.hostToken);
  await peer.opened;
  return peer;
}
async function reserve(l: Lobby, k: Awaited<ReturnType<typeof key>>) {
  const response = await request(path(l) + '/reservations', 'POST', {
    guestKey: k.public,
    exchangeKey: k.public,
  });
  return response;
}
async function allocate(l: Lobby, r: Reservation) {
  const response = await request(path(l) + `/reservations/${r.id}/room`, 'POST', {}, l.hostToken);
  assert.equal(response.status, 201);
  return (await response.json()) as Room;
}
async function fulfill(l: Lobby, r: Reservation, k: Awaited<ReturnType<typeof key>>) {
  const response = await request(
    path(l) + `/reservations/${r.id}/fulfill`,
    'POST',
    { envelope: 'A'.repeat(100), exchangeKey: k.public },
    l.hostToken,
  );
  assert.equal(response.status, 200);
}
async function search(game = 'ludo', chat: boolean | null = null, retainIds?: string[]) {
  const response = await request('/v1/lobbies/search', 'POST', {
    v: 1,
    game,
    protocol: 7,
    chat,
    ...(retainIds ? { retainIds } : {}),
  });
  assert.equal(response.status, 200);
  return ((await response.json()) as { candidates: any[] }).candidates;
}
async function proof(k: Awaited<ReturnType<typeof key>>, room: Room, challenge: string) {
  return Buffer.from(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      k.pair.privateKey,
      new TextEncoder().encode(`sg-public-v1|${room.id}|guest|${challenge}`),
    ),
  ).toString('base64url');
}
async function pair(room: Room, k: Awaited<ReturnType<typeof key>>) {
  const host = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.hostToken);
  await host.opened;
  const guest = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken);
  await guest.opened;
  const challenge = await guest.next();
  assert.equal(challenge.type, 'challenge');
  guest.send({ type: 'auth', proof: await proof(k, room, challenge.challenge) });
  const [a, b] = await Promise.all([host.next(), guest.next()]);
  assert.deepEqual(a, b);
  assert.equal(a.type, 'ready');
  return { host, guest };
}
async function exchange(host: Peer, guest: Peer) {
  host.send({ type: 'signal', payload: 'A'.repeat(100) });
  assert.equal((await guest.next()).from, 'host');
  guest.send({ type: 'signal', payload: 'B'.repeat(100) });
  assert.equal((await host.next()).from, 'guest');
}
async function done(host: Peer, guest: Peer) {
  host.send({ type: 'done' });
  guest.send({ type: 'done' });
  assert.deepEqual(await Promise.all([host.closed, guest.closed]), [1000, 1000]);
}
before(async () => {
  script = (
    await build({
      entryPoints: ['test/faultWorker.ts'],
      bundle: true,
      write: false,
      format: 'esm',
      target: 'es2022',
      external: ['cloudflare:workers'],
    })
  ).outputFiles![0]!.text;
});
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'sg-public-'));
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'public-test',
          script,
          modules: true,
          compatibilityDate: '2026-11-01',
          bindings: { SIGNING_SECRET: secret, SERVICE_ENABLED: '1' },
          durableObjects: {
            ROOMS: { className: 'SignalingRoom', useSQLite: true },
            ADMISSION: { className: 'Admission', useSQLite: true },
            DIRECTORY: { className: 'PublicDirectory', useSQLite: true },
          },
          ratelimits: {
            EDGE_RATE: { namespace_id: '2026120186', simple: { limit: 120, period: 60 } },
          },
        },
      ],
      resourcePersistencePath: dir,
      unsafeInspectDurableObjects: true,
    }),
  );
  base = (await mf.ready).origin;
});
afterEach(async () => {
  for (const ws of sockets) if (ws.readyState !== WebSocket.CLOSED) ws.terminate();
  sockets.clear();
  await mf.dispose();
  await rm(dir, { recursive: true, force: true });
});
after(() => {});
describe('public discovery, reservation, and proof-bound signaling', { timeout: 90_000 }, () => {
  it('acknowledges v2 public presence and stops reservation retries after host acknowledgement', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby, 2);
    const ready = await ctl.next();
    assert.equal(ready.type, 'ready');
    assert.equal(ready.expires, lobby.expires);
    assert.ok(ready.presenceExpires > Date.now() && ready.presenceExpires <= Date.now() + 90000);
    ctl.send({ type: 'presence', seats: [1], humans: 1, keepRooms: [] });
    const presence = await ctl.next();
    assert.equal(presence.type, 'presence');
    assert.ok(presence.presenceExpires >= ready.presenceExpires);
    const r = (await (await reserve(lobby, await key())).json()) as Reservation;
    assert.ok(r.expires > Date.now() + 60000 && r.expires <= Date.now() + 90000);
    assert.equal((await ctl.next()).reservation.id, r.id);
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    await storage.exec(
      "UPDATE reservations SET body=json_set(body,'$.delivery.sentAt',0) WHERE id=?",
      r.id,
    );
    await request(path(lobby) + `/reservations/${r.id}`, 'GET', undefined, r.reservationToken);
    assert.equal((await ctl.next()).reservation.id, r.id);
    ctl.send({ type: 'ack', reservationId: r.id });
    // A subsequent presence reply is an ordering barrier for ACK processing.
    ctl.send({ type: 'presence', seats: [1], humans: 1, keepRooms: [] });
    assert.equal((await ctl.next()).type, 'presence');
    await mf.unsafeEvictDurableObject('public-test', 'PublicDirectory', {
      name: 'yacht',
      webSockets: 'hibernate',
    });
    await storage.exec(
      "UPDATE reservations SET body=json_set(body,'$.delivery.sentAt',0) WHERE id=?",
      r.id,
    );
    ctl.send({ type: 'sync' });
    ctl.send({ type: 'presence', seats: [1], humans: 1, keepRooms: [] });
    assert.equal((await ctl.next()).type, 'presence');
    const row = await storage.exec('SELECT body FROM reservations WHERE id=?', r.id);
    assert.equal(JSON.parse(row[0]!.body as string).delivery.attempts, 2);
  });
  it('caps unacknowledged reservation notifications without extending their deadline', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby, 2);
    await ctl.next();
    const r = (await (await reserve(lobby, await key())).json()) as Reservation;
    await ctl.next();
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    for (let attempt = 2; attempt <= 4; attempt++) {
      await storage.exec(
        "UPDATE reservations SET body=json_set(body,'$.delivery.sentAt',0) WHERE id=?",
        r.id,
      );
      const poll = await request(
        path(lobby) + `/reservations/${r.id}`,
        'GET',
        undefined,
        r.reservationToken,
      );
      assert.equal(((await poll.json()) as Reservation).expires, r.expires);
      if (attempt <= 3) assert.equal((await ctl.next()).reservation.id, r.id);
    }
    ctl.send({ type: 'presence', seats: [1], humans: 1, keepRooms: [] });
    assert.equal((await ctl.next()).type, 'presence');
    const row = await storage.exec('SELECT body FROM reservations WHERE id=?', r.id);
    assert.equal(JSON.parse(row[0]!.body as string).delivery.attempts, 3);
  });
  it('allows three guests to acknowledge and update seats together but bounds v2 control bursts', async () => {
    const lobby = await created(),
      ctl = await control(lobby, 2);
    await ctl.next();
    ctl.send({ type: 'presence', seats: [1, 2, 3], humans: 1, keepRooms: [] });
    assert.equal((await ctl.next()).type, 'presence');
    const reservations: Reservation[] = [];
    for (let i = 0; i < 3; i++) {
      const r = (await (await reserve(lobby, await key())).json()) as Reservation;
      assert.equal((await ctl.next()).reservation.id, r.id);
      reservations.push(r);
    }
    for (const [i, r] of reservations.entries()) {
      ctl.send({ type: 'ack', reservationId: r.id });
      const presence = {
        type: 'presence',
        seats: [1, 2, 3].filter((seat) => seat > i + 1),
        humans: i + 2,
        keepRooms: [],
      };
      // Joined-room and controller-seat updates can both occur in the same turn.
      ctl.send(presence);
      ctl.send(presence);
      assert.equal((await ctl.next()).type, 'presence');
      assert.equal((await ctl.next()).type, 'presence');
    }
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'ludo',
    });
    const row = await storage.exec('SELECT body FROM lobbies WHERE id=?', lobby.id);
    const state = JSON.parse(row[0]!.body as string);
    assert.equal(state.humans, 4);
    assert.equal(state.closed, false);
    assert.equal(state.burst, 10);
    for (let i = 0; i < 7; i++) ctl.send({ type: 'sync' });
    assert.equal(await ctl.closed, 1000);
  });
  it('recovers a failed host notification and safely repeats reserve and fulfill requests', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby, 2),
      k = await key();
    await ctl.next();
    assert.equal((await request('/__test-notify-fault/yacht')).status, 204);
    const response = await reserve(lobby, k);
    assert.equal(response.status, 201);
    const r = (await response.json()) as Reservation;
    const repeated = await reserve(lobby, k);
    assert.equal(repeated.status, 201);
    assert.deepEqual(await repeated.json(), r);
    const changed = await request(path(lobby) + '/reservations', 'POST', {
      guestKey: k.public,
      exchangeKey: (await key()).public,
    });
    assert.equal(changed.status, 409);
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    await storage.exec(
      "UPDATE reservations SET body=json_set(body,'$.delivery.sentAt',0) WHERE id=?",
      r.id,
    );
    ctl.send({ type: 'sync' });
    assert.equal((await ctl.next()).reservation.id, r.id);
    const room = await allocate(lobby, r);
    assert.deepEqual(await allocate(lobby, r), room);
    const payload = { envelope: 'A'.repeat(100), exchangeKey: k.public };
    for (let retry = 0; retry < 2; retry++) {
      assert.equal(
        (
          await request(
            path(lobby) + `/reservations/${r.id}/fulfill`,
            'POST',
            payload,
            lobby.hostToken,
          )
        ).status,
        200,
      );
    }
    assert.equal(
      (
        await request(
          path(lobby) + `/reservations/${r.id}/fulfill`,
          'POST',
          { ...payload, envelope: 'B'.repeat(100) },
          lobby.hostToken,
        )
      ).status,
      400,
    );
    const row = await storage.exec('SELECT body FROM lobbies WHERE id=?', lobby.id);
    assert.equal(JSON.parse(row[0]!.body as string).reservations, 1);
  });
  it('retains eligible candidates in order and replaces closed or full entries', async () => {
    const a = await created(),
      b = await created(),
      c = await created(),
      d = await created('ludo', [2, 3], 2);
    for (const lobby of [a, b, c, d]) await control(lobby);
    assert.deepEqual(
      (await search('ludo', null, [b.id, a.id, c.id])).map((x) => x.id),
      [b.id, a.id, c.id],
    );
    await request(path(b) + '/close', 'POST', { keepRooms: [] }, b.hostToken);
    assert.deepEqual(
      (await search('ludo', null, [b.id, a.id, c.id])).map((x) => x.id),
      [a.id, c.id, d.id],
    );
    await reserve(a, await key());
    await reserve(a, await key());
    await reserve(a, await key());
    assert.deepEqual(
      (await search('ludo', null, [a.id, c.id])).map((x) => x.id),
      [c.id, d.id],
    );
    assert.equal((await search('ludo', true, [c.id, d.id])).length, 0);
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'ludo',
    });
    await storage.exec(
      "UPDATE lobbies SET presence=0,body=json_set(body,'$.presence',0) WHERE id=?",
      c.id,
    );
    assert.deepEqual(
      (await search('ludo', null, [c.id, d.id])).map((x) => x.id),
      [d.id],
    );
    assert.equal((await search('yacht', null, [d.id])).length, 0);
    for (const retainIds of [[c.id, c.id], [a.id, b.id, c.id, d.id], ['invalid'], null]) {
      assert.equal(
        (
          await request('/v1/lobbies/search', 'POST', {
            v: 1,
            game: 'ludo',
            protocol: 7,
            chat: null,
            retainIds,
          })
        ).status,
        400,
      );
    }
  });
  it('returns only three matching candidates, favors human count, and discloses no credentials', async () => {
    const cpu = await created('ludo', [1], 1),
      two = await created('ludo', [2, 3], 2),
      three = await created('ludo', [3], 3),
      chat = await created('ludo', [1, 2, 3], 1, true);
    for (const lobby of [cpu, two, three, chat]) await control(lobby);
    const candidates = await search();
    assert.equal(candidates.length, 3);
    assert.equal(candidates[0].id, three.id);
    assert.equal(candidates[1].id, two.id);
    assert.deepEqual(
      Object.keys(candidates[0]).sort(),
      [
        'id',
        'game',
        'protocol',
        'capacity',
        'occupied',
        'available',
        'chat',
        'hostKey',
        'expires',
      ].sort(),
    );
    assert.equal((await search('yacht')).length, 0);
    assert.equal((await search('ludo', true))[0].id, chat.id);
    const bad = await request('/v1/lobbies/search', 'POST', {
      v: 1,
      game: 'ludo',
      protocol: 1,
      chat: null,
    });
    assert.equal(bad.status, 400);
  });
  it('atomically grants one last seat and releases failed reservations before reuse', async () => {
    const lobby = await created('yacht', [1]),
      host = await control(lobby),
      a = await key(),
      b = await key();
    const replies = await Promise.all([reserve(lobby, a), reserve(lobby, b)]);
    assert.deepEqual(replies.map((r) => r.status).sort(), [201, 409]);
    const r = (await replies.find((r) => r.status === 201)!.json()) as Reservation;
    assert.equal((await host.next()).reservation.id, r.id);
    assert.equal((await search('yacht')).length, 0);
    const room = await allocate(lobby, r);
    assert.equal(
      (
        await request(
          path(lobby) + `/reservations/${r.id}/fulfill`,
          'POST',
          { envelope: 'A'.repeat(100), exchangeKey: a.public },
          r.reservationToken,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await request(
          path(lobby) + `/reservations/${r.id}`,
          'DELETE',
          undefined,
          r.reservationToken,
        )
      ).status,
      204,
    );
    assert.equal((await search('yacht'))[0].available, 1);
    await assert.rejects(
      new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken).opened,
      /410/,
    );
    assert.equal((await reserve(lobby, a)).status, 201);
  });
  it('requires the reserved guest private key, rejects replay, and preserves old private v2 behavior', async () => {
    const lobby = await created('yacht', [1]),
      hostControl = await control(lobby),
      k = await key();
    const r = (await (await reserve(lobby, k)).json()) as Reservation;
    await hostControl.next();
    const room = await allocate(lobby, r);
    await fulfill(lobby, r, k);
    const poll = await request(
      path(lobby) + `/reservations/${r.id}`,
      'GET',
      undefined,
      r.reservationToken,
    );
    assert.equal(((await poll.json()) as { state: string }).state, 'ready');
    const host = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.hostToken);
    await host.opened;
    const stolen = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken);
    await stolen.opened;
    const oldChallenge = await stolen.next();
    const validOldProof = await proof(k, room, oldChallenge.challenge);
    stolen.send({ type: 'auth', proof: await proof(await key(), room, oldChallenge.challenge) });
    assert.equal(await stolen.closed, 1008);
    const replay = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken);
    await replay.opened;
    await replay.next();
    replay.send({ type: 'auth', proof: validOldProof });
    assert.equal(await replay.closed, 1008);
    const guest = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken);
    await guest.opened;
    const challenge = await guest.next();
    guest.send({ type: 'auth', proof: await proof(k, room, challenge.challenge) });
    assert.equal((await host.next()).type, 'ready');
    await guest.next();
    await exchange(host, guest);
    await done(host, guest);
    const legacyResponse = await request('/v1/rooms', 'POST', { v: 2, seat: 1 });
    assert.equal(legacyResponse.status, 201);
    const legacy = (await legacyResponse.json()) as Room;
    const legacyHost = new Peer(`/v1/rooms/${legacy.id}`, 'sg-signal.v2', legacy.hostToken);
    await legacyHost.opened;
    const legacyGuest = new Peer(`/v1/rooms/${legacy.id}`, 'sg-signal.v2', legacy.guestToken);
    await legacyGuest.opened;
    assert.equal((await legacyGuest.next()).type, 'ready');
    await legacyHost.next();
    await exchange(legacyHost, legacyGuest);
    await done(legacyHost, legacyGuest);
  });
  it('does not revoke a controller-joined room while its done messages are still in flight', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key(),
      r = (await (await reserve(lobby, k)).json()) as Reservation;
    await ctl.next();
    const room = await allocate(lobby, r),
      { host, guest } = await pair(room, k);
    await exchange(host, guest);
    const closing = await request(
      path(lobby) + '/close',
      'POST',
      { keepRooms: [room.id] },
      lobby.hostToken,
    );
    assert.equal(closing.status, 503);
    assert.equal((await search('yacht')).length, 0);
    await done(host, guest);
    const retry = await request(
      path(lobby) + '/close',
      'POST',
      { keepRooms: [room.id] },
      lobby.hostToken,
    );
    assert.equal(retry.status, 200);
    assert.deepEqual(((await retry.json()) as { kept: string[] }).kept, [room.id]);
    const recovery = await pair(room, k);
    await exchange(recovery.host, recovery.guest);
    await done(recovery.host, recovery.guest);
  });
  it('preserves pending claimed rooms after presence then control disconnect', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key(),
      r = (await (await reserve(lobby, k)).json()) as Reservation;
    await ctl.next();
    const room = await allocate(lobby, r),
      { host, guest } = await pair(room, k);
    await exchange(host, guest);
    ctl.send({ type: 'presence', seats: [], humans: 2, keepRooms: [room.id] });
    ctl.ws.close(1000);
    await ctl.closed;
    await done(host, guest);
    const close = await request(
      path(lobby) + '/close',
      'POST',
      { keepRooms: [room.id] },
      lobby.hostToken,
    );
    assert.equal(close.status, 200);
    assert.deepEqual(((await close.json()) as { kept: string[] }).kept, [room.id]);
  });
  it('closes racing allocations/fulfills and never lets an old reservation take a reopened CPU seat', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key(),
      r = (await (await reserve(lobby, k)).json()) as Reservation;
    await ctl.next();
    const room = await allocate(lobby, r);
    const outcomes = await Promise.all([
      request(path(lobby) + '/close', 'POST', { keepRooms: [] }, lobby.hostToken),
      request(
        path(lobby) + `/reservations/${r.id}/fulfill`,
        'POST',
        { envelope: 'A'.repeat(100), exchangeKey: k.public },
        lobby.hostToken,
      ),
    ]);
    assert.equal(outcomes[0]!.status, 200);
    assert.ok([200, 410].includes(outcomes[1]!.status));
    await assert.rejects(
      new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken).opened,
      /410/,
    );
    assert.equal((await reserve(lobby, k)).status, 410);
  });
  it('expires reservations/presence using indexed metadata and wakes host control sockets from hibernation', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key();
    await mf.unsafeEvictDurableObject('public-test', 'PublicDirectory', {
      name: 'yacht',
      webSockets: 'hibernate',
    });
    const r = (await (await reserve(lobby, k)).json()) as Reservation;
    assert.equal((await ctl.next()).reservation.id, r.id);
    const room = await allocate(lobby, r);
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    await storage.exec(
      "UPDATE reservations SET expires=0,body=json_set(body,'$.expires',0) WHERE id=?",
      r.id,
    );
    assert.equal((await search('yacht'))[0].available, 1);
    await assert.rejects(
      new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken).opened,
      /410/,
    );
    await storage.exec(
      "UPDATE lobbies SET presence=0,body=json_set(body,'$.presence',0) WHERE id=?",
      lobby.id,
    );
    assert.equal((await search('yacht')).length, 0);
    assert.equal(await ctl.closed, 1000);
  });
  it('does not keep anonymous v2 control lobbies beyond their presence deadline', async () => {
    const lobby = await created('yacht', [1]),
      ctl = new Peer(path(lobby), 'sg-lobby.v2', lobby.hostToken);
    await ctl.opened;
    assert.equal((await ctl.next()).type, 'ready');
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    const presenceExpired = Date.now() - 1;
    await storage.exec(
      "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?) WHERE id=?",
      presenceExpired,
      presenceExpired,
      lobby.id,
    );
    assert.equal((await search('yacht')).length, 0);
    assert.equal(await ctl.closed, 1000);
    assert.equal((await reserve(lobby, await key())).status, 410);
  });
  it('caps explicit candidate searches and rejects game payloads on the host control socket', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby);
    for (let i = 0; i < 12; i++) await search('yacht');
    assert.equal(
      (
        await request('/v1/lobbies/search', 'POST', {
          v: 1,
          game: 'yacht',
          protocol: 7,
          chat: null,
        })
      ).status,
      429,
    );
    ctl.send({ type: 'game', data: 'not-a-relay' });
    assert.equal(await ctl.closed, 1000);
    assert.equal((await reserve(lobby, await key())).status, 410);
  });
  it('allows only authenticated close receipts after listing expiry, bounded to two hours', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key(),
      r = (await (await reserve(lobby, k)).json()) as Reservation;
    await ctl.next();
    const room = await allocate(lobby, r),
      linked = await pair(room, k);
    await exchange(linked.host, linked.guest);
    await done(linked.host, linked.guest);
    const close = await request(
      path(lobby) + '/close',
      'POST',
      { keepRooms: [room.id] },
      lobby.hostToken,
    );
    assert.equal(close.status, 200);
    const createdAt = Date.now() - 601_000;
    const expired = await signValue(
      {
        v: 1,
        kind: 'lobby',
        game: 'yacht',
        id: lobby.id,
        lobby: lobby.id,
        created: createdAt,
        expires: createdAt + 600_000,
      },
      secret,
    );
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    await storage.exec(
      "UPDATE lobbies SET expires=?,body=json_set(body,'$.created',?,'$.expires',?) WHERE id=?",
      createdAt + 7_200_000,
      createdAt,
      createdAt + 600_000,
      lobby.id,
    );
    await assert.rejects(new Peer(path(lobby), 'sg-lobby.v1', expired).opened, /401/);
    const receipt = await request(
      path(lobby) + '/close',
      'POST',
      { keepRooms: [room.id] },
      expired,
    );
    assert.equal(receipt.status, 200);
    assert.deepEqual(((await receipt.json()) as { kept: string[] }).kept, [room.id]);
    const tooOld = await signValue(
      {
        v: 1,
        kind: 'lobby',
        game: 'yacht',
        id: lobby.id,
        lobby: lobby.id,
        created: Date.now() - 7_200_001,
        expires: Date.now() - 6_600_001,
      },
      secret,
    );
    assert.equal(
      (await request(path(lobby) + '/close', 'POST', { keepRooms: [room.id] }, tooOld)).status,
      401,
    );
  });
  it('backs off failed revocation and removes envelopes and references at the absolute deadline', async () => {
    const lobby = await created('yacht', [1]),
      ctl = await control(lobby),
      k = await key(),
      r = (await (await reserve(lobby, k)).json()) as Reservation;
    await ctl.next();
    const room = await allocate(lobby, r);
    await fulfill(lobby, r, k);
    assert.equal((await request('/__test-fault/' + room.id)).status, 204);
    const storage = await mf.unsafeGetDurableObjectStorage('public-test', 'PublicDirectory', {
      name: 'yacht',
    });
    await storage.exec(
      "UPDATE reservations SET expires=0,body=json_set(body,'$.expires',0) WHERE id=?",
      r.id,
    );
    await search('yacht');
    const directory = await mf.getDurableObjectNamespace('DIRECTORY'),
      stub = directory.get(directory.idFromName('yacht'));
    const state = (await (await stub.fetch('https://internal/__test-state')).json()) as {
      alarm: number;
      retryAt: number;
    };
    assert.ok(state.alarm >= Date.now() + 8000);
    assert.ok(state.retryAt >= Date.now() + 8000);
    const rooms = await mf.getDurableObjectNamespace('ROOMS'),
      roomStub = rooms.get(rooms.idFromName(room.id));
    const before = await (await roomStub.fetch('https://internal/__test-fault-count')).json();
    await search('yacht');
    await search('yacht');
    assert.deepEqual(
      await (await roomStub.fetch('https://internal/__test-fault-count')).json(),
      before,
    );
    const rows = await storage.exec<{ body: string }>(
      'SELECT body FROM reservations WHERE id=?',
      r.id,
    );
    assert.equal(JSON.parse(rows[0]!.body).envelope, undefined);
    await storage.exec(
      "UPDATE lobbies SET expires=0,presence=0,body=json_set(body,'$.created',0,'$.expires',0,'$.presence',0) WHERE id=?",
      lobby.id,
    );
    await stub.fetch('https://internal/__test-reset-retry');
    await search('yacht');
    assert.deepEqual(await storage.exec('SELECT id FROM reservations'), []);
    assert.deepEqual(await storage.exec('SELECT id FROM lobbies'), []);
  });
});
it('strict global public quotas bound cost independently of per-IP limits', () => {
  let state;
  for (let i = 0; i < 300; i++) state = applyQuota(state, 'search', String(i), 0)!;
  assert.equal(applyQuota(state, 'search', 'new-ip', 0), null);
  assert.equal(applyQuota(state, 'search', 'new-ip', 60_000)!.total, 1);
});
it('matches the app wire protocol and all game seat capacities, including two-seat Durak', async () => {
  const modulePath = new URL('../../../apps/simple-games/src/app/nearbyGameIds.ts', import.meta.url)
    .href;
  const app = (await import(modulePath)) as { NEARBY_CAPACITY: Record<string, number> };
  assert.deepEqual(GAME_CAPACITY, app.NEARBY_CAPACITY);
  const session = await readFile(
    new URL('../../../apps/simple-games/src/nearby/session.ts', import.meta.url),
    'utf8',
  );
  assert.equal(
    Number(session.match(/export const PROTOCOL_VERSION = (\d+)/)?.[1]),
    PUBLIC_GAME_PROTOCOL,
  );
});
