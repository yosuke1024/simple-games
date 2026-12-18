import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { Environment } from '@apple/app-store-server-library/dist/models/Environment';
import type { JWSTransactionDecodedPayload } from '@apple/app-store-server-library/dist/models/JWSTransactionDecodedPayload';
import {
  CLUB_PASS,
  PassBudgetExhausted,
  passRequest,
  verifyPass,
  type PassRequest,
  type StoreRead,
} from '../src/passVerification.ts';
import {
  appleEnvironments,
  decodeAppleTransaction,
  PURCHASE,
  REMOVE_ADS,
  type AppleDecoder,
} from '../src/purchaseVerification.ts';
import { digestId } from '../src/onlineMembership.ts';
import { json, type Env } from '../src/env.ts';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const now = Date.UTC(2026, 11, 5);
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const serviceAccount = (email: string) =>
  JSON.stringify({
    client_email: email,
    private_key: rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  });
const env = {
  APPLE_IAP_KEY_ID: 'AAAAAAAAAA',
  APPLE_IAP_ISSUER_ID: '11111111-1111-1111-1111-111111111111',
  APPLE_IAP_APP_ID: '1234567890',
  APPLE_IAP_PRIVATE_KEY: ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  PLAY_BILLING_SERVICE_ACCOUNT_JSON: serviceAccount('fake-pass@example.iam.gserviceaccount.com'),
} as Env;
const GOOGLE = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PURCHASE.app}`;
const TOKEN = 'fake-pass-token-1';
const ORDER = 'FAKE.0000-0000-0000-00001';
const TRANSACTION = '2000000000000001';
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

type Route = () => Response | Promise<Response>;
/** Routes store reads by URL; `log` interleaves charges and store reads in call order. */
function store(routes: { purchase?: Route; order?: Route; apple?: Route; oauth?: Route } = {}) {
  const log: string[] = [];
  const urls: string[] = [];
  const auth: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === 'https://oauth2.googleapis.com/token')
      return routes.oauth
        ? routes.oauth()
        : Response.json({ access_token: 'fake-oauth', expires_in: 3600 });
    urls.push(url);
    auth.push((init!.headers as Record<string, string>).Authorization!);
    if (url.startsWith(`${GOOGLE}/purchases/productsv2/tokens/`)) {
      log.push('purchase');
      return routes.purchase ? routes.purchase() : new Response('', { status: 500 });
    }
    if (url.startsWith(`${GOOGLE}/orders/`)) {
      log.push('order');
      return routes.order ? routes.order() : new Response('', { status: 500 });
    }
    if (url.includes('/inApps/v1/transactions/')) {
      log.push('apple');
      return routes.apple ? routes.apple() : new Response('', { status: 500 });
    }
    throw new Error('unexpected request');
  };
  const charge = async (read: StoreRead) => {
    log.push(read);
  };
  return { log, urls, auth, charge };
}
const offer = (patch: Record<string, unknown> = {}) => ({
  quantity: 1,
  refundableQuantity: 1,
  consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
  ...patch,
});
const purchase = (
  patch: Record<string, unknown> = {},
  offerPatch: Record<string, unknown> = {},
): Record<string, unknown> => ({
  purchaseStateContext: { purchaseState: 'PURCHASED' },
  productLineItem: [{ productId: CLUB_PASS.productId, productOfferDetails: offer(offerPatch) }],
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  obfuscatedExternalAccountId: BINDING,
  orderId: ORDER,
  purchaseCompletionTime: '2026-12-01T01:02:03.456Z',
  ...patch,
});
const consumed = (patch: Record<string, unknown> = {}) =>
  purchase(patch, { consumptionState: 'CONSUMPTION_STATE_CONSUMED' });
const androidRequest = (kind: 'activate' | 'recover' | 'preconsume' = 'activate'): PassRequest =>
  kind === 'preconsume'
    ? { v: 1, kind, proof: { platform: 'android', purchaseToken: TOKEN } }
    : { v: 1, kind, proof: { platform: 'android', purchaseToken: TOKEN } };
const iosRequest: PassRequest = {
  v: 1,
  kind: 'activate',
  proof: { platform: 'ios', signedTransaction: 'client' },
};
const transaction = (patch: Partial<JWSTransactionDecodedPayload> = {}) =>
  ({
    originalTransactionId: TRANSACTION,
    transactionId: TRANSACTION,
    bundleId: PURCHASE.app,
    productId: CLUB_PASS.productId,
    type: 'Non-Renewing Subscription',
    environment: Environment.PRODUCTION,
    inAppOwnershipType: 'PURCHASED',
    purchaseDate: Date.UTC(2026, 11, 1, 1, 2, 3, 456),
    appAccountToken: BINDING,
    ...patch,
  }) as JWSTransactionDecodedPayload;
function decoder(
  client: JWSTransactionDecodedPayload,
  server: JWSTransactionDecodedPayload = client,
) {
  const products: unknown[] = [];
  const decode: AppleDecoder = async (jws, _env, product) => {
    products.push(product);
    return jws === 'client' ? client : server;
  };
  return { decode, products };
}
const appleServer = () => Response.json({ signedTransactionInfo: 'server' });
const code = (name: string) => (error: unknown) =>
  error instanceof Error && (error as { code?: string }).code === name;

describe('pass verification: Android', () => {
  it('accepts the weekly pass from Play, and binds its digest to the exact product', async () => {
    const productId = 'club_pass_7d';
    const s = store({
      purchase: () =>
        Response.json(purchase({ productLineItem: [{ productId, productOfferDetails: offer() }] })),
    });
    const actual = await verifyPass(androidRequest(), env, { charge: s.charge, now });
    assert.equal(actual.productId, productId);
    assert.equal(
      actual.id,
      await digestId(`sg-purchase-v1|android|production|${PURCHASE.app}|${productId}|${TOKEN}`),
    );
  });
  it('accepts the short pass from Play, and binds its digest to the exact product', async () => {
    const productId = 'club_pass_30d';
    const s = store({
      purchase: () =>
        Response.json(purchase({ productLineItem: [{ productId, productOfferDetails: offer() }] })),
    });
    const actual = await verifyPass(androidRequest(), env, { charge: s.charge, now });
    assert.equal(actual.productId, productId);
    assert.equal(
      actual.id,
      await digestId(`sg-purchase-v1|android|production|${PURCHASE.app}|${productId}|${TOKEN}`),
    );
  });
  it('answers an unconsumed purchase as purchased without reading the order', async () => {
    const s = store({ purchase: () => Response.json(purchase()) });
    const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
    assert.deepEqual(Object.keys(answer), KEYS);
    assert.deepEqual(answer, {
      id: await digestId(
        `sg-purchase-v1|android|production|${PURCHASE.app}|club_pass_12m|${TOKEN}`,
      ),
      platform: 'android',
      environment: 'production',
      productId: 'club_pass_12m',
      reference: TOKEN,
      orderId: ORDER,
      binding: BINDING.toUpperCase(),
      purchasedAt: '2026-12-01T01:02:03.456Z',
      acknowledged: true,
      state: 'purchased',
    });
    assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    assert.deepEqual(s.urls, [`${GOOGLE}/purchases/productsv2/tokens/${TOKEN}`]);
    assert.deepEqual(s.auth, ['Bearer fake-oauth']);
    assert.notEqual(
      answer.id,
      await digestId(`sg-purchase-v1|android|production|${PURCHASE.app}|remove_ads|${TOKEN}`),
    );
  });
  it('reads acknowledgement, binding and completion time as the store reports them', async () => {
    for (const [patch, expected] of [
      [{ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING' }, { acknowledged: false }],
      [{ acknowledgementState: undefined }, { acknowledged: false }],
      [{ obfuscatedExternalAccountId: undefined }, { binding: null }],
      [{ obfuscatedExternalAccountId: 'not-a-uuid' }, { binding: null }],
      [{ purchaseCompletionTime: undefined }, { purchasedAt: null }],
    ] as const) {
      store({ purchase: () => Response.json(purchase(patch)) });
      const answer = await verifyPass(androidRequest(), env, { charge: async () => {}, now });
      for (const [key, value] of Object.entries(expected))
        assert.equal(answer[key as keyof typeof answer], value);
    }
    store({ purchase: () => Response.json(purchase({ purchaseCompletionTime: 'yesterday' })) });
    await assert.rejects(
      verifyPass(androidRequest(), env, { charge: async () => {}, now }),
      code('purchase-unavailable'),
    );
  });
  it('reads the order of a consumed purchase as a second charged read; only REFUNDED is refunded', async () => {
    const s = store({
      purchase: () => Response.json(consumed()),
      order: () => Response.json({ orderId: ORDER, state: 'REFUNDED' }),
    });
    const refunded = await verifyPass(androidRequest(), env, { charge: s.charge, now });
    assert.equal(refunded.state, 'refunded');
    assert.deepEqual(s.log, ['google-purchase', 'purchase', 'google-order', 'order']);
    assert.equal(s.urls[1], `${GOOGLE}/orders/${ORDER}`);
    assert.equal(s.auth[1], 'Bearer fake-oauth');
    for (const state of ['PROCESSED', 'PENDING_REFUND', 'PARTIALLY_REFUNDED']) {
      store({
        purchase: () => Response.json(consumed()),
        order: () => Response.json({ state }),
      });
      assert.equal(
        (await verifyPass(androidRequest(), env, { charge: async () => {}, now })).state,
        'purchased',
      );
    }
  });
  it('treats undecidable order states and failed order reads as temporary', async () => {
    const orders: Route[] = [
      ...['CANCELED', 'PENDING', 'STATE_UNSPECIFIED', 'SOMETHING_NEW'].map(
        (state) => () => Response.json({ state }),
      ),
      () => Response.json({ orderId: ORDER }),
      () => new Response('', { status: 404 }),
      () => new Response('', { status: 410 }),
      () => new Response('', { status: 503 }),
      () => new Response('not json'),
      () => Response.json([]),
    ];
    for (const order of orders) {
      const s = store({ purchase: () => Response.json(consumed()), order });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: s.charge, now }),
        code('purchase-unavailable'),
      );
      assert.deepEqual(s.log, ['google-purchase', 'purchase', 'google-order', 'order']);
    }
  });
  it('never answers purchased for a consumed purchase without an order id', async () => {
    for (const orderId of [undefined, '', 'has space', 7, '.', '..']) {
      const s = store({ purchase: () => Response.json(consumed({ orderId })) });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: s.charge, now }),
        code('purchase-unavailable'),
      );
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
  });
  it('answers CANCELLED as refunded and PENDING as pending without reading the order', async () => {
    for (const offerPatch of [{}, { consumptionState: 'CONSUMPTION_STATE_CONSUMED' }]) {
      const s = store({
        purchase: () =>
          Response.json(
            purchase({ purchaseStateContext: { purchaseState: 'CANCELLED' } }, offerPatch),
          ),
      });
      const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
      assert.equal(answer.state, 'refunded');
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
    for (const offerPatch of [{}, { consumptionState: 'CONSUMPTION_STATE_CONSUMED' }]) {
      const s = store({
        purchase: () =>
          Response.json(
            purchase(
              {
                purchaseStateContext: { purchaseState: 'PENDING' },
                orderId: undefined,
                purchaseCompletionTime: undefined,
              },
              offerPatch,
            ),
          ),
      });
      const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
      assert.equal(answer.state, 'pending');
      assert.equal(answer.purchasedAt, null);
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
  });
  it('requires quantity 1, absent meaning 1', async () => {
    const s = store({ purchase: () => Response.json(purchase({}, { quantity: undefined })) });
    assert.equal(
      (await verifyPass(androidRequest(), env, { charge: s.charge, now })).state,
      'purchased',
    );
    for (const quantity of [2, 0, '1', null])
      for (const state of ['PURCHASED', 'CANCELLED', 'PENDING']) {
        store({
          purchase: () =>
            Response.json(
              purchase({ purchaseStateContext: { purchaseState: state } }, { quantity }),
            ),
        });
        await assert.rejects(
          verifyPass(androidRequest(), env, { charge: async () => {}, now }),
          code('purchase-unavailable'),
        );
      }
  });
  it('rejects unknown purchase or consumption states as temporary', async () => {
    for (const [patch, offerPatch] of [
      [{ purchaseStateContext: { purchaseState: 'PURCHASE_STATE_UNSPECIFIED' } }, {}],
      [{}, { consumptionState: 'CONSUMPTION_STATE_UNSPECIFIED' }],
      [{}, { consumptionState: undefined }],
    ] as const) {
      store({ purchase: () => Response.json(purchase(patch, offerPatch)) });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: async () => {}, now }),
        code('purchase-unavailable'),
      );
    }
    store({
      purchase: () =>
        Response.json({ ...purchase(), productLineItem: [{ productId: CLUB_PASS.productId }] }),
    });
    await assert.rejects(
      verifyPass(androidRequest(), env, { charge: async () => {}, now }),
      code('purchase-unavailable'),
    );
  });
  it('verifies Play test purchases and labels them test whatever ALLOW_TEST_PURCHASES says', async () => {
    for (const allowance of [undefined, '0', '1']) {
      store({
        purchase: () => Response.json(purchase({ testPurchaseContext: { fopType: 'TEST' } })),
      });
      const answer = await verifyPass(
        androidRequest(),
        { ...env, ALLOW_TEST_PURCHASES: allowance },
        { charge: async () => {}, now },
      );
      assert.equal(answer.environment, 'test');
      assert.equal(
        answer.id,
        await digestId(`sg-purchase-v1|android|test|${PURCHASE.app}|club_pass_12m|${TOKEN}`),
      );
    }
  });
  it('distinguishes "does not exist" (404, 410) from temporary failures', async () => {
    for (const status of [404, 410]) {
      const s = store({ purchase: () => new Response('', { status }) });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: s.charge, now }),
        code('purchase-not-found'),
      );
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
    for (const purchaseRoute of [
      () => new Response('', { status: 400 }),
      () => new Response('', { status: 403 }),
      () => new Response('', { status: 429 }),
      () => new Response('', { status: 503 }),
      () => new Response('', { status: 302, headers: { Location: 'https://example.com/' } }),
      () => {
        throw new TypeError('network');
      },
    ]) {
      store({ purchase: purchaseRoute });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: async () => {}, now }),
        code('purchase-unavailable'),
      );
    }
  });
  it('rejects another product and an environment that does not match a stored lookup', async () => {
    store({
      purchase: () =>
        Response.json({
          ...purchase(),
          productLineItem: [{ productId: 'remove_ads', productOfferDetails: offer() }],
        }),
    });
    await assert.rejects(
      verifyPass(androidRequest(), env, { charge: async () => {}, now }),
      code('purchase-invalid'),
    );
    store({ purchase: () => Response.json(purchase()) });
    await assert.rejects(
      verifyPass(
        {
          v: 1,
          kind: 'recheck',
          lookup: { platform: 'android', environment: 'test', reference: TOKEN },
        },
        env,
        { charge: async () => {}, now },
      ),
      code('purchase-invalid'),
    );
    const s = store({ purchase: () => Response.json(purchase()) });
    const answer = await verifyPass(
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'android', environment: 'production', reference: TOKEN },
      },
      env,
      { charge: s.charge, now },
    );
    assert.equal(answer.state, 'purchased');
    assert.deepEqual(s.urls, [`${GOOGLE}/purchases/productsv2/tokens/${TOKEN}`]);
  });
  it('obtains the provider token before charging: a broken configuration charges nothing', async () => {
    for (const broken of [
      { PLAY_BILLING_SERVICE_ACCOUNT_JSON: undefined },
      { PLAY_BILLING_SERVICE_ACCOUNT_JSON: '{not json' },
    ]) {
      const s = store({ purchase: () => Response.json(purchase()) });
      await assert.rejects(
        verifyPass(androidRequest(), { ...env, ...broken }, { charge: s.charge, now }),
        code('purchase-unavailable'),
      );
      assert.deepEqual(s.log, []);
    }
    const s = store({
      oauth: () => new Response('', { status: 401 }),
      purchase: () => Response.json(purchase()),
    });
    await assert.rejects(
      verifyPass(
        androidRequest(),
        {
          ...env,
          PLAY_BILLING_SERVICE_ACCOUNT_JSON: serviceAccount(
            'fake-other@example.iam.gserviceaccount.com',
          ),
        },
        { charge: s.charge, now },
      ),
      code('purchase-unavailable'),
    );
    assert.deepEqual(s.log, []);
  });
  it('stops before the read when the budget refuses, including the order read', async () => {
    const refuse = async () => {
      throw new PassBudgetExhausted();
    };
    const s = store({ purchase: () => Response.json(purchase()) });
    await assert.rejects(
      verifyPass(androidRequest(), env, { charge: refuse, now }),
      PassBudgetExhausted,
    );
    assert.deepEqual(s.log, []);
    const t = store({
      purchase: () => Response.json(consumed()),
      order: () => Response.json({ state: 'PROCESSED' }),
    });
    await assert.rejects(
      verifyPass(androidRequest(), env, {
        charge: async (read) => {
          t.log.push(read);
          if (read === 'google-order') throw new PassBudgetExhausted();
        },
        now,
      }),
      PassBudgetExhausted,
    );
    assert.deepEqual(t.log, ['google-purchase', 'purchase', 'google-order']);
    store({ purchase: () => Response.json(purchase()) });
    await assert.rejects(
      verifyPass(androidRequest(), env, {
        charge: async () => {
          throw new Error('ledger down');
        },
        now,
      }),
      code('purchase-unavailable'),
    );
  });
  it('verifies the pre-consume check and recovery the same way', async () => {
    for (const kind of ['recover', 'preconsume'] as const) {
      const s = store({ purchase: () => Response.json(purchase()) });
      assert.equal(
        (await verifyPass(androidRequest(kind), env, { charge: s.charge, now })).state,
        'purchased',
      );
    }
  });
});

describe('pass verification: order id', () => {
  const MALFORMED = [undefined, null, 7, '', '.', '..', 'x'.repeat(257), 'GPA/0000', 'has space'];
  const cancelled = (patch: Record<string, unknown> = {}, offerPatch = {}) =>
    purchase({ purchaseStateContext: { purchaseState: 'CANCELLED' }, ...patch }, offerPatch);
  const pending = (patch: Record<string, unknown> = {}, offerPatch = {}) =>
    purchase(
      {
        purchaseStateContext: { purchaseState: 'PENDING' },
        purchaseCompletionTime: undefined,
        ...patch,
      },
      offerPatch,
    );
  it('returns the order id of an unconsumed purchase with one read', async () => {
    const s = store({ purchase: () => Response.json(purchase()) });
    const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
    assert.equal(answer.orderId, ORDER);
    assert.equal(answer.state, 'purchased');
    assert.deepEqual(s.log, ['google-purchase', 'purchase']);
  });
  it('returns the order id of a consumed purchase, the same one the order read used', async () => {
    for (const [orderState, state] of [
      ['PROCESSED', 'purchased'],
      ['REFUNDED', 'refunded'],
    ] as const) {
      const s = store({
        purchase: () => Response.json(consumed()),
        order: () => Response.json({ state: orderState }),
      });
      const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
      assert.equal(answer.orderId, ORDER);
      assert.equal(answer.state, state);
      assert.deepEqual(s.log, ['google-purchase', 'purchase', 'google-order', 'order']);
      assert.equal(s.urls[1], `${GOOGLE}/orders/${ORDER}`);
    }
  });
  it('returns the order id of a CANCELLED purchase without reading the order', async () => {
    for (const offerPatch of [{}, { consumptionState: 'CONSUMPTION_STATE_CONSUMED' }]) {
      const s = store({ purchase: () => Response.json(cancelled({}, offerPatch)) });
      const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
      assert.equal(answer.orderId, ORDER);
      assert.equal(answer.state, 'refunded');
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
  });
  it('answers a PENDING purchase with the order id the store gives, or null without one', async () => {
    for (const [orderId, expected] of [
      [undefined, null],
      [ORDER, ORDER],
    ] as const) {
      const s = store({ purchase: () => Response.json(pending({ orderId })) });
      const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
      assert.equal(answer.orderId, expected);
      assert.equal(answer.state, 'pending');
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
  });
  it('accepts the longest plain order id', async () => {
    const longest = `GPA.${'0'.repeat(252)}`;
    store({ purchase: () => Response.json(purchase({ orderId: longest })) });
    assert.equal(
      (await verifyPass(androidRequest(), env, { charge: async () => {}, now })).orderId,
      longest,
    );
  });
  it('answers null for a missing or malformed order id when the order need not be read', async () => {
    for (const orderId of MALFORMED)
      for (const [body, state] of [
        [purchase({ orderId }), 'purchased'],
        [cancelled({ orderId }), 'refunded'],
        [pending({ orderId }), 'pending'],
      ] as const) {
        const s = store({ purchase: () => Response.json(body) });
        const answer = await verifyPass(androidRequest(), env, { charge: s.charge, now });
        assert.equal(answer.orderId, null, JSON.stringify(orderId));
        assert.equal(answer.state, state);
        assert.deepEqual(s.log, ['google-purchase', 'purchase']);
      }
  });
  it('still refuses a consumed purchase with a missing or malformed order id', async () => {
    for (const orderId of MALFORMED) {
      const s = store({ purchase: () => Response.json(consumed({ orderId })) });
      await assert.rejects(
        verifyPass(androidRequest(), env, { charge: s.charge, now }),
        code('purchase-unavailable'),
      );
      assert.deepEqual(s.log, ['google-purchase', 'purchase']);
    }
  });
  it('answers null on iOS, for a proof and for a recheck lookup', async () => {
    for (const request of [
      iosRequest,
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'production', reference: TRANSACTION },
      } as const,
    ]) {
      store({ apple: appleServer });
      const answer = await verifyPass(request, env, {
        charge: async () => {},
        now,
        decode: decoder(transaction()).decode,
      });
      assert.equal(answer.orderId, null);
      assert.deepEqual(Object.keys(answer), KEYS);
    }
  });
  it('serializes the ten keys in order through the route serializer, Android and iOS', async () => {
    store({ purchase: () => Response.json(purchase()), apple: appleServer });
    for (const answer of [
      await verifyPass(androidRequest(), env, { charge: async () => {}, now }),
      await verifyPass(iosRequest, env, {
        charge: async () => {},
        now,
        decode: decoder(transaction()).decode,
      }),
    ]) {
      const body = (await json(answer).json()) as Record<string, unknown>;
      assert.deepEqual(Object.keys(body), KEYS);
      assert.equal(KEYS.length, 10);
    }
  });
});

describe('pass verification: Apple', () => {
  it('verifies a Sandbox pass as test whatever ALLOW_TEST_PURCHASES says', async () => {
    for (const allowance of [undefined, '0', '1']) {
      const s = store({ apple: appleServer });
      const d = decoder(transaction({ environment: Environment.SANDBOX }));
      const answer = await verifyPass(
        iosRequest,
        { ...env, ALLOW_TEST_PURCHASES: allowance },
        {
          charge: s.charge,
          now,
          decode: d.decode,
        },
      );
      assert.equal(answer.environment, 'test');
      assert.deepEqual(s.urls, [
        `https://api.storekit-sandbox.itunes.apple.com/inApps/v1/transactions/${TRANSACTION}`,
      ]);
      assert.deepEqual(s.log, ['apple-transaction', 'apple']);
      assert.deepEqual(d.products, [CLUB_PASS, CLUB_PASS]);
    }
  });
  it('accepts a weekly pass only when both signed Apple copies agree', async () => {
    const productId = 'club_pass_7d';
    const s = store({ apple: appleServer });
    const actual = await verifyPass(iosRequest, env, {
      charge: s.charge,
      now,
      decode: decoder(transaction({ productId })).decode,
    });
    assert.equal(actual.productId, productId);
    assert.equal(
      actual.id,
      await digestId(`sg-purchase-v1|ios|production|${PURCHASE.app}|${productId}|${TRANSACTION}`),
    );
    await assert.rejects(
      verifyPass(iosRequest, env, {
        charge: s.charge,
        now,
        decode: decoder(transaction({ productId }), transaction()).decode,
      }),
      code('purchase-invalid'),
    );
  });
  it('accepts a short pass only when both signed Apple copies agree', async () => {
    const productId = 'club_pass_30d';
    const s = store({ apple: appleServer });
    const actual = await verifyPass(iosRequest, env, {
      charge: s.charge,
      now,
      decode: decoder(transaction({ productId })).decode,
    });
    assert.equal(actual.productId, productId);
    assert.equal(
      actual.id,
      await digestId(`sg-purchase-v1|ios|production|${PURCHASE.app}|${productId}|${TRANSACTION}`),
    );
    await assert.rejects(
      verifyPass(iosRequest, env, {
        charge: s.charge,
        now,
        decode: decoder(transaction({ productId }), transaction()).decode,
      }),
      code('purchase-invalid'),
    );
  });
  it('answers a production pass from the server copy', async () => {
    const s = store({ apple: appleServer });
    const d = decoder(transaction(), transaction({ originalTransactionId: TRANSACTION }));
    const answer = await verifyPass(iosRequest, env, { charge: s.charge, now, decode: d.decode });
    assert.deepEqual(answer, {
      id: await digestId(
        `sg-purchase-v1|ios|production|${PURCHASE.app}|club_pass_12m|${TRANSACTION}`,
      ),
      platform: 'ios',
      environment: 'production',
      productId: 'club_pass_12m',
      reference: TRANSACTION,
      orderId: null,
      binding: BINDING.toUpperCase(),
      purchasedAt: '2026-12-01T01:02:03.456Z',
      acknowledged: true,
      state: 'purchased',
    });
    assert.deepEqual(Object.keys(answer), KEYS);
    assert.deepEqual(s.urls, [
      `https://api.storekit.itunes.apple.com/inApps/v1/transactions/${TRANSACTION}`,
    ]);
    assert.match(s.auth[0]!, /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  });
  it('returns the binding upper-cased, or null when absent or not a UUID', async () => {
    for (const [appAccountToken, expected] of [
      [BINDING, BINDING.toUpperCase()],
      [BINDING.toUpperCase(), BINDING.toUpperCase()],
      [undefined, null],
      ['not-a-uuid', null],
    ] as const) {
      store({ apple: appleServer });
      const d = decoder(transaction({ appAccountToken }));
      assert.equal(
        (await verifyPass(iosRequest, env, { charge: async () => {}, now, decode: d.decode }))
          .binding,
        expected,
      );
    }
  });
  it('answers a revoked server copy as refunded', async () => {
    for (const patch of [{ revocationDate: now }, { revocationReason: 0 }]) {
      store({ apple: appleServer });
      const d = decoder(transaction(), transaction(patch));
      assert.equal(
        (await verifyPass(iosRequest, env, { charge: async () => {}, now, decode: d.decode }))
          .state,
        'refunded',
      );
    }
  });
  it('distinguishes "does not exist" from temporary failures', async () => {
    for (const apple of [
      () => Response.json({ errorCode: 4040010, errorMessage: 'fake' }, { status: 404 }),
      () => Response.json({ errorCode: 4000006 }, { status: 400 }),
    ]) {
      const s = store({ apple });
      await assert.rejects(
        verifyPass(iosRequest, env, {
          charge: s.charge,
          now,
          decode: decoder(transaction()).decode,
        }),
        code('purchase-not-found'),
      );
      assert.deepEqual(s.log, ['apple-transaction', 'apple']);
    }
    for (const apple of [
      () => new Response('', { status: 404 }),
      () => new Response('<html>', { status: 404 }),
      () => Response.json({ errorCode: 4000006 }, { status: 404 }),
      () => Response.json({ errorCode: 4040010 }, { status: 400 }),
      () => new Response('', { status: 401 }),
      () => Response.json({ errorCode: 4290000 }, { status: 429 }),
      () => Response.json({ errorCode: 5000001 }, { status: 500 }),
      () => Response.json({}),
      () => {
        throw new TypeError('network');
      },
    ]) {
      store({ apple });
      await assert.rejects(
        verifyPass(iosRequest, env, {
          charge: async () => {},
          now,
          decode: decoder(transaction()).decode,
        }),
        code('purchase-unavailable'),
      );
    }
  });
  it('rejects another product, type, app or ownership before any store read', async () => {
    for (const patch of [
      { type: 'Non-Consumable' },
      { productId: 'remove_ads', type: 'Non-Consumable' },
      { productId: 'remove_ads' },
      { bundleId: 'com.example.other' },
      { inAppOwnershipType: 'FAMILY_SHARED' },
      { transactionId: undefined },
      { transactionId: 'abc' },
    ] as Partial<JWSTransactionDecodedPayload>[]) {
      const s = store({ apple: appleServer });
      await assert.rejects(
        verifyPass(iosRequest, env, {
          charge: s.charge,
          now,
          decode: decoder(transaction(patch)).decode,
        }),
        code('purchase-invalid'),
      );
      assert.deepEqual(s.log, []);
    }
  });
  it('rejects a server copy for another transaction, original purchase or environment', async () => {
    for (const patch of [
      { transactionId: '2000000000000002' },
      { originalTransactionId: '2000000000000002' },
      { environment: Environment.SANDBOX },
      { productId: 'remove_ads' },
    ] as Partial<JWSTransactionDecodedPayload>[]) {
      store({ apple: appleServer });
      await assert.rejects(
        verifyPass(iosRequest, env, {
          charge: async () => {},
          now,
          decode: decoder(transaction(), transaction(patch)).decode,
        }),
        code('purchase-invalid'),
      );
    }
  });
  it('keeps the original purchase as id when the proof carries a later transaction id', async () => {
    store({ apple: appleServer });
    const later = transaction({ transactionId: '2000000000000009' });
    const answer = await verifyPass(iosRequest, env, {
      charge: async () => {},
      now,
      decode: decoder(later).decode,
    });
    assert.equal(answer.reference, '2000000000000009');
    assert.equal(
      answer.id,
      await digestId(`sg-purchase-v1|ios|production|${PURCHASE.app}|club_pass_12m|${TRANSACTION}`),
    );
  });
  it('re-checks a stored reference against the host of its environment', async () => {
    const s = store({ apple: appleServer });
    const d = decoder(transaction({ environment: Environment.SANDBOX }));
    const answer = await verifyPass(
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'test', reference: TRANSACTION },
      },
      env,
      { charge: s.charge, now, decode: d.decode },
    );
    assert.equal(answer.environment, 'test');
    assert.deepEqual(s.urls, [
      `https://api.storekit-sandbox.itunes.apple.com/inApps/v1/transactions/${TRANSACTION}`,
    ]);
    assert.deepEqual(d.products, [CLUB_PASS]);
    store({ apple: appleServer });
    await assert.rejects(
      verifyPass(
        {
          v: 1,
          kind: 'recheck',
          lookup: { platform: 'ios', environment: 'production', reference: TRANSACTION },
        },
        env,
        { charge: async () => {}, now, decode: d.decode },
      ),
      code('purchase-invalid'),
    );
  });
  it('rejects a lookup in the wrong environment, which Apple answers 404/4040010, as not found', async () => {
    const s = store({
      apple: () => Response.json({ errorCode: 4040010, errorMessage: 'fake' }, { status: 404 }),
    });
    await assert.rejects(
      verifyPass(
        {
          v: 1,
          kind: 'recheck',
          lookup: { platform: 'ios', environment: 'test', reference: TRANSACTION },
        },
        env,
        { charge: s.charge, now, decode: decoder(transaction()).decode },
      ),
      code('purchase-not-found'),
    );
  });
  it('charges after the provider token and never with a broken Apple configuration or refused budget', async () => {
    const s = store({ apple: appleServer });
    await assert.rejects(
      verifyPass(
        iosRequest,
        { ...env, APPLE_IAP_KEY_ID: undefined },
        {
          charge: s.charge,
          now,
          decode: decoder(transaction()).decode,
        },
      ),
      code('purchase-unavailable'),
    );
    assert.deepEqual(s.log, []);
    const t = store({ apple: appleServer });
    await assert.rejects(
      verifyPass(iosRequest, env, {
        charge: async () => {
          throw new PassBudgetExhausted();
        },
        now,
        decode: decoder(transaction()).decode,
      }),
      PassBudgetExhausted,
    );
    assert.deepEqual(t.log, []);
  });
  it('rejects a forged proof with the real verifier before any store read', async () => {
    const s = store({ apple: appleServer });
    const header = Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [] })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(transaction())).toString('base64url');
    await assert.rejects(
      verifyPass(
        {
          v: 1,
          kind: 'activate',
          proof: { platform: 'ios', signedTransaction: `${header}.${payload}.ZmFrZQ` },
        },
        env,
        { charge: s.charge, now },
      ),
      code('purchase-invalid'),
    );
    assert.deepEqual(s.log, []);
  });
});

