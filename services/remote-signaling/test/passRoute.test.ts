import { afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, Response as MiniflareResponse, convertV4MiniflareOptions } from 'miniflare';
import { PASS_BUDGET } from '../src/passBudget.ts';
import { PASS_PATH } from '../src/passVerification.ts';

const passSecret = '0123456789abcdef'.repeat(4);
const signingSecret = 'pass-route-tests-signing-secret-at-least-32-characters';
const clubSecret = 'pass-route-tests-membership-secret-at-least-32-characters';
const erasureSecret = 'pass-route-tests-erasure-secret-at-least-32-characters';
const TOKEN = 'fake-pass-token-1';
const ADS_TOKEN = 'fake-remove-ads-token-1';
const ORDER = 'FAKE.0000-0000-0000-00001';
const BINDING = '00000000-0000-4000-8000-00000000000a';
const KEYS = [
  'id',
  'platform',
  'environment',
  'productId',
  'reference',
  'orderId',
  'binding',
  'purchasedAt',
  'acknowledged',
  'state',
];
const STORE =
  '/androidpublisher/v3/applications/com.pixapps.simplegames/purchases/productsv2/tokens/';
const ORDERS = '/androidpublisher/v3/applications/com.pixapps.simplegames/orders/';
const billingKey = generateKeyPairSync('rsa', { modulusLength: 2048 })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();
const passPurchase = (
  consumptionState = 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
  productId = 'club_pass_12m',
) => ({
  purchaseStateContext: { purchaseState: 'PURCHASED' },
  productLineItem: [{ productId, productOfferDetails: { quantity: 1, consumptionState } }],
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  obfuscatedExternalAccountId: BINDING,
  purchaseCompletionTime: '2026-12-01T00:00:00.000Z',
  orderId: ORDER,
});
const activate = (purchaseToken = TOKEN) => ({
  v: 1,
  kind: 'activate',
  proof: { platform: 'android', purchaseToken },
});
const recheck = (reference = TOKEN) => ({
  v: 1,
  kind: 'recheck',
  lookup: { platform: 'android', environment: 'production', reference },
});

type Stored = { status: number; body?: unknown };
type Bindings = Record<string, string | undefined>;
let mf: Miniflare | undefined, base: string, script: string, sequence: number;
let purchases: Map<string, Stored>, order: Stored;
let reads: { purchase: string[]; order: number; apple: number; other: number };
const defaults = (): Bindings => ({
  PASS_VERIFICATION_ENABLED: '1',
  PASS_VERIFICATION_SECRET: passSecret,
  SERVICE_ENABLED: '0',
  ONLINE_ENABLED: '0',
  ONLINE_ENVIRONMENT: 'test',
  APPLE_IAP_APP_ID: '1234567890',
  PLAY_BILLING_SERVICE_ACCOUNT_JSON: JSON.stringify({
    client_email: 'fake-pass@example.iam.gserviceaccount.com',
    private_key: billingKey,
  }),
});
/** Every service switch on, so that a pass request would meet the other routes' checks. */
const everythingOn = (): Bindings => ({
  ...defaults(),
  SIGNING_SECRET: signingSecret,
  SERVICE_ENABLED: '1',
  ONLINE_ENABLED: '1',
  ONLINE_CLUB_ORIGINS: 'https://club.test',
  CLUB_VERIFICATION_SECRET: clubSecret,
  ONLINE_ERASURE_SECRET: erasureSecret,
});
async function start(bindings: Bindings = defaults(), rateLimit = 1) {
  await mf?.dispose();
  mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: 'pass-test',
          script,
          modules: true,
          compatibilityDate: '2026-11-01',
          bindings: Object.fromEntries(
            Object.entries(bindings).filter((entry): entry is [string, string] => !!entry[1]),
          ),
          durableObjects: {
            ROOMS: { className: 'SignalingRoom', useSQLite: true },
            ADMISSION: { className: 'Admission', useSQLite: true },
            DIRECTORY: { className: 'PublicDirectory', useSQLite: true },
            ONLINE: { className: 'OnlineLedger', useSQLite: true },
          },
          ratelimits: {
            EDGE_RATE: { namespace_id: 'pass-tests', simple: { limit: rateLimit, period: 60 } },
          },
          outboundService: async (request) => {
            const url = new URL(request.url);
            if (url.href === 'https://oauth2.googleapis.com/token')
              return MiniflareResponse.json({ access_token: 'fake-access', expires_in: 3600 });
            if (url.origin === 'https://androidpublisher.googleapis.com') {
              assert.equal(request.headers.get('Authorization'), 'Bearer fake-access');
              if (url.pathname.startsWith(STORE)) {
                const token = decodeURIComponent(url.pathname.slice(STORE.length));
                reads.purchase.push(token);
                const stored = purchases.get(token) ?? { status: 404 };
                return stored.body === undefined
                  ? new MiniflareResponse('', { status: stored.status })
                  : MiniflareResponse.json(stored.body, { status: stored.status });
              }
              if (url.pathname.startsWith(ORDERS)) {
                reads.order++;
                return order.body === undefined
                  ? new MiniflareResponse('', { status: order.status })
                  : MiniflareResponse.json(order.body, { status: order.status });
              }
            }
            if (url.hostname.startsWith('api.storekit')) reads.apple++;
            else reads.other++;
            return new MiniflareResponse('', { status: 503 });
          },
        },
      ],
      unsafeInspectDurableObjects: true,
    }),
  );
  base = (await mf.ready).origin;
}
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
  sequence = 0;
  purchases = new Map([[TOKEN, { status: 200, body: passPurchase() }]]);
  order = { status: 200, body: { state: 'PROCESSED' } };
  reads = { purchase: [], order: 0, apple: 0, other: 0 };
  await start();
});
afterEach(async () => {
  await mf?.dispose();
  mf = undefined;
});

