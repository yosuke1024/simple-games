import { afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import WebSocket from 'ws';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, Response as MiniflareResponse, convertV4MiniflareOptions } from 'miniflare';
import type {
  AccountResponse,
  OnlineSessionResponse,
  OnlineRoundStatus,
} from '../src/onlineTypes.ts';
import { verifyValue } from '../src/auth.ts';
import { GAME_CAPACITY } from '../src/publicPolicy.ts';
import type { OnlineActor } from '../src/onlineIdentity.ts';

const secret = 'online-tests-signing-secret-at-least-32-characters';
const serviceSecret = 'online-tests-membership-secret-at-least-32-characters';
const erasureSecret = 'online-tests-erasure-secret-at-least-32-characters';
const unit = '1234567890';
let mf: Miniflare, base: string, script: string;
let configuration: Parameters<typeof convertV4MiniflareOptions>[0];
let revoked: Set<string>, sequence: number;
let allowedGames: string[] | null;
let googleKeys: unknown, keyFetches: number, googleUnavailable: boolean;
let storePurchase: Record<string, unknown> | null,
  purchaseFetches: number,
  storeUnavailable: boolean;
const billingKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();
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
  revoked = new Set();
  registered.clear();
  sequence = 0;
  allowedGames = null;
  googleKeys = null;
  keyFetches = 0;
  googleUnavailable = false;
  storePurchase = null;
  purchaseFetches = 0;
  storeUnavailable = false;
  configuration = {
    workers: [
      {
        name: 'online-test',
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
          ONLINE_ERASURE_SECRET: erasureSecret,
          ADMOB_TEST_ANDROID_REWARDED_UNIT: unit,
          APPLE_IAP_APP_ID: '1234567890',
          PLAY_BILLING_SERVICE_ACCOUNT_JSON: JSON.stringify({
            client_email: 'purchase@test.iam.gserviceaccount.com',
            private_key: billingKey,
          }),
        },
        durableObjects: {
          ROOMS: { className: 'SignalingRoom', useSQLite: true },
          ADMISSION: { className: 'Admission', useSQLite: true },
          DIRECTORY: { className: 'PublicDirectory', useSQLite: true },
          ONLINE: { className: 'OnlineLedger', useSQLite: true },
        },
        ratelimits: {
          EDGE_RATE: { namespace_id: 'online-tests', simple: { limit: 1000, period: 60 } },
        },
        outboundService: async (request) => {
          const url = new URL(request.url),
            club = /\/clubs\/(c_[^/]+)/.exec(url.pathname)?.[1] ?? 'c_public';
          if (url.href === 'https://oauth2.googleapis.com/token')
            return MiniflareResponse.json({
              access_token: 'test-purchase-access',
              expires_in: 3600,
            });
          if (url.origin === 'https://androidpublisher.googleapis.com') {
            purchaseFetches++;
            assert.equal(request.headers.get('Authorization'), 'Bearer test-purchase-access');
            assert(
              url.pathname.startsWith(
                '/androidpublisher/v3/applications/com.pixapps.simplegames/purchases/productsv2/tokens/',
              ),
            );
            return storeUnavailable
              ? new MiniflareResponse('', { status: 503 })
              : storePurchase
                ? MiniflareResponse.json(storePurchase)
                : new MiniflareResponse('', { status: 404 });
          }
          if (url.href === 'https://www.gstatic.com/admob/reward/verifier-keys.json') {
            keyFetches++;
            return googleUnavailable
              ? new MiniflareResponse(null, { status: 503 })
              : MiniflareResponse.json(googleKeys);
          }
          if (url.origin !== 'https://club.test')
            return new MiniflareResponse(null, { status: 503 });
          const token = request.headers.get('authorization')?.replace('Bearer ', '');
          const common = { v: 1, club: { id: club }, allowedGameIds: allowedGames };
          if (url.pathname.endsWith('/online-membership/status')) {
            if (token !== serviceSecret) return new MiniflareResponse(null, { status: 401 });
            const body = (await request.json()) as { memberIds: string[] };
            const members = [...registered.values()]
              .filter(
                (m) =>
                  m.club === club &&
                  body.memberIds.includes(m.memberId) &&
                  !revoked.has(m.memberId),
              )
              .map((m) => ({ id: m.memberId, nickname: m.nickname }));
            return MiniflareResponse.json({ ...common, members });
          }
          const member = registered.get(token ?? '');
          if (!member || member.club !== club || revoked.has(member.memberId))
            return new MiniflareResponse(null, { status: 401 });
          return MiniflareResponse.json({
            ...common,
            member: { id: member.memberId, nickname: member.nickname },
          });
        },
      },
    ],
    unsafeInspectDurableObjects: true,
  };
  mf = new Miniflare(convertV4MiniflareOptions(configuration));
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
async function parsed<T = any>(
  response: { json(): Promise<unknown>; status: number },
  status = 200,
): Promise<T> {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  return body as T;
}
async function ledger(action: string, body: unknown) {
  const namespace = await mf.getDurableObjectNamespace('ONLINE', 'online-test');
  return namespace
    .get(namespace.idFromName('clubhouse-ledger-v1:test'))
    .fetch(`https://internal/${action}`, { method: 'POST', body: JSON.stringify(body) });
}
async function storage() {
  return mf.unsafeGetDurableObjectStorage('online-test', 'OnlineLedger', {
    name: 'clubhouse-ledger-v1:test',
  });
}
async function user(club = 'c_public', existing?: User): Promise<User> {
  const account: AccountResponse =
    existing ??
    (await parsed<AccountResponse>(
      await request('/v2/online/account', 'POST', {
        installationKey: randomBytes(32).toString('hex'),
        timeZone: 'Asia/Tokyo',
      }),
    ));
  const memberToken = randomBytes(24).toString('base64url'),
    memberId = 'm_' + randomBytes(8).toString('hex');
  registered.set(memberToken, { memberId, club, nickname: memberId });
  const session = await parsed<OnlineSessionResponse>(
    await request(
      '/v2/online/session',
      'POST',
      {
        clubEndpoint: club === 'c_public' ? 'https://club.test' : `https://club.test/clubs/${club}`,
        memberToken,
        consentVersion: 1,
      },
      account.accountToken,
    ),
  );
  const value = (await verifyValue(session.accessToken, secret)) as OnlineActor;
  return {
    ...session,
    memberToken,
    club,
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
async function proposal(
  users: User[],
  game = 'ludo',
  round = 1,
  sessionId = randomBytes(8).toString('hex'),
) {
  const participants: Array<{ seat: number; roomId?: string }> = [{ seat: 0 }];
  for (let seat = 1; seat < users.length; seat++) {
    const roomId = randomBytes(16).toString('hex');
    participants.push({ seat, roomId });
    await parsed(
      await ledger('connection', {
        connection: {
          roomId,
          game,
          clubId: users[0]!.actor.clubId,
          host: users[0]!.actor,
          guest: users[seat]!.actor,
          seat,
          expires: Date.now() + 3600000,
        },
      }),
    );
  }
  const capacity = GAME_CAPACITY[game]!;
  const cpuSeats = Array.from({ length: capacity - users.length }, (_, i) => i + users.length);
  const body = { sessionId, round, game, participants, cpuSeats };
  return {
    body,
    state: await parsed<OnlineRoundStatus>(
      await request('/v2/online/rounds', 'POST', body, users[0]!.accessToken),
      201,
    ),
  };
}
const roundPath = (state: OnlineRoundStatus) => `/v2/online/rounds/${state.matchId}`;
async function readyAndCommit(users: User[], state: OnlineRoundStatus) {
  for (const user of users)
    await parsed(await request(roundPath(state) + '/ready', 'POST', {}, user.accessToken));
  return parsed<OnlineRoundStatus>(
    await request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken),
  );
}

describe('Club online HTTP and real SQLite ledger', { timeout: 120000 }, () => {
  const paidProduct = () => ({
    purchaseStateContext: { purchaseState: 'PURCHASED' },
    productLineItem: [
      {
        productId: 'remove_ads',
        productOfferDetails: {
          quantity: 1,
          refundableQuantity: 1,
          consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
        },
      },
    ],
  });
  const purchaseBody = { platform: 'android', purchaseToken: 'private-test-purchase-token' };
  const verifyPaid = async (account: User) =>
    parsed(
      await request('/v2/online/purchases/verify', 'POST', purchaseBody, account.accountToken),
    );
  const paidBalance = async (account: User) =>
    (await parsed(await request('/v2/online/balance', 'GET', undefined, account.accountToken)))
      .account;
  it('purchase HTTP verifies ownership and applies same-day/next-day floor without repeated refills', async () => {
    storePurchase = paidProduct();
    const owner = await user();
    const db = await storage();
    await db.exec('UPDATE online_accounts SET balance=2 WHERE id=?', owner.account.id);
    const granted = await verifyPaid(owner);
    assert.equal(granted.account.balance, 5);
    assert.equal(granted.account.dailyFloor, 5);
    assert.equal(purchaseFetches, 1);
    assert(
      !JSON.stringify(await db.exec('SELECT * FROM online_purchases')).includes(
        purchaseBody.purchaseToken,
      ),
    );
    await db.exec('UPDATE online_accounts SET balance=1 WHERE id=?', owner.account.id);
    assert.equal((await verifyPaid(owner)).account.balance, 1);
    assert.equal(purchaseFetches, 1);
    await db.exec(
      "UPDATE online_accounts SET balance=2,day='2000-01-01' WHERE id=?",
      owner.account.id,
    );
    await db.exec("UPDATE online_purchase_accounts SET grant_day='2000-01-01'");
    await db.exec("UPDATE online_purchases SET grant_day='2000-01-01'");
    assert.equal((await paidBalance(owner)).balance, 5);
    await db.exec(
      "UPDATE online_accounts SET balance=9,day='2000-01-01' WHERE id=?",
      owner.account.id,
    );
    await db.exec("UPDATE online_purchase_accounts SET grant_day='2000-01-01'");
    await db.exec("UPDATE online_purchases SET grant_day='2000-01-01'");
    assert.equal((await paidBalance(owner)).balance, 9);
  });
  it('purchase HTTP transfers one benefit, preserves earned balances and erases provider lookup material', async () => {
    storePurchase = paidProduct();
    const first = await user(),
      second = await user();
    await verifyPaid(first);
    const db = await storage();
    await db.exec('UPDATE online_accounts SET balance=8 WHERE id=?', first.account.id);
    const restored = await verifyPaid(second);
    assert.equal(restored.account.dailyFloor, 5);
    assert.equal(restored.account.balance, 3);
    assert.equal((await paidBalance(first)).dailyFloor, 3);
    assert.equal((await paidBalance(first)).balance, 8);
    const code = await parsed(
      await request('/v2/online/account/deletion-request', 'POST', {}, second.accountToken),
    );
    const preview = await parsed(
      await request(
        '/v2/online/support/erasure-preview',
        'POST',
        { requestCode: code.requestCode },
        erasureSecret,
      ),
    );
    assert.equal(preview.counts.purchases, 1);
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: code.requestCode, confirmationToken: preview.confirmationToken },
        erasureSecret,
      ),
    );
    const tombstone = (await db.exec('SELECT * FROM online_purchases'))[0]!;
    assert.equal(tombstone.account, null);
    assert.equal(tombstone.reference, '');
    const third = await user();
    assert.equal((await verifyPaid(third)).account.balance, 3);
  });
  it('purchase HTTP keeps outage grace bounded and handles refund/reactivation without a second same-day grant', async () => {
    storePurchase = paidProduct();
    const owner = await user();
    await verifyPaid(owner);
    const db = await storage();
    await db.exec('UPDATE online_accounts SET balance=2 WHERE id=?', owner.account.id);
    await db.exec('UPDATE online_purchases SET verified=?,next_check=0', Date.now() - 86400001);
    storeUnavailable = true;
    assert.equal((await paidBalance(owner)).dailyFloor, 5);
    const attempts = purchaseFetches;
    await paidBalance(owner);
    assert.equal(purchaseFetches, attempts);
    await db.exec(
      'UPDATE online_purchases SET verified=?,next_check=0',
      Date.now() - 7 * 86400000 - 1,
    );
    assert.equal((await paidBalance(owner)).dailyFloor, 3);
    storeUnavailable = false;
    storePurchase = { ...paidProduct(), purchaseStateContext: { purchaseState: 'CANCELLED' } };
    await db.exec('UPDATE online_purchases SET next_check=0');
    assert.equal((await paidBalance(owner)).dailyFloor, 3);
    storePurchase = paidProduct();
    const restored = await verifyPaid(owner);
    assert.equal(restored.account.dailyFloor, 5);
    assert.equal(restored.account.balance, 2);
  });
  it('purchase HTTP rejects client flags and real Workers Apple verifier rejects forged JWS', async () => {
    const owner = await user();
    await parsed(
      await request('/v2/online/purchases/verify', 'POST', { purchased: true }, owner.accountToken),
      400,
    );
    await parsed(
      await request('/v2/online/purchases/verify', 'POST', purchaseBody, owner.accessToken),
      401,
    );
    const payload = Buffer.from(
      JSON.stringify({
        bundleId: 'com.pixapps.simplegames',
        productId: 'remove_ads',
        environment: 'Production',
        originalTransactionId: '12345',
      }),
    ).toString('base64url');
    const forged =
      Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [] })).toString('base64url') +
      '.' +
      payload +
      '.ZmFrZQ';
    const failure = await parsed(
      await request(
        '/v2/online/purchases/verify',
        'POST',
        { platform: 'ios', signedTransaction: forged },
        owner.accountToken,
      ),
      400,
    );
    assert.equal(failure.error, 'purchase-invalid');
    assert.equal((await paidBalance(owner)).dailyFloor, 3);
    assert.equal(purchaseFetches, 0);
  });
  it('acknowledges only Google-signed console probes without admitting their unit or granting rewards', async () => {
    const bindings = (configuration as { workers: Array<{ bindings: Record<string, string> }> })
      .workers[0]!.bindings;
    bindings.ONLINE_ENVIRONMENT = 'production';
    bindings.ADMOB_ANDROID_REWARDED_UNIT = 'ca-app-pub-1234567890123456/9876543210';
    await mf.setOptions(convertV4MiniflareOptions(configuration));
    base = (await mf.ready).origin;
    const member = await user();
    const reward = await parsed(
      await request('/v2/online/rewards', 'POST', { platform: 'android' }, member.accountToken),
    );
    const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    googleKeys = {
      keys: [
        {
          keyId: 3335741209,
          base64: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        },
      ],
    };
    const query = new URLSearchParams({
      ad_network: '5450213213286189855',
      ad_unit: '1234567890',
      custom_data: reward.customData,
      reward_amount: '5',
      reward_item: 'matches',
      timestamp: String(Date.now()),
      transaction_id: '123456789',
      user_id: reward.userId,
    }).toString();
    const signed = (value: string) =>
      value +
      '&signature=' +
      sign('sha256', Buffer.from(value), pair.privateKey).toString('base64url') +
      '&key_id=3335741209';
    const send = (value: string) => fetch(base + '/v2/online/rewards/admob/ssv?' + value);
    assert.deepEqual(await parsed(await send(signed(query))), {
      verified: true,
      granted: false,
      kind: 'configuration-check',
    });
    assert.equal(await balance(member), 3);
    assert.equal(
      (
        await parsed(
          await request(
            '/v2/online/rewards/' + reward.rewardId,
            'GET',
            undefined,
            member.accountToken,
          ),
        )
      ).status,
      'pending',
    );
    await parsed(await send(query), 400);
    await parsed(await send(signed(query).replace('reward_amount=5', 'reward_amount=6')), 400);
    await parsed(
      await send(signed(query.replace('ad_unit=1234567890', 'ad_unit=1111111111'))),
      400,
    );
    await parsed(
      await send(
        signed(query.replace('transaction_id=123456789', 'transaction_id=other-transaction')),
      ),
      400,
    );
    const fake = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    await parsed(
      await send(
        query +
          '&signature=' +
          sign('sha256', Buffer.from(query), fake.privateKey).toString('base64url') +
          '&key_id=3335741209',
      ),
      400,
    );
    assert.equal(await balance(member), 3);
  });
  it('requires the account owner plus support confirmation to erase exactly one online account', async () => {
    const owner = await user(),
      other = await user();
    await user('c_private', owner);
    const { state } = await proposal([owner, other], 'yacht');
    await readyAndCommit([owner, other], state);
    const result = {
      outcomeDigest: 'a'.repeat(64),
      placements: [
        { memberId: owner.membership.memberId, rank: 1 },
        { memberId: other.membership.memberId, rank: 2 },
      ],
      ratedEligible: true,
    };
    for (const member of [owner, other])
      await parsed(await request(roundPath(state) + '/result', 'POST', result, member.accessToken));
    const otherBefore = await parsed(
      await request('/v2/online/rankings', 'GET', undefined, other.accessToken),
    );
    const reward = await parsed(
      await request('/v2/online/rewards', 'POST', { platform: 'android' }, owner.accountToken),
    );
    await parsed(
      await request('/v2/online/account/deletion-request', 'POST', {}, owner.accessToken),
      401,
    );
    await parsed(
      await request(
        '/v2/online/account/deletion-request',
        'POST',
        { accountId: other.account.id },
        owner.accountToken,
      ),
      400,
    );
    const code = await parsed(
      await request('/v2/online/account/deletion-request', 'POST', {}, owner.accountToken),
    );
    assert.match(code.requestCode, /^[a-f0-9]{64}$/);
    const db = await storage();
    const stored = await db.exec('SELECT * FROM online_erasure_requests');
    assert.equal(stored.length, 1);
    assert.ok(!JSON.stringify(stored).includes(code.requestCode));
    await parsed(
      await request('/v2/online/support/erasure-preview', 'POST', code, owner.accountToken),
      401,
    );
    await parsed(
      await request(
        '/v2/online/support/erasure-preview',
        'POST',
        code,
        'wrong-but-long-erasure-secret-not-accepted',
      ),
      401,
    );
    const preview = await parsed(
      await request(
        '/v2/online/support/erasure-preview',
        'POST',
        { requestCode: code.requestCode },
        erasureSecret,
      ),
    );
    assert.equal(preview.accountId, owner.account.id);
    assert.deepEqual(preview.counts, {
      purchases: 0,
      memberships: 2,
      rewards: 1,
      rounds: 1,
      connections: 1,
    });
    assert.equal(await balance(owner), 2); // Issuance/preview does not erase or reset.
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: code.requestCode, confirmationToken: 'bad' },
        erasureSecret,
      ),
      403,
    );
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: code.requestCode, confirmationToken: preview.confirmationToken },
        erasureSecret,
      ),
    );
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: code.requestCode, confirmationToken: preview.confirmationToken },
        erasureSecret,
      ),
      404,
    );
    await parsed(await request('/v2/online/balance', 'GET', undefined, owner.accountToken), 401);
    await parsed(await request('/v2/online/rankings', 'GET', undefined, owner.accessToken), 403);
    await parsed(await request(roundPath(state), 'GET', undefined, other.accessToken), 404);
    assert.equal(await balance(other), 2);
    const otherAfter = await parsed(
      await request('/v2/online/rankings', 'GET', undefined, other.accessToken),
    );
    assert.equal(otherAfter.me.rating, otherBefore.me.rating);
    assert.equal(otherAfter.me.games, otherBefore.me.games);
    const late = {
      userId: owner.account.id,
      rewardId: reward.rewardId,
      adUnit: unit,
      timestamp: Date.now(),
      transactionId: 'late-admob-transaction',
    };
    assert.equal((await ledger('grant-reward', { reward: late })).status, 400);
    for (const table of [
      'online_rewards',
      'online_connections',
      'online_rounds',
      'online_erasure_requests',
    ])
      assert.equal((await db.exec(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n, 0);
    assert.equal(
      (
        await db.exec(
          'SELECT COUNT(*) AS n FROM online_memberships WHERE account=?',
          owner.account.id,
        )
      )[0]?.n,
      0,
    );
  });
  it('expires and replaces erasure codes, binds confirmation to its account, and never restores erased data', async () => {
    const installationKey = randomBytes(32).toString('hex');
    const account = await parsed<AccountResponse>(
      await request('/v2/online/account', 'POST', { installationKey, timeZone: 'Asia/Tokyo' }),
    );
    const make = () =>
      request('/v2/online/account/deletion-request', 'POST', {}, account.accountToken).then((r) =>
        parsed(r),
      );
    const first = await make();
    const preview = await parsed(
      await request('/v2/online/support/erasure-preview', 'POST', first, erasureSecret),
    );
    const second = await make();
    await parsed(
      await request('/v2/online/support/erasure-preview', 'POST', first, erasureSecret),
      404,
    );
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: second.requestCode, confirmationToken: preview.confirmationToken },
        erasureSecret,
      ),
      403,
    );
    const db = await storage();
    await db.exec('UPDATE online_erasure_requests SET expires=?', Date.now() - 1);
    await parsed(
      await request('/v2/online/support/erasure-preview', 'POST', second, erasureSecret),
      404,
    );
    const final = await make();
    const fresh = await parsed(
      await request('/v2/online/support/erasure-preview', 'POST', final, erasureSecret),
    );
    await parsed(
      await request(
        '/v2/online/support/erase',
        'POST',
        { requestCode: final.requestCode, confirmationToken: fresh.confirmationToken },
        erasureSecret,
      ),
    );
    const restored = await parsed<AccountResponse>(
      await request('/v2/online/account', 'POST', { installationKey, timeZone: 'Asia/Tokyo' }),
    );
    assert.notEqual(restored.account.id, account.account.id);
    assert.equal(restored.account.balance, 3);
    await parsed(await request('/v2/online/balance', 'GET', undefined, account.accountToken), 401);
  });
  for (const unavailable of [false, true])
    it(`verifies the full SSV callback across a Google key rotation${unavailable ? ' and retries key-fetch failure' : ''}`, async () => {
      const member = await user();
      const callback = async (keyId: number) => {
        const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
        googleKeys = {
          keys: [
            {
              keyId,
              base64: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
            },
          ],
        };
        const prepared = await parsed(
          await request('/v2/online/rewards', 'POST', { platform: 'android' }, member.accountToken),
        );
        const prefix = new URLSearchParams({
          ad_network: '5450213213286189855',
          ad_unit: unit,
          custom_data: prepared.customData,
          reward_amount: '5',
          reward_item: 'matches',
          timestamp: String(Date.now()),
          transaction_id: `transaction_${keyId}`,
          user_id: prepared.userId,
        }).toString();
        // Include percent-encoded DER base64 padding, as callbacks may contain it.
        const signature = sign('sha256', Buffer.from(prefix), pair.privateKey)
          .toString('base64')
          .replaceAll('+', '-')
          .replaceAll('/', '_');
        return `${base}/v2/online/rewards/admob/ssv?${prefix}&signature=${encodeURIComponent(signature)}&key_id=${keyId}`;
      };
      const first = await callback(111);
      assert.equal((await fetch(first)).status, 200);
      assert.equal(await balance(member), 8);
      assert.equal(keyFetches, 1);
      assert.equal((await fetch(first)).status, 200);
      assert.equal(await balance(member), 8);
      const second = await callback(222);
      googleUnavailable = unavailable;
      assert.equal((await fetch(second)).status, unavailable ? 503 : 200);
      assert.equal((await fetch(second)).status, unavailable ? 503 : 200);
      assert.equal(await balance(member), unavailable ? 8 : 13);
      assert.equal(keyFetches, 2);
      if (!unavailable) {
        assert.equal((await fetch(second.replace('key_id=222', 'key_id=999'))).status, 400);
        assert.equal(keyFetches, 2);
      }
    });
  it('restores the same account and membership after signing-secret rotation', async () => {
    const installationKey = randomBytes(32).toString('hex');
    const account = await parsed<AccountResponse>(
      await request('/v2/online/account', 'POST', { installationKey, timeZone: 'Asia/Tokyo' }),
    );
    const memberToken = randomBytes(24).toString('base64url'),
      memberId = 'm_rotation';
    registered.set(memberToken, { memberId, club: 'c_public', nickname: 'Restored' });
    const sessionBody = { clubEndpoint: 'https://club.test', memberToken, consentVersion: 1 };
    const original = await parsed<OnlineSessionResponse>(
      await request('/v2/online/session', 'POST', sessionBody, account.accountToken),
    );
    await (
      await storage()
    ).exec('UPDATE online_accounts SET balance=7 WHERE id=?', account.account.id);
    await (
      await storage()
    ).exec('UPDATE online_memberships SET rating=1111,games=2 WHERE account=?', account.account.id);
    const worker = (configuration as { workers: Array<{ bindings: Record<string, string> }> })
      .workers[0]!;
    worker.bindings.SIGNING_SECRET = 'rotated-signing-secret-at-least-32-characters';
    await mf.setOptions(convertV4MiniflareOptions(configuration));
    base = (await mf.ready).origin;
    assert.equal(
      (await request('/v2/online/balance', 'GET', undefined, account.accountToken)).status,
      401,
    );
    const restored = await parsed<AccountResponse>(
      await request('/v2/online/account', 'POST', { installationKey, timeZone: 'UTC' }),
    );
    assert.equal(restored.account.id, account.account.id);
    assert.equal(restored.account.balance, 7);
    assert.equal(restored.account.timeZone, 'Asia/Tokyo');
    const session = await parsed<OnlineSessionResponse>(
      await request('/v2/online/session', 'POST', sessionBody, restored.accountToken),
    );
    assert.equal(session.membership.clubId, original.membership.clubId);
    assert.deepEqual(session.rating, { value: 1111, games: 2 });
  });
  it('bounds new anonymous accounts while an existing key can still be restored', async () => {
    const installationKey = randomBytes(32).toString('hex'),
      admissionKey = 'A'.repeat(43);
    const first = await parsed(
      await ledger('bootstrap', { installationKey, admissionKey, timeZone: 'UTC' }),
    );
    for (let i = 0; i < 11; i++)
      await parsed(
        await ledger('bootstrap', {
          installationKey: randomBytes(32).toString('hex'),
          admissionKey,
          timeZone: 'UTC',
        }),
      );
    assert.equal(
      (
        await ledger('bootstrap', {
          installationKey: randomBytes(32).toString('hex'),
          admissionKey,
          timeZone: 'UTC',
        })
      ).status,
      429,
    );
    assert.equal(
      (await parsed(await ledger('bootstrap', { installationKey, admissionKey, timeZone: 'UTC' })))
        .account.id,
      first.account.id,
    );
  });
  it('bootstraps once, fixes timezone, shares one balance and uses max(balance,3) on a new day', async () => {
    const installationKey = randomBytes(32).toString('hex');
    const a = await parsed(
      await request('/v2/online/account', 'POST', { installationKey, timeZone: 'Asia/Tokyo' }),
    );
    const again = await parsed(
      await request('/v2/online/account', 'POST', {
        installationKey,
        timeZone: 'America/New_York',
      }),
    );
    assert.equal(a.account.id, again.account.id);
    assert.equal(again.account.timeZone, 'Asia/Tokyo');
    const first = await user(),
      second = await user('c_private', first);
    assert.equal(first.account.id, second.account.id);
    for (const [previous, expected] of [
      [2, 3],
      [3, 3],
      [5, 5],
    ]) {
      await (
        await storage()
      ).exec(
        'UPDATE online_accounts SET balance=?,day=? WHERE id=?',
        previous!,
        '2000-01-01',
        first.account.id,
      );
      assert.equal(await balance(second), expected);
      assert.equal(await balance(first), expected);
    }
    assert.equal((await request('/v1/rooms', 'POST', {})).status, 426);
    assert.equal((await request('/v1/lobbies/search', 'POST', {})).status, 426);
    assert.equal(
      (await request('/v2/lobbies/search', 'POST', { v: 1, game: null, protocol: 7, chat: null }))
        .status,
      401,
    );
  });
  it('grants only one prepared SSV transaction and preserves credits across the daily floor race', async () => {
    const a = await user(),
      b = await user();
    const prep = await parsed(
      await request('/v2/online/rewards', 'POST', { platform: 'android' }, a.accountToken),
    );
    const reward = {
      transactionId: 'ad_transaction_1',
      userId: a.account.id,
      rewardId: prep.rewardId,
      adUnit: unit,
      timestamp: Date.now(),
      amount: 5,
      item: 'matches',
    };
    await (
      await storage()
    ).exec('UPDATE online_accounts SET balance=2,day=? WHERE id=?', '2000-01-01', a.account.id);
    const calls = await Promise.all([
      ledger('grant-reward', { reward }),
      ledger('grant-reward', { reward }),
      request('/v2/online/balance', 'GET', undefined, a.accountToken),
    ]);
    assert.ok(calls.every((r) => r.ok));
    assert.equal(await balance(a), 8);
    assert.equal(
      (await request(`/v2/online/rewards/${prep.rewardId}`, 'GET', undefined, b.accountToken))
        .status,
      404,
    );
    assert.equal(
      (await ledger('grant-reward', { reward: { ...reward, transactionId: 'ad_transaction_2' } }))
        .status,
      409,
    );
    const another = await parsed(
      await request('/v2/online/rewards', 'POST', { platform: 'android' }, a.accountToken),
    );
    assert.notEqual(prep.rewardId, another.rewardId);
    assert.equal(
      (await ledger('grant-reward', { reward: { ...reward, rewardId: another.rewardId } })).status,
      409,
    );
    assert.equal((await request('/v2/online/rewards/admob/ssv?reward_amount=5')).status, 400);
    assert.equal(await balance(a), 8);
  });
  it('requires every ready, commits all debits atomically once, and lets any participant cancel', async () => {
    const users = [await user(), await user()];
    const { state } = await proposal(users, 'yacht');
    assert.equal(
      (await request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken)).status,
      409,
    );
    for (const u of users)
      await parsed(await request(roundPath(state) + '/ready', 'POST', {}, u.accessToken));
    await (
      await storage()
    ).exec('UPDATE online_accounts SET balance=0 WHERE id=?', users[1]!.account.id);
    assert.equal(
      (await request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken)).status,
      409,
    );
    assert.equal(await balance(users[0]!), 3);
    await (
      await storage()
    ).exec('UPDATE online_accounts SET balance=3 WHERE id=?', users[1]!.account.id);
    const commits = await Promise.all([
      request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken),
      request(roundPath(state) + '/commit', 'POST', {}, users[0]!.accessToken),
    ]);
    assert.ok(commits.every((r) => r.ok));
    assert.deepEqual(await Promise.all(users.map(balance)), [2, 2]);
    assert.equal(
      (await request(roundPath(state) + '/cancel', 'POST', {}, users[1]!.accessToken)).status,
      409,
    );
    const next = await proposal(users, 'yacht');
    assert.equal(
      (
        await parsed(
          await request(roundPath(next.state) + '/cancel', 'POST', {}, users[1]!.accessToken),
        )
      ).status,
      'cancelled',
    );
    assert.deepEqual(await Promise.all(users.map(balance)), [2, 2]);
  });
  for (const game of ['koi-koi', 'shogi', 'mini-golf', 'go-9x9']) {
    it(`admits two human players for ${game} and rates their agreed finish`, async () => {
      assert.equal(GAME_CAPACITY[game], 2);
      const users = [await user(), await user()];
      const { state } = await proposal(users, game);
      await readyAndCommit(users, state);
      const result = {
        outcomeDigest: 'a'.repeat(64),
        ratedEligible: true,
        placements: users.map((u, i) => ({ memberId: u.membership.memberId, rank: i ? 1 : 2 })),
      };
      for (const u of users)
        await parsed(await request(roundPath(state) + '/result', 'POST', result, u.accessToken));
      const receipt = await parsed(
        await request(roundPath(state), 'GET', undefined, users[1]!.accessToken),
      );
      assert.ok(receipt.ratingChange.after > receipt.ratingChange.before);
    });
  }
  it('rates four human results once, keeps clubs independent and rejects inconsistent outcomes', async () => {
    const users = [await user(), await user(), await user(), await user()];
    const other = await user('c_other', users[0]);
    const { state } = await proposal(users);
    await readyAndCommit(users, state);
    const result = {
      outcomeDigest: 'a'.repeat(64),
      ratedEligible: true,
      placements: users.map((u, i) => ({ memberId: u.membership.memberId, rank: i ? 2 : 1 })),
    };
    for (const [index, u] of users.entries()) {
      const reported = await parsed(
        await request(roundPath(state) + '/result', 'POST', result, u.accessToken),
      );
      assert.equal('ratingChanges' in reported, false);
      if (index < users.length - 1) assert.equal(reported.ratingChange, undefined);
      else assert.deepEqual(reported.ratingChange, { before: 1000, after: 995 });
    }
    const repeated = await parsed(
      await request(roundPath(state) + '/result', 'POST', result, users[0]!.accessToken),
    );
    assert.deepEqual(repeated.ratingChange, { before: 1000, after: 1016 });
    assert.equal('ratingChanges' in repeated, false);
    const winnerReceipt = await parsed(
      await request(roundPath(state), 'GET', undefined, users[0]!.accessToken),
    );
    const otherReceipt = await parsed(
      await request(roundPath(state), 'GET', undefined, users[1]!.accessToken),
    );
    assert.deepEqual(winnerReceipt.ratingChange, { before: 1000, after: 1016 });
    assert.deepEqual(otherReceipt.ratingChange, { before: 1000, after: 995 });
    const rankings = await parsed(
      await request('/v2/online/rankings', 'GET', undefined, users[0]!.accessToken),
    );
    assert.equal(rankings.me.rating, 1016);
    assert.equal(rankings.me.games, 1);
    assert.equal(rankings.entries.length, 4);
    assert.equal(
      (await parsed(await request('/v2/online/rankings', 'GET', undefined, other.accessToken))).me
        .rating,
      1000,
    );
    assert.equal(
      (await request(roundPath(state), 'GET', undefined, other.accessToken)).status,
      404,
    );
    const next = await proposal(users);
    await readyAndCommit(users, next.state);
    await parsed(
      await request(roundPath(next.state) + '/result', 'POST', result, users[0]!.accessToken),
    );
    assert.equal(
      (
        await parsed(
          await request(
            roundPath(next.state) + '/result',
            'POST',
            { ...result, outcomeDigest: 'b'.repeat(64) },
            users[1]!.accessToken,
          ),
        )
      ).status,
      'disputed',
    );
    assert.equal(
      (await parsed(await request('/v2/online/rankings', 'GET', undefined, users[0]!.accessToken)))
        .me.games,
      1,
    );
    const disputed = await parsed(
      await request(roundPath(next.state), 'GET', undefined, users[0]!.accessToken),
    );
    assert.equal(disputed.ratingChange, undefined);
    const later = await proposal(users);
    await readyAndCommit(users, later.state);
    for (const u of users)
      await parsed(
        await request(roundPath(later.state) + '/result', 'POST', result, u.accessToken),
      );
    const laterReceipt = await parsed(
      await request(roundPath(later.state), 'GET', undefined, users[0]!.accessToken),
    );
    assert.equal(laterReceipt.ratingChange.before, 1016);
    assert.notEqual(laterReceipt.ratingChange.after, 1016);
    assert.deepEqual(
      (await parsed(await request(roundPath(state), 'GET', undefined, users[0]!.accessToken)))
        .ratingChange,
      winnerReceipt.ratingChange,
    );
  });
  it('charges CPU-mixed rounds without rating and rejects retired membership and forged room rosters', async () => {
    const users = [await user(), await user()];
    const { state, body } = await proposal(users);
    assert.equal(state.rated, false);
    await readyAndCommit(users, state);
    const result = {
      outcomeDigest: 'c'.repeat(64),
      ratedEligible: true,
      placements: users.map((u, i) => ({ memberId: u.membership.memberId, rank: i + 1 })),
    };
    for (const u of users)
      await parsed(await request(roundPath(state) + '/result', 'POST', result, u.accessToken));
    assert.equal(
      (await parsed(await request(roundPath(state), 'GET', undefined, users[0]!.accessToken)))
        .ratingChange,
      undefined,
    );
    assert.equal(
      (await parsed(await request('/v2/online/rankings', 'GET', undefined, users[0]!.accessToken)))
        .me.games,
      0,
    );
    assert.deepEqual(await Promise.all(users.map(balance)), [2, 2]);
    assert.equal(
      (
        await request(
          '/v2/online/rounds',
          'POST',
          {
            ...body,
            sessionId: 'forged-roster',
            participants: [{ seat: 0 }, { seat: 1, roomId: 'a'.repeat(32) }],
          },
          users[0]!.accessToken,
        )
      ).status,
      403,
    );
    const pending = await proposal(users);
    for (const u of users)
      await parsed(await request(roundPath(pending.state) + '/ready', 'POST', {}, u.accessToken));
    revoked.add(users[1]!.membership.memberId);
    assert.equal(
      (await request(roundPath(pending.state) + '/commit', 'POST', {}, users[0]!.accessToken))
        .status,
      403,
    );
    assert.equal(
      (await request('/v2/online/rankings', 'GET', undefined, users[1]!.accessToken)).status,
      403,
    );
    assert.deepEqual(await Promise.all(users.map(balance)), [2, 2]);
  });
  it('rejects malformed or misplaced Club game filters', async () => {
    const guest = await user();
    const search = (extra: Record<string, unknown>) =>
      request(
        '/v2/lobbies/search',
        'POST',
        { v: 1, game: null, protocol: 7, chat: null, ...extra },
        guest.accessToken,
      );
    for (const supportedGames of [null, 'go-9x9', ['go-9x9', 'go-9x9'], ['go/close'], [null]]) {
      assert.equal((await search({ supportedGames })).status, 400);
    }
    assert.equal((await search({ game: 'go-9x9', supportedGames: ['go-9x9'] })).status, 400);
  });
  it('scopes all-game discovery and tickets to the club and binds the real allocated room to its guest', async () => {
    const host = await user(),
      guest = await user(),
      outsider = await user('c_other');
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const key = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString(
      'base64url',
    );
    const create = async (game: string, capacity: number) => {
      const lobby = await parsed(
        await request(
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
            hostKey: key,
          },
          host.accessToken,
        ),
        201,
      );
      const path = `/v2/lobbies/${game}/${lobby.id}`;
      const socket = new WebSocket(
        base.replace('http:', 'ws:') + path,
        ['sg-lobby.v1', 'sg-token.' + lobby.hostToken],
        { origin: 'https://localhost' },
      );
      sockets.add(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('open', resolve);
        socket.once('error', reject);
      });
      return { ...lobby, path };
    };
    const go = await create('go-9x9', 2);
    const all = { v: 1, game: null, protocol: 7, chat: null, retainIds: [go.id] };
    const search = (extra: Record<string, unknown>) =>
      request('/v2/lobbies/search', 'POST', { ...all, ...extra }, guest.accessToken);
    assert.deepEqual((await parsed(await search({}))).candidates, []);
    assert.deepEqual((await parsed(await search({ supportedGames: ['yacht'] }))).candidates, []);
    const compatible = await parsed(await search({ supportedGames: ['go-9x9', 'future-game'] }));
    assert.equal(compatible.candidates[0].id, go.id);
    assert.equal((await parsed(await search({ game: 'go-9x9' }))).candidates[0].id, go.id);
    const yacht = await create('yacht', 2);
    await create('ludo', 4);
    await create('reversi', 2);
    await create('hearts', 4);
    const query = { v: 1, game: null, protocol: 7, chat: null };
    assert.equal(
      (
        await parsed(
          await request(
            '/v2/lobbies/search',
            'POST',
            { ...query, retainIds: [yacht.id] },
            host.accessToken,
          ),
        )
      ).candidates.length,
      0,
    );
    const found = await parsed(
      await request('/v2/lobbies/search', 'POST', query, guest.accessToken),
    );
    assert.equal(found.candidates.length, 3);
    assert.ok(
      found.candidates.every(
        (c: Record<string, unknown>) => !('memberId' in c) && !('hostToken' in c),
      ),
    );
    assert.equal(
      (
        await parsed(
          await request(
            '/v2/lobbies/search',
            'POST',
            { ...query, retainIds: [yacht.id] },
            outsider.accessToken,
          ),
        )
      ).candidates.length,
      0,
    );
    assert.equal(
      (
        await request(
          yacht.path + '/reservations',
          'POST',
          { guestKey: key, exchangeKey: key },
          outsider.accessToken,
        )
      ).status,
      410,
    );
    assert.equal(
      (
        await request(
          yacht.path + '/close',
          'POST',
          { keepRooms: [] },
          guest.accessToken,
          yacht.hostToken,
        )
      ).status,
      401,
    );
    const reservation = await parsed(
      await request(
        yacht.path + '/reservations',
        'POST',
        { guestKey: key, exchangeKey: key },
        guest.accessToken,
      ),
      201,
    );
    const repeated = await parsed(
      await request(
        yacht.path + '/reservations',
        'POST',
        { guestKey: key, exchangeKey: key },
        guest.accessToken,
      ),
      201,
    );
    assert.deepEqual(repeated, reservation);
    const otherMember = await user();
    assert.equal(
      (
        await request(
          yacht.path + '/reservations',
          'POST',
          { guestKey: key, exchangeKey: key },
          otherMember.accessToken,
        )
      ).status,
      409,
    );
    const room = await parsed(
      await request(
        yacht.path + `/reservations/${reservation.id}/room`,
        'POST',
        {},
        host.accessToken,
        yacht.hostToken,
      ),
      201,
    );
    const state = await parsed<OnlineRoundStatus>(
      await request(
        '/v2/online/rounds',
        'POST',
        {
          sessionId: 'real-room-proposal',
          round: 1,
          game: 'yacht',
          participants: [{ seat: 0 }, { seat: 1, roomId: room.id }],
          cpuSeats: [],
        },
        host.accessToken,
      ),
      201,
    );
    assert.deepEqual(state.roster, [
      { seat: 0, memberId: host.membership.memberId },
      { seat: 1, memberId: guest.membership.memberId },
    ]);
    const decoded = (await verifyValue(room.guestToken, secret, 2048)) as { online: OnlineActor };
    assert.equal(decoded.online.accountId, guest.account.id);
    allowedGames = ['yacht'];
    assert.deepEqual((await parsed(await search({ supportedGames: ['go-9x9'] }))).candidates, []);
    const filtered = await parsed(
      await request('/v2/lobbies/search', 'POST', query, guest.accessToken),
    );
    assert.ok(filtered.candidates.every((c: { game: string }) => c.game === 'yacht'));
  });
});
