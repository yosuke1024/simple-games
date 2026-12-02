import { before, beforeEach, afterEach, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, Response as MFResponse, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from 'ws';
import { verifyValue } from '../src/auth.ts';
import { JOIN_NOTIFICATION_COPY, pushLocale } from '../src/pushCopy.ts';
import { pushPlatforms } from '../src/pushDelivery.ts';
import type { Env } from '../src/env.ts';

const secret = 'push-test-only-signing-key-at-least-32-characters';
const serviceSecret = 'push-test-only-membership-key-at-least-32-characters';
const apple = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const applePem = apple.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const googlePem = google.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
let mf: Miniflare,
  base: string,
  script: string,
  sequence = 0;
let deliveries: Array<{ url: string; body: any; headers: Headers }>;
let providerStatus: 'ok' | 'invalid' | 'retry';
let outboundOrigins: string[];
const members = new Map<string, string>(),
  sockets = new Set<WebSocket>();
before(async () => {
  script = (
    await build({
      entryPoints: ['test/pushFaultWorker.ts'],
      bundle: true,
      write: false,
      format: 'esm',
      target: 'es2022',
      external: ['cloudflare:workers'],
    })
  ).outputFiles![0]!.text;
});
beforeEach(async () => {
  members.clear();
  deliveries = [];
  providerStatus = 'ok';
  outboundOrigins = [];
  sequence = 0;
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'push-test',
          script,
          modules: true,
          compatibilityDate: '2026-11-01',
          bindings: {
            SIGNING_SECRET: secret,
            SERVICE_ENABLED: '1',
            ONLINE_ENABLED: '1',
            ONLINE_ENVIRONMENT: 'test',
            ONLINE_CLUB_ORIGINS: 'https://club.test',
            CLUB_VERIFICATION_SECRET: serviceSecret,
            PUSH_ENABLED: '1',
            APNS_KEY_ID: 'ABCDEFGHIJ',
            APNS_TEAM_ID: '0123456789',
            APNS_PRIVATE_KEY: applePem,
            APNS_TOPIC: 'com.pixapps.simplegames',
            FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({
              project_id: 'push-test',
              client_email: 'sender@push-test.iam.gserviceaccount.com',
              private_key: googlePem,
            }),
          },
          durableObjects: {
            ROOMS: { className: 'SignalingRoom', useSQLite: true },
            ADMISSION: { className: 'Admission', useSQLite: true },
            DIRECTORY: { className: 'PublicDirectory', useSQLite: true },
            ONLINE: { className: 'OnlineLedger', useSQLite: true },
            PUSH: { className: 'PushRegistry', useSQLite: true },
          },
          ratelimits: {
            EDGE_RATE: { namespace_id: 'push-tests', simple: { limit: 1000, period: 60 } },
          },
          outboundService: async (request) => {
            const url = new URL(request.url);
            outboundOrigins.push(url.origin);
            if (url.origin === 'https://club.test') {
              const common = { v: 1, club: { id: 'c_public' }, allowedGameIds: null };
              if (url.pathname.endsWith('/status')) {
                assert.equal(request.headers.get('authorization'), `Bearer ${serviceSecret}`);
                const body = (await request.json()) as { memberIds: string[] };
                return MFResponse.json({
                  ...common,
                  members: [...members.values()]
                    .filter((id) => body.memberIds.includes(id))
                    .map((id) => ({ id, nickname: id })),
                });
              }
              const id = members.get(request.headers.get('authorization')?.slice(7) ?? '');
              return id
                ? MFResponse.json({ ...common, member: { id, nickname: id } })
                : new MFResponse(null, { status: 403 });
            }
            if (url.href === 'https://oauth2.googleapis.com/token') {
              const assertion = new URLSearchParams(await request.text()).get('assertion')!;
              const [head, body, signature] = assertion.split('.');
              assert.equal(
                JSON.parse(Buffer.from(body!, 'base64url').toString()).scope,
                'https://www.googleapis.com/auth/firebase.messaging',
              );
              assert.ok(
                verify(
                  'SHA256',
                  Buffer.from(`${head}.${body}`),
                  google.publicKey,
                  Buffer.from(signature!, 'base64url'),
                ),
              );
              return MFResponse.json({ access_token: 'test-oauth-token', expires_in: 3600 });
            }
            if (url.hostname.endsWith('push.apple.com') || url.hostname === 'fcm.googleapis.com') {
              if (url.hostname.endsWith('push.apple.com')) {
                const [head, body, signature] = request.headers
                  .get('authorization')!
                  .slice(7)
                  .split('.');
                assert.equal(JSON.parse(Buffer.from(head!, 'base64url').toString()).alg, 'ES256');
                assert.ok(
                  verify(
                    'SHA256',
                    Buffer.from(`${head}.${body}`),
                    { key: apple.publicKey, dsaEncoding: 'ieee-p1363' },
                    Buffer.from(signature!, 'base64url'),
                  ),
                );
              } else assert.equal(request.headers.get('authorization'), 'Bearer test-oauth-token');
              deliveries.push({
                url: request.url,
                body: await request.json(),
                headers: new Headers(request.headers as unknown as HeadersInit),
              });
              if (providerStatus === 'retry') return new MFResponse(null, { status: 503 });
              if (providerStatus === 'invalid')
                return url.hostname.endsWith('push.apple.com')
                  ? MFResponse.json({ reason: 'Unregistered' }, { status: 410 })
                  : MFResponse.json(
                      {
                        error: {
                          details: [
                            {
                              '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError',
                              errorCode: 'UNREGISTERED',
                            },
                          ],
                        },
                      },
                      { status: 404 },
                    );
              return MFResponse.json({ name: 'delivered-to-provider' });
            }
            return new MFResponse(null, { status: 503 });
          },
        },
      ],
      unsafeInspectDurableObjects: true,
    }),
  );
  base = (await mf.ready).origin;
});
afterEach(async () => {
  for (const ws of sockets) ws.terminate();
  sockets.clear();
  await mf?.dispose();
});
async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  token?: string,
  lobbyToken?: string,
) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: 'https://localhost',
      'CF-Connecting-IP': `203.0.113.${(++sequence % 250) + 1}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(lobbyToken ? { 'X-Lobby-Token': lobbyToken } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function parsed(response: Response, expected = 200): Promise<any> {
  const body = await response.json();
  assert.equal(response.status, expected, JSON.stringify(body));
  return body;
}
async function user() {
  const account = await parsed(
    await request('/v2/online/account', 'POST', {
      installationKey: randomBytes(32).toString('hex'),
      timeZone: 'Asia/Tokyo',
    }),
  );
  const memberToken = randomBytes(24).toString('base64url');
  members.set(memberToken, 'm_' + randomBytes(8).toString('hex'));
  const session = await parsed(
    await request(
      '/v2/online/session',
      'POST',
      { clubEndpoint: 'https://club.test', memberToken, consentVersion: 1 },
      account.accountToken,
    ),
  );
  const actor = (await verifyValue(session.accessToken, secret)) as {
    accountId: string;
    clubId: string;
  };
  return { ...session, actor };
}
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
async function device(host: any, platform: 'ios' | 'android' = 'ios') {
  return parsed(
    await request(
      '/v2/online/push/device',
      'POST',
      platform === 'ios'
        ? { platform, token: 'a'.repeat(64), environment: 'production', locale: 'ja' }
        : { platform, token: 'fcm_test_device_token_123456789', locale: 'en' },
      host.accessToken,
    ),
    201,
  );
}
async function create(
  host: any,
  deviceId?: string,
  capacity = 2,
  hostReturnWaitMs: number | null = 120000,
) {
  const game = capacity === 4 ? 'ludo' : 'reversi';
  const response = await request(
    '/v2/lobbies',
    'POST',
    {
      v: 1,
      game,
      protocol: 7,
      capacity,
      seats: Array.from({ length: capacity - 1 }, (_, i) => i + 1),
      humans: 1,
      chat: false,
      hostKey: (await key()).public,
      ...(deviceId ? { notificationDeviceId: deviceId } : {}),
      ...(hostReturnWaitMs === null ? {} : { hostReturnWaitMs }),
    },
    host.accessToken,
  );
  const lobby = await parsed(response, 201);
  return { ...lobby, game, path: `/v2/lobbies/${game}/${lobby.id}` };
}
class Peer {
  ws: WebSocket;
  opened: Promise<void>;
  closed: Promise<number>;
  queue: any[] = [];
  waiting: Array<(value: any) => void> = [];
  constructor(path: string, token: string, protocol = 'sg-lobby.v2') {
    this.ws = new WebSocket(base.replace('http:', 'ws:') + path, [protocol, `sg-token.${token}`], {
      origin: 'https://localhost',
    });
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
async function control(lobby: any) {
  const peer = new Peer(lobby.path, lobby.hostToken);
  await peer.opened;
  assert.equal((await peer.next()).type, 'ready');
  return peer;
}
async function reserve(
  lobby: any,
  guest: any,
  k?: Awaited<ReturnType<typeof key>>,
  hostReturnWaitMs: number | null = 120000,
) {
  k ??= await key();
  return parsed(
    await request(
      lobby.path + '/reservations',
      'POST',
      {
        guestKey: k.public,
        exchangeKey: k.public,
        ...(hostReturnWaitMs === null ? {} : { hostReturnWaitMs }),
      },
      guest.accessToken,
    ),
    201,
  );
}
async function registry(host: any, action: string, body: unknown = {}) {
  const ns = await mf.getDurableObjectNamespace('PUSH', 'push-test');
  return ns
    .get(ns.idFromName(`account:${host.actor.accountId}`))
    .fetch(`https://internal/${action}`, { method: 'POST', body: JSON.stringify(body) });
}
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 3000;
  while (!predicate()) {
    if (Date.now() > deadline) assert.fail('delivery deadline: ' + JSON.stringify(outboundOrigins));
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

it('keeps push disabled without complete provider configuration and authenticates device ownership', async () => {
  assert.deepEqual(pushPlatforms({ PUSH_ENABLED: '1', PUSH: {} } as Env), {
    ios: false,
    android: false,
  });
  assert.equal((await request('/v2/online/push/config')).status, 401);
  const host = await user(),
    other = await user();
  assert.deepEqual(
    await parsed(await request('/v2/online/push/config', 'GET', undefined, host.accessToken)),
    { enabled: true, ios: true, android: true },
  );
  const registration = await device(host);
  assert.equal((await device(host)).deviceId, registration.deviceId);
  assert.deepEqual(
    await parsed(
      await request('/__disabled/v2/online/push/config', 'GET', undefined, host.accessToken),
    ),
    { enabled: false, ios: false, android: false },
  );
  assert.equal(
    (
      await request(
        '/__disabled/v2/online/push/device',
        'POST',
        { platform: 'ios', token: 'a'.repeat(64), environment: 'production' },
        host.accessToken,
      )
    ).status,
    503,
  );
  assert.equal(
    (await registry(other, 'available', { deviceId: registration.deviceId })).status,
    410,
  );
  assert.equal(
    (
      await request(
        '/v2/online/push/device',
        'POST',
        { platform: 'ios', token: 'https://evil.example/', environment: 'production' },
        host.accessToken,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        '/v2/online/push/device',
        'DELETE',
        { deviceId: registration.deviceId },
        other.accessToken,
      )
    ).status,
    204,
  );
  assert.equal(
    (await registry(host, 'available', { deviceId: registration.deviceId })).status,
    200,
  );
  assert.equal(
    (
      await request(
        '/v2/online/push/device',
        'DELETE',
        { deviceId: registration.deviceId },
        host.accessToken,
      )
    ).status,
    204,
  );
  assert.equal(
    (await registry(host, 'available', { deviceId: registration.deviceId })).status,
    410,
  );
});
it('parks an online lobby without notification permission and resumes the same pending guest', async () => {
  const host = await user(),
    guest = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  const parked = await parsed(
    await request(
      lobby.path + '/park',
      'POST',
      { seats: [1], humans: 1, keepRooms: [] },
      host.accessToken,
      lobby.hostToken,
    ),
  );
  ctl.ws.close(1000);
  await ctl.closed;
  assert.ok(parked.expires <= lobby.expires && parked.expires <= Date.now() + 300000);
  assert.deepEqual(
    await parsed(
      await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
    ),
    parked,
  );
  const r = await reserve(lobby, guest);
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, r.id);
  assert.equal(deliveries.length, 0);
  assert.equal(
    (
      await request(
        lobby.path + '/close',
        'POST',
        { keepRooms: [] },
        host.accessToken,
        lobby.hostToken,
      )
    ).status,
    200,
  );
  resumed.ws.close(1000);
  await resumed.closed;
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
});
it('retains an online lobby after v2 socket loss without a push device, but still closes legacy control', async () => {
  const host = await user(),
    guest = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  ctl.ws.close(1000);
  await ctl.closed;
  const r = await reserve(lobby, guest);
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, r.id);
  assert.equal(deliveries.length, 0);

  const legacy = await create(host),
    legacyControl = new Peer(legacy.path, legacy.hostToken, 'sg-lobby.v1');
  await legacyControl.opened;
  legacyControl.ws.close(1000);
  await legacyControl.closed;
  assert.equal(
    (await request(legacy.path + '/park', 'POST', {}, host.accessToken, legacy.hostToken)).status,
    410,
  );
});
it('retains a lobby when its previously opted-in notification device is no longer registered', async () => {
  const host = await user(),
    guest = await user(),
    registration = await device(host),
    lobby = await create(host, registration.deviceId),
    ctl = await control(lobby);
  await request(
    '/v2/online/push/device',
    'DELETE',
    { deviceId: registration.deviceId },
    host.accessToken,
  );
  await parsed(await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken));
  ctl.ws.close(1000);
  await ctl.closed;
  const r = await reserve(lobby, guest);
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, r.id);
  assert.equal(deliveries.length, 0);
});
it('bounds online reservations to 150 seconds and frees cancelled or expired parked seats', async () => {
  const host = await user(),
    guest = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  ctl.ws.close(1000);
  await ctl.closed;
  const k = await key(),
    r = await reserve(lobby, guest, k);
  assert.ok(r.expires > Date.now() + 120000 && r.expires <= Date.now() + 150000);
  assert.deepEqual(await reserve(lobby, guest, k), r);
  assert.equal(
    (
      await request(
        lobby.path + '/reservations',
        'POST',
        { guestKey: k.public, exchangeKey: k.public },
        guest.accessToken,
      )
    ).status,
    409,
  );
  const room = await parsed(
    await request(
      lobby.path + `/reservations/${r.id}/room`,
      'POST',
      {},
      host.accessToken,
      lobby.hostToken,
    ),
    201,
  );
  assert.equal(room.inviteExpires, r.expires);
  assert.equal(
    (
      await request(
        lobby.path + `/reservations/${r.id}`,
        'DELETE',
        undefined,
        guest.accessToken,
        r.reservationToken,
      )
    ).status,
    204,
  );
  const revoked = new Peer(`/v1/rooms/${room.id}`, room.hostToken, 'sg-signal.v2');
  await assert.rejects(revoked.opened, /410/);
  const expired = await reserve(lobby, guest);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  await storage.exec(
    "UPDATE reservations SET expires=0,body=json_set(body,'$.expires',0) WHERE id=?",
    expired.id,
  );
  assert.equal(
    (
      await request(
        lobby.path + `/reservations/${expired.id}`,
        'GET',
        undefined,
        guest.accessToken,
        expired.reservationToken,
      )
    ).status,
    410,
  );
  assert.equal(
    (await storage.exec('SELECT id FROM reservations WHERE id=?', expired.id)).length,
    0,
  );
  const replacement = await reserve(lobby, guest);
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, replacement.id);
  assert.equal(replacement.seat, r.seat);
  assert.equal(deliveries.length, 0);
});
it('keeps 90-second reservations and 60-second notices when either online client is older', async () => {
  const cases = [
    [null, null],
    [null, 120000],
    [120000, null],
  ] as const;
  for (const [hostWait, guestWait] of cases) {
    const host = await user(),
      guest = await user(),
      registration = await device(host),
      lobby = await create(host, registration.deviceId, 2, hostWait),
      ctl = await control(lobby);
    ctl.ws.close(1000);
    await ctl.closed;
    const sentBefore = deliveries.length,
      r = await reserve(lobby, guest, undefined, guestWait);
    assert.ok(r.expires > Date.now() + 60000 && r.expires <= Date.now() + 90000);
    await until(() => deliveries.length === sentBefore + 1);
    assert.ok(deliveries[sentBefore]!.body.expires <= Date.now() + 60000);
    const resumed = await control(lobby);
    assert.equal((await resumed.next()).reservation.expires, r.expires);
  }
});
it('caps a late guest reservation and notification to the remaining parked deadline', async () => {
  const host = await user(),
    guest = await user(),
    registration = await device(host),
    lobby = await create(host, registration.deviceId),
    ctl = await control(lobby);
  ctl.ws.close(1000);
  await ctl.closed;
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const expires = Date.now() + 20000;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?,'$.parkedUntil',?) WHERE id=?",
    expires,
    expires,
    expires,
    lobby.id,
  );
  const r = await reserve(lobby, guest);
  assert.equal(r.expires, expires);
  await until(() => deliveries.length === 1);
  assert.equal(deliveries[0]!.body.expires, expires);
  await storage.exec(
    "UPDATE lobbies SET presence=0,body=json_set(body,'$.presence',0,'$.parkedUntil',0) WHERE id=?",
    lobby.id,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  assert.equal(
    (await storage.exec('SELECT id FROM reservations WHERE lobby=?', lobby.id)).length,
    0,
  );
});
it('parks a silent online v2 host from its last presence without renewing the parked deadline', async () => {
  const host = await user(),
    guest = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  // The OS stopped the app without delivering a background request or WebSocket close.
  const presenceExpired = Date.now() - 1000;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?) WHERE id=?",
    presenceExpired,
    presenceExpired,
    lobby.id,
  );
  const r = await reserve(lobby, guest);
  const parked = await parsed(
    await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
  );
  assert.equal(parked.expires, presenceExpired - 90000 + 300000);
  ctl.ws.close(1000);
  await ctl.closed;
  assert.deepEqual(
    await parsed(
      await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
    ),
    parked,
  );
  assert.equal(
    (
      await request(
        lobby.path + `/reservations/${r.id}`,
        'GET',
        undefined,
        guest.accessToken,
        r.reservationToken,
      )
    ).status,
    200,
  );
  const expired = Date.now() - 1;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?,'$.parkedUntil',?) WHERE id=?",
    expired,
    expired,
    expired,
    lobby.id,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  assert.equal(
    (await storage.exec('SELECT id FROM reservations WHERE lobby=?', lobby.id)).length,
    0,
  );
  assert.equal(deliveries.length, 0);
});
it('preserves an online v2 lobby after its socket is gone and the close callback was lost', async () => {
  const host = await user(),
    guest = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const ns = await mf.getDurableObjectNamespace('DIRECTORY', 'push-test');
  await ns
    .get(ns.idFromName(`club:test:${host.actor.clubId}`))
    .fetch('https://internal/__suppress-control-close');
  ctl.ws.close(1000);
  await ctl.closed;
  const presenceExpired = Date.now() - 1000;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?) WHERE id=?",
    presenceExpired,
    presenceExpired,
    lobby.id,
  );
  const r = await reserve(lobby, guest);
  const parked = await parsed(
    await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
  );
  assert.equal(parked.expires, presenceExpired - 90000 + 300000);
  assert.deepEqual(
    await parsed(
      await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
    ),
    parked,
  );
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, r.id);
  await parsed(
    await request(
      lobby.path + '/close',
      'POST',
      { keepRooms: [] },
      host.accessToken,
      lobby.hostToken,
    ),
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  assert.equal(
    (await storage.exec('SELECT id FROM reservations WHERE lobby=?', lobby.id)).length,
    0,
  );
  assert.equal(deliveries.length, 0);
});
it('does not extend the fixed hold when a closed socket misses its close callback', async () => {
  const host = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const ns = await mf.getDurableObjectNamespace('DIRECTORY', 'push-test');
  await ns
    .get(ns.idFromName(`club:test:${host.actor.clubId}`))
    .fetch('https://internal/__suppress-control-close');
  ctl.ws.close(1000);
  await ctl.closed;
  // The latest real presence was already more than five minutes ago.
  const presenceExpired = Date.now() - 210001;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?) WHERE id=?",
    presenceExpired,
    presenceExpired,
    lobby.id,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  assert.equal(deliveries.length, 0);
});
it('does not reuse a previous v2 control capability after a legacy control took over', async () => {
  const host = await user(),
    lobby = await create(host),
    ctl = await control(lobby);
  ctl.ws.close(1000);
  await ctl.closed;
  const legacy = new Peer(lobby.path, lobby.hostToken, 'sg-lobby.v1');
  await legacy.opened;
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const ns = await mf.getDurableObjectNamespace('DIRECTORY', 'push-test');
  await ns
    .get(ns.idFromName(`club:test:${host.actor.clubId}`))
    .fetch('https://internal/__suppress-control-close');
  legacy.ws.close(1000);
  await legacy.closed;
  const presenceExpired = Date.now() - 1000;
  await storage.exec(
    "UPDATE lobbies SET presence=?,body=json_set(body,'$.presence',?) WHERE id=?",
    presenceExpired,
    presenceExpired,
    lobby.id,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  assert.equal(deliveries.length, 0);
});
it('parks an armed socket even when close wins the HTTP race, sends only to its device, and resumes pending reservations', async () => {
  const host = await user(),
    guest = await user(),
    registration = await device(host);
  await device(host, 'android');
  const lobby = await create(host, registration.deviceId),
    ctl = await control(lobby);
  ctl.ws.close(1000);
  await ctl.closed;
  const parked = await parsed(
    await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
  );
  assert.ok(parked.expires <= lobby.expires && parked.expires <= Date.now() + 300000);
  assert.deepEqual(
    await parsed(
      await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
    ),
    parked,
  );
  const r = await reserve(lobby, guest);
  await until(() => deliveries.length === 1);
  const sent = deliveries[0]!;
  assert.match(sent.url, /^https:\/\/api\.push\.apple\.com\/3\/device\//);
  assert.equal(sent.headers.get('apns-collapse-id'), `sg-match-${lobby.id}`);
  assert.equal(sent.body.aps.alert.body, JOIN_NOTIFICATION_COPY.ja);
  assert.deepEqual(Object.keys(sent.body).sort(), ['aps', 'expires', 'game', 'kind', 'lobbyId']);
  assert.equal(sent.body.kind, 'sg-match');
  assert.equal(sent.body.lobbyId, lobby.id);
  assert.ok(sent.body.expires > Date.now() + 90000);
  assert.ok(sent.body.expires <= r.expires && sent.body.expires <= Date.now() + 120000);
  for (let i = 0; i < 2; i++)
    await request(
      lobby.path + `/reservations/${r.id}`,
      'GET',
      undefined,
      guest.accessToken,
      r.reservationToken,
    );
  assert.equal(deliveries.length, 1, JSON.stringify(outboundOrigins));
  const resumed = await control(lobby);
  assert.equal((await resumed.next()).reservation.id, r.id);
  assert.equal(
    (
      await request(
        lobby.path + '/close',
        'POST',
        { keepRooms: [] },
        host.accessToken,
        lobby.hostToken,
      )
    ).status,
    200,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  const denied = new Peer(lobby.path, lobby.hostToken);
  await assert.rejects(denied.opened, /410/);
});
it('cleans invalid tokens, bounds provider retries, and emits data-only FCM messages', async () => {
  const host = await user(),
    registration = await device(host, 'android');
  const notice = {
    deviceId: registration.deviceId,
    lobbyId: '1'.repeat(32),
    reservationId: '2'.repeat(32),
    game: 'ludo',
    expires: Date.now() + 60000,
  };
  providerStatus = 'retry';
  const firstNotice = await registry(host, 'notify', notice);
  assert.equal(firstNotice.status, 200, await firstNotice.text());
  await registry(host, 'notify', notice);
  assert.equal(deliveries.length, 1, JSON.stringify(outboundOrigins));
  await registry(host, '__age');
  providerStatus = 'invalid';
  await registry(host, 'notify', notice);
  assert.equal(deliveries.length, 2);
  assert.equal(
    (await registry(host, 'available', { deviceId: registration.deviceId })).status,
    410,
  );
  const payload = deliveries[0]!.body.message;
  assert.equal(payload.notification, undefined);
  assert.equal(payload.android.priority, 'HIGH');
  assert.deepEqual(Object.keys(payload.data).sort(), ['expires', 'game', 'kind', 'lobbyId']);
  assert.ok(Number(payload.android.ttl.slice(0, -1)) <= 60);
  await registry(host, 'erase');
  assert.equal(await (await registry(host, '__state')).json(), null);
});
it('keeps controller-joined rooms while parking a four-seat lobby and expires unclaimed reservations', async () => {
  const host = await user(),
    guest = await user(),
    nextGuest = await user(),
    registration = await device(host);
  const lobby = await create(host, registration.deviceId, 4),
    ctl = await control(lobby),
    k = await key();
  const r = await reserve(lobby, guest, k);
  await ctl.next();
  const room = await parsed(
    await request(
      lobby.path + `/reservations/${r.id}/room`,
      'POST',
      {},
      host.accessToken,
      lobby.hostToken,
    ),
    201,
  );
  const a = new Peer(`/v1/rooms/${room.id}`, room.hostToken, 'sg-signal.v2');
  await a.opened;
  const b = new Peer(`/v1/rooms/${room.id}`, room.guestToken, 'sg-signal.v2');
  await b.opened;
  const challenge = await b.next();
  const proof = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    k.pair.privateKey,
    new TextEncoder().encode(`sg-public-v1|${room.id}|guest|${challenge.challenge}`),
  );
  b.send({ type: 'auth', proof: Buffer.from(proof).toString('base64url') });
  assert.equal((await a.next()).type, 'ready');
  assert.equal((await b.next()).type, 'ready');
  a.send({ type: 'signal', payload: 'A'.repeat(100) });
  await b.next();
  b.send({ type: 'signal', payload: 'B'.repeat(100) });
  await a.next();
  a.send({ type: 'done' });
  b.send({ type: 'done' });
  await Promise.all([a.closed, b.closed]);
  const snapshot = { seats: [2, 3], humans: 2, keepRooms: [room.id] };
  await parsed(
    await request(lobby.path + '/park', 'POST', snapshot, host.accessToken, lobby.hostToken),
  );
  const held = await reserve(lobby, nextGuest);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const rows = await storage.exec('SELECT body FROM reservations WHERE id=?', r.id);
  assert.equal(JSON.parse(rows[0]!.body as string).confirmed, true);
  await storage.exec(
    "UPDATE reservations SET expires=0,body=json_set(body,'$.expires',0) WHERE id=?",
    held.id,
  );
  assert.equal(
    (
      await request(
        lobby.path + `/reservations/${held.id}`,
        'GET',
        undefined,
        nextGuest.accessToken,
        held.reservationToken,
      )
    ).status,
    410,
  );
  const resumed = await control(lobby);
  const close = await parsed(
    await request(
      lobby.path + '/close',
      'POST',
      { keepRooms: [room.id] },
      host.accessToken,
      lobby.hostToken,
    ),
  );
  assert.deepEqual(close.kept, [room.id]);
  await resumed.closed;
});
it('honors the original lobby deadline, rejects another account device, and expires registered tokens', async () => {
  const host = await user(),
    guest = await user(),
    registration = await device(host);
  const body = {
    v: 1,
    game: 'reversi',
    protocol: 7,
    capacity: 2,
    seats: [1],
    humans: 1,
    chat: false,
    hostKey: (await key()).public,
    notificationDeviceId: registration.deviceId,
  };
  assert.equal((await request('/v2/lobbies', 'POST', body, guest.accessToken)).status, 403);
  const lobby = await create(host, registration.deviceId),
    ctl = await control(lobby);
  const storage = await mf.unsafeGetDurableObjectStorage('push-test', 'PublicDirectory', {
    name: `club:test:${host.actor.clubId}`,
  });
  const shortened = Date.now() + 50000;
  await storage.exec(
    "UPDATE lobbies SET expires=?,body=json_set(body,'$.expires',?) WHERE id=?",
    shortened,
    shortened,
    lobby.id,
  );
  const parked = await parsed(
    await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken),
  );
  assert.equal(parked.expires, shortened);
  await ctl.closed;
  await storage.exec(
    "UPDATE lobbies SET presence=0,body=json_set(body,'$.presence',0) WHERE id=?",
    lobby.id,
  );
  assert.equal(
    (await request(lobby.path + '/park', 'POST', {}, host.accessToken, lobby.hostToken)).status,
    410,
  );
  await registry(host, '__expire');
  assert.equal(
    (await registry(host, 'available', { deviceId: registration.deviceId })).status,
    410,
  );
});
it('copies the fourteen native notification messages exactly and falls back to English', async () => {
  assert.equal(Object.keys(JOIN_NOTIFICATION_COPY).length, 14);
  for (const [locale, text] of Object.entries(JOIN_NOTIFICATION_COPY)) {
    const source = await readFile(`../../apps/simple-games/src/nearby/i18n/${locale}.ts`, 'utf8');
    assert.ok(source.includes(`matchNotifyBody: '${text}'`), locale);
  }
  assert.equal(pushLocale('unknown'), 'en');
  assert.equal(pushLocale('ja-JP'), 'ja');
});