function pass(
  body: unknown,
  {
    method = 'POST',
    path = PASS_PATH,
    authorization = `Bearer ${passSecret}`,
    headers = {},
    raw,
  }: {
    method?: string;
    path?: string;
    authorization?: string | null;
    headers?: Record<string, string>;
    raw?: string;
  } = {},
) {
  const send = method !== 'GET' && method !== 'OPTIONS';
  return fetch(base + path, {
    method,
    headers: {
      ...(send ? { 'Content-Type': 'application/json' } : {}),
      ...(authorization === null ? {} : { Authorization: authorization }),
      ...headers,
    },
    ...(send ? { body: raw ?? JSON.stringify(body) } : {}),
  });
}
async function answer(
  response: Response,
  status: number,
  error?: string,
  cors = false,
): Promise<Record<string, unknown>> {
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(response.status, status, JSON.stringify(body));
  if (error !== undefined) assert.deepEqual(body, { error });
  if (!cors) assert.equal(response.headers.get('access-control-allow-origin'), null);
  return body;
}
async function storage() {
  return mf!.unsafeGetDurableObjectStorage('pass-test', 'OnlineLedger', {
    name: 'clubhouse-ledger-v1:test',
  });
}
/** Constructs the ledger (and its tables) without charging anything. */
async function ledgerReady() {
  const namespace = await mf!.getDurableObjectNamespace('ONLINE', 'pass-test');
  const response = await namespace
    .get(namespace.idFromName('clubhouse-ledger-v1:test'))
    .fetch('https://internal/pass-budget', { method: 'POST', body: '{"kind":"toString"}' });
  assert.equal(response.status, 400);
}
async function budgetRows() {
  const before = new Date().toISOString().slice(0, 10);
  await ledgerReady();
  const rows = (await (
    await storage()
  ).exec('SELECT day,kind,reads FROM store_pass_budget ORDER BY kind')) as Array<{
    day: string;
    kind: string;
    reads: number;
  }>;
  const after = new Date().toISOString().slice(0, 10);
  // Rows of any other day are the future day setBudget seeds.
  const counted = rows.filter((row) => row.day === before || row.day === after);
  return Object.fromEntries(counted.map((row) => [row.kind, row.reads]));
}
async function setBudget(kind: string, value: number) {
  await ledgerReady();
  // Today and tomorrow: the budget deletes only earlier days, so a run across 00:00 UTC keeps one.
  for (const at of [Date.now(), Date.now() + 86400000])
    await (
      await storage()
    ).exec(
      'INSERT INTO store_pass_budget VALUES(?,?,?) ON CONFLICT(day,kind) DO UPDATE SET reads=excluded.reads',
      new Date(at).toISOString().slice(0, 10),
      kind,
      value,
    );
}
const noProviderCalls = () =>
  assert.deepEqual(reads, { purchase: [], order: 0, apple: 0, other: 0 });
