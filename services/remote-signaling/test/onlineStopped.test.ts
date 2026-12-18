import { afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, Response as MiniflareResponse, convertV4MiniflareOptions } from 'miniflare';
import type {
  AccountResponse,
  OnlineSessionResponse,
  OnlineRoundStatus,
} from '../src/onlineTypes.ts';
import { verifyValue } from '../src/auth.ts';
import type { OnlineActor } from '../src/onlineIdentity.ts';

const secret = 'stopped-tests-signing-secret-at-least-32-characters';
const serviceSecret = 'stopped-tests-membership-secret-at-least-32-characters';
let mf: Miniflare, base: string, script: string, sequence: number;
let mark: unknown;
const sockets = new Set<WebSocket>();
const registered = new Map<string, { memberId: string; club: string; nickname: string }>();
type User = OnlineSessionResponse & { actor: OnlineActor; memberToken: string; club: string };
before(async () => {
  script = (
    await build({
      entryPoints: ['src/index.ts'],
      bundle: true,
      write: false,
      format: 'esm',
      target: 'es2022',
      external: ['cloudflare:workers'],
    })
  ).outputFiles![0]!.text;
});
beforeEach(async () => {
  registered.clear();
  sequence = 0;
  mark = undefined;
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'stopped-test',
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
          },
          durableObjects: {
            ROOMS: { className: 'SignalingRoom', useSQLite: true },
            ADMISSION: { className: 'Admission', useSQLite: true },
            DIRECTORY: { className: 'PublicDirectory', useSQLite: true },
            ONLINE: { className: 'OnlineLedger', useSQLite: true },
          },
          ratelimits: {
            EDGE_RATE: { namespace_id: 'stopped-tests', simple: { limit: 1000, period: 60 } },
          },
          outboundService: async (request) => {
            const url = new URL(request.url),
              club = /\/clubs\/(c_[^/]+)/.exec(url.pathname)?.[1] ?? 'c_public';
            if (url.origin !== 'https://club.test')
              return new MiniflareResponse(null, { status: 503 });
            const token = request.headers.get('authorization')?.replace('Bearer ', '');
            const common = {
              v: 1,
              club: { id: club, ...(mark === undefined ? {} : { stopped: mark }) },
              allowedGameIds: null,
            };
            if (url.pathname.endsWith('/online-membership/status')) {
              if (token !== serviceSecret) return new MiniflareResponse(null, { status: 401 });
              const body = (await request.json()) as { memberIds: string[] };
              const members = [...registered.values()]
                .filter((m) => m.club === club && body.memberIds.includes(m.memberId))
                .map((m) => ({ id: m.memberId, nickname: m.nickname }));
              return MiniflareResponse.json({ ...common, members });
            }
            const member = registered.get(token ?? '');
            if (!member || member.club !== club)
              return new MiniflareResponse(null, { status: 401 });
            return MiniflareResponse.json({
              ...common,
              member: { id: member.memberId, nickname: member.nickname },
            });
          },
        },
      ],
      unsafeInspectDurableObjects: true,
    }),
  );
  base = (await mf.ready).origin;
});
afterEach(async () => {
  for (const socket of sockets) socket.terminate();
  sockets.clear();
  await mf?.dispose();
});
async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  token?: string,
  options: { lobbyToken?: string; ip?: string } = {},
) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: 'https://localhost',
      'CF-Connecting-IP': options.ip ?? `203.0.113.${(++sequence % 250) + 1}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.lobbyToken ? { 'X-Lobby-Token': options.lobbyToken } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function parsed<T = any>(
  response: { json(): Promise<unknown>; status: number },
  status = 200,
): Promise<T> {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  return body as T;
}
async function stoppedRefusal(response: Response) {
  assert.deepEqual(await parsed(response, 403), { error: 'club-stopped' });
}
async function ledger(action: string, body: unknown) {
  const namespace = await mf.getDurableObjectNamespace('ONLINE', 'stopped-test');
  return namespace
    .get(namespace.idFromName('clubhouse-ledger-v1:test'))
    .fetch(`https://internal/${action}`, { method: 'POST', body: JSON.stringify(body) });
}
async function storage() {
  return mf.unsafeGetDurableObjectStorage('stopped-test', 'OnlineLedger', {
    name: 'clubhouse-ledger-v1:test',
  });
}
async function session(account: AccountResponse, memberToken: string) {
  return request(
    '/v2/online/session',
    'POST',
    { clubEndpoint: 'https://club.test', memberToken, consentVersion: 1 },
    account.accountToken,
  );
}
async function user(): Promise<User> {
  const account = await parsed<AccountResponse>(
    await request('/v2/online/account', 'POST', {
      installationKey: randomBytes(32).toString('hex'),
      timeZone: 'Asia/Tokyo',
    }),
  );
  const memberToken = randomBytes(24).toString('base64url'),
    memberId = 'm_' + randomBytes(8).toString('hex');
  registered.set(memberToken, { memberId, club: 'c_public', nickname: memberId });
  const opened = await parsed<OnlineSessionResponse>(await session(account, memberToken));
  const value = (await verifyValue(opened.accessToken, secret)) as OnlineActor;
  return {
    ...opened,
    memberToken,
    club: 'c_public',
    actor: {
      accountId: value.accountId,
      clubId: value.clubId,
      memberId: value.memberId,
      epoch: value.epoch,
    },
  };
}
async function balance(user: User) {
  return (await parsed(await request('/v2/online/balance', 'GET', undefined, user.accountToken)))
    .account.balance as number;
}
async function proposalBody(users: User[]) {
  const participants: Array<{ seat: number; roomId?: string }> = [{ seat: 0 }];
  for (let seat = 1; seat < users.length; seat++) {
    const roomId = randomBytes(16).toString('hex');
    participants.push({ seat, roomId });
    await parsed(
      await ledger('connection', {
        connection: {
          roomId,
          game: 'yacht',
          clubId: users[0]!.actor.clubId,
          host: users[0]!.actor,
          guest: users[seat]!.actor,
          seat,
          expires: Date.now() + 3600000,
        },
      }),
    );
  }
  return {
    sessionId: randomBytes(8).toString('hex'),
    round: 1,
    game: 'yacht',
    participants,
    cpuSeats: [],
  };
}
const propose = async (users: User[]) =>
  request('/v2/online/rounds', 'POST', await proposalBody(users), users[0]!.accessToken);