describe('Apple environments by product', () => {
  it('tries Sandbox for remove_ads only with the allowance, and always for the pass', () => {
    assert.deepEqual(appleEnvironments(env, REMOVE_ADS), [Environment.PRODUCTION]);
    assert.deepEqual(appleEnvironments({ ...env, ALLOW_TEST_PURCHASES: '0' }, REMOVE_ADS), [
      Environment.PRODUCTION,
    ]);
    assert.deepEqual(appleEnvironments({ ...env, ALLOW_TEST_PURCHASES: '1' }, REMOVE_ADS), [
      Environment.PRODUCTION,
      Environment.SANDBOX,
    ]);
    for (const allowance of [undefined, '0', '1'])
      assert.deepEqual(appleEnvironments({ ...env, ALLOW_TEST_PURCHASES: allowance }, CLUB_PASS), [
        Environment.PRODUCTION,
        Environment.SANDBOX,
      ]);
  });
  it('the real decoder still rejects forged proofs for the pass', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [] })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(transaction())).toString('base64url');
    await assert.rejects(
      decodeAppleTransaction(`${header}.${payload}.ZmFrZQ`, env, CLUB_PASS),
      code('purchase-invalid'),
    );
  });
});

describe('pass request schema', () => {
  it('accepts the four shapes and nothing else', () => {
    const android = { platform: 'android', purchaseToken: TOKEN };
    const ios = { platform: 'ios', signedTransaction: 'aaa.bbb.ccc' };
    for (const body of [
      { v: 1, kind: 'activate', proof: android },
      { v: 1, kind: 'activate', proof: ios },
      { v: 1, kind: 'recover', proof: ios },
      { v: 1, kind: 'recover', proof: android },
      { v: 1, kind: 'preconsume', proof: android },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'test', reference: TRANSACTION },
      },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'android', environment: 'production', reference: TOKEN },
      },
    ])
      assert(passRequest(body), JSON.stringify(body));
    for (const body of [
      null,
      [],
      { v: 1, kind: 'activate', proof: android, extra: true },
      { v: 2, kind: 'activate', proof: android },
      { v: '1', kind: 'activate', proof: android },
      { v: 1, kind: 'consume', proof: android },
      { v: 1, kind: 'activate' },
      { v: 1, kind: 'recheck', proof: android },
      {
        v: 1,
        kind: 'activate',
        lookup: { platform: 'android', environment: 'production', reference: TOKEN },
      },
      { v: 1, kind: 'preconsume', proof: ios },
      { v: 1, kind: 'activate', proof: { ...android, purchased: true } },
      { v: 1, kind: 'activate', proof: { platform: 'android', purchaseToken: 'x x' } },
      ...['.', '..'].flatMap((token) => [
        { v: 1, kind: 'activate', proof: { platform: 'android', purchaseToken: token } },
        { v: 1, kind: 'recover', proof: { platform: 'android', purchaseToken: token } },
        { v: 1, kind: 'preconsume', proof: { platform: 'android', purchaseToken: token } },
        {
          v: 1,
          kind: 'recheck',
          lookup: { platform: 'android', environment: 'test', reference: token },
        },
      ]),
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'test', reference: '12ab' },
      },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'test', reference: '1'.repeat(33) },
      },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'ios', environment: 'sandbox', reference: TRANSACTION },
      },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'android', environment: 'test', reference: 'x'.repeat(8193) },
      },
      { v: 1, kind: 'recheck', lookup: { platform: 'web', environment: 'test', reference: TOKEN } },
      {
        v: 1,
        kind: 'recheck',
        lookup: { platform: 'android', environment: 'test', reference: TOKEN, id: 'x' },
      },
    ])
      assert(!passRequest(body), JSON.stringify(body));
  });
});