async function client(path: string, method = 'GET', body?: unknown, token?: string) {
  return fetch(base + path, {
    method,
    headers: {
      Origin: 'https://localhost',
      'CF-Connecting-IP': `203.0.113.${(++sequence % 250) + 1}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe('pass verification route', { timeout: 180000 }, () => {
  it('answers with the service, online and signing secret all off, and ignores the edge rate limit', async () => {
    for (let i = 0; i < 3; i++) {
      const body = await answer(await pass(activate()), 200);
      assert.deepEqual(Object.keys(body), KEYS);
      assert.equal(body.state, 'purchased');
      assert.equal(body.binding, BINDING.toUpperCase());
    }
    assert.deepEqual(reads.purchase, [TOKEN, TOKEN, TOKEN]);
  });
  for (const [name, off] of [
    ['SERVICE_ENABLED off', { SERVICE_ENABLED: '0' }],
    ['ONLINE_ENABLED off', { ONLINE_ENABLED: '0' }],
    ['no SIGNING_SECRET', { SIGNING_SECRET: undefined }],
  ] as const)
    it(`answers with ${name} while everything else is on`, async () => {
      await start({ ...everythingOn(), ...off });
      const body = await answer(await pass(activate()), 200);
      assert.deepEqual(Object.keys(body), KEYS);
    });
  it('is neither counted nor refused by the edge rate limit', async () => {
    const ip = { 'CF-Connecting-IP': '203.0.113.9' };
    const room = `/v1/rooms/${'0'.repeat(32)}`;
    const headers = { ...ip, Origin: 'https://localhost' };
    const minute = () => Math.floor(Date.now() / 60000);
    // The limiter's window is wall-clock aligned: retry with a fresh limiter if a minute boundary falls inside.
    for (let attempt = 0; attempt < 3; attempt++) {
      await start(everythingOn(), 1);
      const window = minute();
      for (let i = 0; i < 3; i++) await answer(await pass(activate(), { headers: ip }), 200);
      // Limit 1 per address: had the pass calls been counted, the first room call would be refused.
      const first = await fetch(base + room, { method: 'DELETE', headers });
      const second = await fetch(base + room, { method: 'DELETE', headers });
      if (minute() !== window) continue;
      await answer(first, 401, 'credential', true);
      await answer(second, 429, 'rate', true);
      await answer(await pass(activate(), { headers: ip }), 200);
      return;
    }
    assert.fail('every try straddled a rate-limit window boundary');
  });
  for (const [name, change] of [
    ['the flag is 0', { PASS_VERIFICATION_ENABLED: '0' }],
    ['the flag is absent', { PASS_VERIFICATION_ENABLED: undefined }],
    ['the flag is true', { PASS_VERIFICATION_ENABLED: 'true' }],
    ['the secret is absent', { PASS_VERIFICATION_SECRET: undefined }],
    ['the secret has 31 characters', { PASS_VERIFICATION_SECRET: passSecret.slice(0, 31) }],
    ['the secret has a space', { PASS_VERIFICATION_SECRET: `${passSecret.slice(0, 40)} x` }],
    ['the secret equals SIGNING_SECRET', { PASS_VERIFICATION_SECRET: signingSecret }],
    ['the secret equals CLUB_VERIFICATION_SECRET', { PASS_VERIFICATION_SECRET: clubSecret }],
    ['the secret equals ONLINE_ERASURE_SECRET', { PASS_VERIFICATION_SECRET: erasureSecret }],
  ] as const)
    it(`answers 503 disabled and never falls through when ${name}`, async () => {
      const bindings: Bindings = { ...everythingOn(), ...change };
      await start(bindings);
      const secret = bindings.PASS_VERIFICATION_SECRET;
      await answer(
        await pass(activate(), { authorization: secret ? `Bearer ${secret}` : null }),
        503,
        'disabled',
      );
      await answer(
        await pass(activate(), { headers: { Origin: 'https://localhost' } }),
        503,
        'disabled',
      );
      await answer(await pass(undefined, { method: 'GET' }), 503, 'disabled');
      await answer(await pass(undefined, { method: 'OPTIONS' }), 503, 'disabled');
      const health = (await (await fetch(`${base}/health`)).json()) as Record<string, unknown>;
      assert.equal(health.passVerificationEnabled, false);
      noProviderCalls();
    });
  it('refuses any Origin with 403 and no CORS headers, even an allow-listed one', async () => {
    for (const origin of ['https://localhost', 'capacitor://localhost', 'https://club.test'])
      for (const method of ['POST', 'OPTIONS']) {
        const response = await pass(activate(), { method, headers: { Origin: origin } });
        await answer(response, 403, 'origin');
        assert.equal(response.headers.get('access-control-allow-methods'), null);
        assert.equal(response.headers.get('vary'), null);
      }
    noProviderCalls();
  });
  it('refuses the wrong method, a query string, a wrong credential and a malformed body', async () => {
    for (const method of ['GET', 'PUT', 'DELETE', 'OPTIONS'])
      await answer(await pass(activate(), { method }), 405, 'method');
    await answer(await pass(activate(), { path: `${PASS_PATH}?x=1` }), 400, 'query');
    for (const authorization of [
      null,
      '',
      'Bearer ',
      `Bearer ${passSecret.slice(0, 31)}`,
      `Bearer ${passSecret.slice(0, 63)}0`,
      `Bearer ${passSecret}0`,
      `bearer ${passSecret}`,
      `Basic ${passSecret}`,
      `Bearer ${signingSecret}`,
    ])
      await answer(await pass(activate(), { authorization }), 401, 'credential');
    await answer(
      await pass(activate(), { headers: { 'Content-Type': 'text/plain' } }),
      400,
      'body',
    );
    for (const raw of [
      '{',
      '',
      'null',
      `{"v":1,"kind":"activate","proof":{"platform":"android","purchaseToken":"${'a'.repeat(33950)}"}}`,
    ])
      await answer(await pass(undefined, { raw }), 400, 'body');
    for (const body of [
      { ...activate(), extra: true },
      { ...activate(), v: 2 },
      { ...activate(), kind: 'unknown' },
      { v: 1, kind: 'recheck', proof: activate().proof },
      { v: 1, kind: 'activate', lookup: recheck().lookup },
      { v: 1, kind: 'preconsume', proof: { platform: 'ios', signedTransaction: 'a.b.c' } },
      { v: 1, kind: 'recheck', lookup: { platform: 'ios', environment: 'test', reference: 'x1' } },
      { purchased: true },
      activate('..'),
      activate('.'),
      recheck('..'),
    ])
      await answer(await pass(body), 400, 'body');
    noProviderCalls();
    assert.deepEqual(await budgetRows(), {});
  });
  it('maps store answers to 200, 400, 404, 429 and 503', async () => {
    const ok = await answer(await pass(recheck()), 200);
    assert.deepEqual(Object.keys(ok), KEYS);
    assert.deepEqual(
      { ...ok, id: undefined },
      {
        id: undefined,
        platform: 'android',
        environment: 'production',
        productId: 'club_pass_12m',
        reference: TOKEN,
        orderId: ORDER,
        binding: BINDING.toUpperCase(),
        purchasedAt: '2026-12-01T00:00:00.000Z',
        acknowledged: true,
        state: 'purchased',
      },
    );
    assert.match(String(ok.id), /^[0-9a-f]{32}$/);
    purchases.set('fake-remove-ads', {
      status: 200,
      body: passPurchase(undefined, 'remove_ads'),
    });
    await answer(await pass(activate('fake-remove-ads')), 400, 'purchase-invalid');
    await answer(await pass(activate('fake-unknown-token')), 404, 'purchase-not-found');
    purchases.set('fake-gone', { status: 410 });
    await answer(await pass(activate('fake-gone')), 404, 'purchase-not-found');
    for (const status of [400, 401, 403, 429, 500, 503]) {
      purchases.set(`fake-status-${status}`, { status });
      await answer(await pass(activate(`fake-status-${status}`)), 503, 'purchase-unavailable');
    }
    await setBudget('activate', PASS_BUDGET.activate);
    const before = reads.purchase.length;
    await answer(await pass(activate()), 429, 'budget');
    assert.equal(reads.purchase.length, before);
  });
  it('reads the order for a consumed purchase and spends two units for it', async () => {
    purchases.set(TOKEN, { status: 200, body: passPurchase('CONSUMPTION_STATE_CONSUMED') });
    order = { status: 200, body: { state: 'REFUNDED' } };
    const body = await answer(await pass(activate()), 200);
    assert.equal(body.state, 'refunded');
    assert.deepEqual(Object.keys(body), KEYS);
    assert.equal(reads.order, 1);
    assert.deepEqual(await budgetRows(), { activate: 2 });
    order = { status: 503 };
    await answer(await pass(recheck()), 503, 'purchase-unavailable');
    assert.equal(reads.order, 2);
    assert.deepEqual(await budgetRows(), { activate: 2, recheck: 2 });
    purchases.set(TOKEN, { status: 200, body: passPurchase() });
    await answer(await pass(recheck()), 200);
    assert.equal(reads.order, 2);
    assert.deepEqual(await budgetRows(), { activate: 2, recheck: 3 });
  });
  it('returns the order id over HTTP in every state, and null when it is not a plain id', async () => {
    const withState = (purchaseState: string, orderId: unknown) => ({
      ...passPurchase(),
      purchaseStateContext: { purchaseState },
      orderId,
    });
    for (const [body, state, expected] of [
      [withState('PURCHASED', ORDER), 'purchased', ORDER],
      [withState('CANCELLED', ORDER), 'refunded', ORDER],
      [withState('PENDING', ORDER), 'pending', ORDER],
      [withState('PENDING', undefined), 'pending', null],
      [withState('PURCHASED', '..'), 'purchased', null],
      [withState('PURCHASED', 'GPA/0000'), 'purchased', null],
    ] as const) {
      purchases.set(TOKEN, { status: 200, body });
      const answered = await answer(await pass(activate()), 200);
      assert.deepEqual(Object.keys(answered), KEYS);
      assert.equal(answered.state, state);
      assert.equal(answered.orderId, expected);
    }
    assert.equal(reads.order, 0);
    purchases.set(TOKEN, { status: 200, body: passPurchase('CONSUMPTION_STATE_CONSUMED') });
    order = { status: 200, body: { state: 'REFUNDED' } };
    const refunded = await answer(await pass(activate()), 200);
    assert.equal(refunded.state, 'refunded');
    assert.equal(refunded.orderId, ORDER);
    assert.equal(reads.order, 1);
  });
  it('refuses the order read when only one unit is left, after spending it on the purchase', async () => {
    purchases.set(TOKEN, { status: 200, body: passPurchase('CONSUMPTION_STATE_CONSUMED') });
    await setBudget('activate', PASS_BUDGET.activate - 1);
    await answer(await pass(activate()), 429, 'budget');
    assert.deepEqual(reads.purchase, [TOKEN]);
    assert.equal(reads.order, 0);
    assert.deepEqual(await budgetRows(), { activate: PASS_BUDGET.activate });
  });
  it('keeps each kind budget separate', async () => {
    await setBudget('recover', PASS_BUDGET.recover);
    await answer(await pass({ ...activate(), kind: 'recover' }), 429, 'budget');
    noProviderCalls();
    await answer(await pass(activate()), 200);
    await answer(await pass({ ...activate(), kind: 'preconsume' }), 200);
    await answer(await pass(recheck()), 200);
    assert.deepEqual(await budgetRows(), {
      activate: 1,
      preconsume: 1,
      recheck: 1,
      recover: PASS_BUDGET.recover,
    });
  });
  it('keeps the pass budget and the remove_ads budget apart', async () => {
    await start(everythingOn(), 1000);
    purchases.set(ADS_TOKEN, { status: 200, body: passPurchase(undefined, 'remove_ads') });
    const account = async () =>
      (await answer(
        await client('/v2/online/account', 'POST', {
          installationKey: randomBytes(32).toString('hex'),
          timeZone: 'Asia/Tokyo',
        }),
        200,
        undefined,
        true,
      )) as { accountToken: string };
    const removeAds = (token: string) =>
      client(
        '/v2/online/purchases/verify',
        'POST',
        { platform: 'android', purchaseToken: ADS_TOKEN },
        token,
      );
    const today = new Date().toISOString().slice(0, 10);
    for (const kind of Object.keys(PASS_BUDGET))
      await setBudget(kind, PASS_BUDGET[kind as keyof typeof PASS_BUDGET]);
    await answer(await pass(activate()), 429, 'budget');
    const first = await removeAds((await account()).accountToken);
    assert.equal(first.status, 200, await first.text());
    const db = await storage();
    assert.deepEqual(
      [...(await db.exec('SELECT day,attempts FROM online_purchase_budget'))].map((row) => ({
        ...row,
      })),
      [{ day: today, attempts: 1 }],
    );
    await db.exec('DELETE FROM store_pass_budget');
    await db.exec('UPDATE online_purchase_budget SET attempts=3000');
    const limited = await removeAds((await account()).accountToken);
    assert.equal(limited.status, 429, await limited.text());
    await answer(await pass(activate()), 200);
    assert.deepEqual(await budgetRows(), { activate: 1 });
    assert.deepEqual(
      [...(await db.exec('SELECT attempts FROM online_purchase_budget'))].map((row) => ({
        ...row,
      })),
      [{ attempts: 3000 }],
    );
  });
  it('answers 503 for a broken provider configuration and spends nothing', async () => {
    for (const config of [
      undefined,
      '{',
      JSON.stringify({ client_email: 'x', private_key: 'y' }),
    ]) {
      await start({ ...defaults(), PLAY_BILLING_SERVICE_ACCOUNT_JSON: config });
      await answer(await pass(activate()), 503, 'purchase-unavailable');
      await answer(await pass(recheck()), 503, 'purchase-unavailable');
      noProviderCalls();
      assert.deepEqual(await budgetRows(), {});
    }
  });
  it('rejects a forged Apple transaction with the real verifier before any read', async () => {
    const payload = Buffer.from(
      JSON.stringify({
        bundleId: 'com.pixapps.simplegames',
        productId: 'club_pass_12m',
        type: 'Non-Renewing Subscription',
        environment: 'Sandbox',
        transactionId: '2000000000000001',
        originalTransactionId: '2000000000000001',
      }),
    ).toString('base64url');
    const forged =
      Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [] })).toString('base64url') +
      '.' +
      payload +
      '.ZmFrZQ';
    await answer(
      await pass({ v: 1, kind: 'activate', proof: { platform: 'ios', signedTransaction: forged } }),
      400,
      'purchase-invalid',
    );
    noProviderCalls();
    assert.deepEqual(await budgetRows(), {});
  });
  it('stores nothing about the pass except the per-day, per-kind counter', async () => {
    purchases.set(TOKEN, { status: 200, body: passPurchase('CONSUMPTION_STATE_CONSUMED') });
    order = { status: 200, body: { state: 'REFUNDED' } };
    const ids: unknown[] = [];
    ids.push((await answer(await pass(activate()), 200)).id);
    ids.push((await answer(await pass(recheck()), 200)).id);
    await answer(await pass(activate('fake-unknown-token')), 404, 'purchase-not-found');
    await ledgerReady();
    const db = await storage();
    const tables = (await db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'",
    )) as Array<{ name: string }>;
    assert(tables.some((table) => table.name === 'store_pass_budget'));
    for (const { name } of tables) {
      const rows = [...(await db.exec(`SELECT * FROM "${name}"`))];
      if (name === 'store_pass_budget') {
        assert.deepEqual(
          rows.map((row) => Object.keys(row)),
          rows.map(() => ['day', 'kind', 'reads']),
        );
        continue;
      }
      assert.deepEqual(rows, [], name);
    }
    const dump = JSON.stringify(await db.exec('SELECT * FROM store_pass_budget'));
    for (const secret of [TOKEN, ORDER, BINDING, BINDING.toUpperCase(), 'fake-unknown', ...ids])
      assert(!dump.includes(String(secret)));
    assert.deepEqual(await budgetRows(), { activate: 3, recheck: 2 });
  });
  it('reports the configuration on /health as a boolean only', async () => {
    const health = (await (await fetch(`${base}/health`)).json()) as Record<string, unknown>;
    assert.equal(health.passVerificationEnabled, true);
    assert(!JSON.stringify(health).includes(passSecret));
    await start({ ...defaults(), PASS_VERIFICATION_ENABLED: '0' });
    assert.equal(
      ((await (await fetch(`${base}/health`)).json()) as Record<string, unknown>)
        .passVerificationEnabled,
      false,
    );
  });
});