const roundPath = (state: OnlineRoundStatus) => `/v2/online/rounds/${state.matchId}`;
async function ready(users: User[], state: OnlineRoundStatus) {
  for (const user of users)
    await parsed(await request(roundPath(state) + '/ready', 'POST', {}, user.accessToken));
}
const commit = (users: User[], state: OnlineRoundStatus) =>
  request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken);
const roundState = async (user: User, state: OnlineRoundStatus) =>
  parsed<OnlineRoundStatus>(await request(roundPath(state), 'GET', undefined, user.accessToken));
async function lobbyKey() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  return Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
}
const lobbyBody = (key: string) => ({
  v: 1,
  game: 'yacht',
  protocol: 7,
  capacity: 2,
  seats: [1],
  humans: 1,
  chat: false,
  hostKey: key,
});
async function control(path: string, hostToken: string, protocol = 'sg-lobby.v1') {
  const socket = new WebSocket(
    base.replace('http:', 'ws:') + path,
    [protocol, 'sg-token.' + hostToken],
    { origin: 'https://localhost' },
  );
  sockets.add(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return socket;
}

describe('stopped club in online play', { timeout: 120000 }, () => {
  it('refuses new matches and their start, keeps commits made before the stop and everything else', async () => {
    const users = [await user(), await user()];
    const before = await parsed<OnlineRoundStatus>(await propose(users), 201);
    await ready(users, before);
    const committed = await parsed<OnlineRoundStatus>(await commit(users, before));
    assert.equal(committed.status, 'committed');
    assert(committed.receipt);
    const pending = await parsed<OnlineRoundStatus>(await propose(users), 201);
    await ready(users, pending);
    const balances = await Promise.all(users.map(balance));

    mark = true;
    await stoppedRefusal(await propose(users));
    await stoppedRefusal(await commit(users, pending));
    assert.equal((await roundState(users[0]!, pending)).status, 'pending');
    assert.deepEqual(await Promise.all(users.map(balance)), balances);

    const replay = await parsed<OnlineRoundStatus>(await commit(users, before));
    assert.equal(replay.status, 'committed');
    assert.equal(replay.receipt, committed.receipt);
    assert.deepEqual(await Promise.all(users.map(balance)), balances);

    const result = {
      outcomeDigest: 'a'.repeat(64),
      placements: [
        { memberId: users[0]!.membership.memberId, rank: 1 },
        { memberId: users[1]!.membership.memberId, rank: 2 },
      ],
      ratedEligible: true,
    };
    for (const u of users)
      await parsed(await request(roundPath(before) + '/result', 'POST', result, u.accessToken));
    assert.equal((await roundState(users[1]!, before)).status, 'finished');

    await parsed(await request('/v2/online/rankings', 'GET', undefined, users[0]!.accessToken));
    await parsed(await request(roundPath(pending) + '/ready', 'POST', {}, users[1]!.accessToken));
    await parsed(await request('/v2/online/push/config', 'GET', undefined, users[0]!.accessToken));
    const refreshed = await parsed<OnlineSessionResponse>(
      await session(users[0]!, users[0]!.memberToken),
    );
    assert.equal(refreshed.membership.memberId, users[0]!.membership.memberId);
    assert.equal(
      (
        await parsed(
          await request(roundPath(pending) + '/cancel', 'POST', {}, users[0]!.accessToken),
        )
      ).status,
      'cancelled',
    );
    assert.deepEqual(await Promise.all(users.map(balance)), balances);

    const db = await storage();
    const bodies = JSON.stringify(await db.exec('SELECT body FROM online_memberships'));
    assert(bodies.includes(users[0]!.membership.memberId));
    assert.equal(bodies.includes('stopped'), false);

    await parsed(
      await request('/v2/online/membership', 'DELETE', undefined, users[1]!.accessToken),
    );

    mark = undefined;
    const third = await user();
    await parsed(await propose([users[0]!, third]), 201);
  });
  it('refuses opening recruiting and reserving before any admission quota is spent', async () => {
    const host = await user(),
      guest = await user();
    const key = await lobbyKey();
    const reserved = await parsed(
      await request('/v2/lobbies', 'POST', lobbyBody(key), host.accessToken),
      201,
    );
    const reservedPath = `/v2/lobbies/yacht/${reserved.id}`;
    const first = await control(reservedPath, reserved.hostToken, 'sg-lobby.v2');
    const reservation = await parsed(
      await request(
        reservedPath + '/reservations',
        'POST',
        { guestKey: key, exchangeKey: key },
        guest.accessToken,
      ),
      201,
    );
    const open = await parsed(
      await request('/v2/lobbies', 'POST', lobbyBody(key), host.accessToken),
      201,
    );
    const openPath = `/v2/lobbies/yacht/${open.id}`;
    await control(openPath, open.hostToken);

    mark = true;
    const hostIp = '198.51.100.7',
      guestIp = '198.51.100.8';
    for (let i = 0; i < 5; i++)
      await stoppedRefusal(
        await request('/v2/lobbies', 'POST', lobbyBody(key), host.accessToken, { ip: hostIp }),
      );
    for (let i = 0; i < 7; i++)
      await stoppedRefusal(
        await request(
          openPath + '/reservations',
          'POST',
          { guestKey: key, exchangeKey: key },
          guest.accessToken,
          { ip: guestIp },
        ),
      );

    await parsed(
      await request(
        '/v2/lobbies/search',
        'POST',
        { v: 1, game: null, protocol: 7, chat: null },
        guest.accessToken,
      ),
    );
    await parsed(
      await request(
        reservedPath + `/reservations/${reservation.id}`,
        'GET',
        undefined,
        guest.accessToken,
        { lobbyToken: reservation.reservationToken },
      ),
    );
    const closed = new Promise((resolve) => first.once('close', resolve));
    await parsed(
      await request(reservedPath + '/park', 'POST', {}, host.accessToken, {
        lobbyToken: reserved.hostToken,
      }),
    );
    await closed;
    await control(reservedPath, reserved.hostToken, 'sg-lobby.v2');

    mark = undefined;
    await parsed(
      await request('/v2/lobbies', 'POST', lobbyBody(key), host.accessToken, { ip: hostIp }),
      201,
    );
    await parsed(
      await request(
        openPath + '/reservations',
        'POST',
        { guestKey: key, exchangeKey: key },
        guest.accessToken,
        { ip: guestIp },
      ),
      201,
    );
  });
  it('treats false, a string and a missing mark as not stopped', async () => {
    const users = [await user(), await user()];
    const key = await lobbyKey();
    await (await storage()).exec('UPDATE online_accounts SET balance=20');
    for (const value of [false, 'true', 1, undefined]) {
      mark = value;
      const state = await parsed<OnlineRoundStatus>(await propose(users), 201);
      await ready(users, state);
      assert.equal(
        (await parsed<OnlineRoundStatus>(await commit(users, state))).status,
        'committed',
      );
      const lobby = await parsed(
        await request('/v2/lobbies', 'POST', lobbyBody(key), users[0]!.accessToken),
        201,
      );
      await parsed(
        await request(
          `/v2/lobbies/yacht/${lobby.id}/close`,
          'POST',
          { keepRooms: [] },
          users[0]!.accessToken,
          { lobbyToken: lobby.hostToken },
        ),
      );
    }
  });
});
