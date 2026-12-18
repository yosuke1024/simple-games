import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { Environment } from '@apple/app-store-server-library/dist/models/Environment';
import type { JWSTransactionDecodedPayload } from '@apple/app-store-server-library/dist/models/JWSTransactionDecodedPayload';
import { CLUB_PASS, verifyPass } from '../src/passVerification.ts';
import { PURCHASE, verifyPurchase, type AppleDecoder } from '../src/purchaseVerification.ts';
import { digestId } from '../src/onlineMembership.ts';
import type { Env } from '../src/env.ts';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const now = Date.UTC(2026, 11, 5);
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const env = {
  APPLE_IAP_KEY_ID: 'AAAAAAAAAA',
  APPLE_IAP_ISSUER_ID: '11111111-1111-1111-1111-111111111111',
  APPLE_IAP_APP_ID: '1234567890',
  APPLE_IAP_PRIVATE_KEY: ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  PLAY_BILLING_SERVICE_ACCOUNT_JSON: JSON.stringify({
    client_email: 'fake-ads@example.iam.gserviceaccount.com',
    private_key: rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }),
} as Env;
const TOKEN = 'fake-remove-ads-token';
const TRANSACTION = '2000000000000001';
const product = (productId: string, patch: Record<string, unknown> = {}) => ({
  purchaseStateContext: { purchaseState: 'PURCHASED' },
  productLineItem: [
    {
      productId,
      productOfferDetails: {
        quantity: 1,
        refundableQuantity: 1,
        consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED',
      },
    },
  ],
  orderId: 'FAKE.0000-0000-0000-00001',
  ...patch,
});
function store(answer: () => Response) {
  const urls: string[] = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === 'https://oauth2.googleapis.com/token')
      return Response.json({ access_token: 'fake-oauth', expires_in: 3600 });
    urls.push(url);
    return answer();
  };
  return urls;
}
const transaction = (patch: Partial<JWSTransactionDecodedPayload> = {}) =>
  ({
    originalTransactionId: TRANSACTION,
    transactionId: TRANSACTION,
    bundleId: PURCHASE.app,
    productId: PURCHASE.product,
    type: 'Non-Consumable',
    environment: Environment.PRODUCTION,
    inAppOwnershipType: 'PURCHASED',
    ...patch,
  }) as JWSTransactionDecodedPayload;
const android = { platform: 'android', purchaseToken: TOKEN } as const;
const ios = { platform: 'ios', signedTransaction: 'client' } as const;

describe('remove_ads verification is unchanged by the pass', () => {
  it('keeps the persisted purchase id formula byte for byte', async () => {
    const urls = store(() => Response.json(product('remove_ads')));
    const verified = await verifyPurchase(android, env, now);
    assert.deepEqual(verified, {
      platform: 'android',
      environment: 'production',
      reference: TOKEN,
      valid: true,
      id: await digestId(
        `sg-purchase-v1|android|production|com.pixapps.simplegames|remove_ads|${TOKEN}`,
      ),
    });
    assert.equal(urls.length, 1);
    store(() => Response.json({ signedTransactionInfo: 'server' }));
    const apple = await verifyPurchase(ios, env, now, async () => transaction());
    assert.equal(
      apple.id,
      await digestId(
        `sg-purchase-v1|ios|production|com.pixapps.simplegames|remove_ads|${TRANSACTION}`,
      ),
    );
  });
  it('still refuses test purchases without the allowance, while the pass verifies them as test', async () => {
    for (const allowance of [undefined, '0']) {
      const off = { ...env, ALLOW_TEST_PURCHASES: allowance };
      store(() =>
        Response.json(product('remove_ads', { testPurchaseContext: { fopType: 'TEST' } })),
      );
      await assert.rejects(verifyPurchase(android, off, now), /purchase-invalid/);
      const urls = store(() => Response.json({ signedTransactionInfo: 'server' }));
      await assert.rejects(
        verifyPurchase(ios, off, now, async () =>
          transaction({ environment: Environment.SANDBOX }),
        ),
        /purchase-invalid/,
      );
      assert.deepEqual(urls, []);
      await assert.rejects(
        verifyPurchase({ platform: 'ios', environment: 'test', reference: TRANSACTION }, off, now),
        /purchase-invalid/,
      );
      assert.deepEqual(urls, []);

      store(() =>
        Response.json(product(CLUB_PASS.productId, { testPurchaseContext: { fopType: 'TEST' } })),
      );
      const pass = await verifyPass({ v: 1, kind: 'activate', proof: android }, off, {
        charge: async () => {},
        now,
      });
      assert.equal(pass.environment, 'test');
      store(() => Response.json({ signedTransactionInfo: 'server' }));
      const applePass = await verifyPass({ v: 1, kind: 'activate', proof: ios }, off, {
        charge: async () => {},
        now,
        decode: async () =>
          transaction({
            environment: Environment.SANDBOX,
            productId: CLUB_PASS.productId,
            type: CLUB_PASS.appleType,
          }),
      });
      assert.equal(applePass.environment, 'test');
    }
    const on = { ...env, ALLOW_TEST_PURCHASES: '1' };
    store(() => Response.json(product('remove_ads', { testPurchaseContext: { fopType: 'TEST' } })));
    assert.equal((await verifyPurchase(android, on, now)).environment, 'test');
    const urls = store(() => Response.json({ signedTransactionInfo: 'server' }));
    const sandbox = await verifyPurchase(ios, on, now, async () =>
      transaction({ environment: Environment.SANDBOX }),
    );
    assert.equal(sandbox.environment, 'test');
    assert.deepEqual(urls, [
      `https://api.storekit-sandbox.itunes.apple.com/inApps/v1/transactions/${TRANSACTION}`,
    ]);
  });
  it('decodes remove_ads with the default descriptor (two arguments) and refuses the pass product', async () => {
    const counts: number[] = [];
    const decode: AppleDecoder = async (...args: unknown[]) => {
      counts.push(args.length);
      return transaction();
    };
    store(() => Response.json({ signedTransactionInfo: 'server' }));
    assert((await verifyPurchase(ios, env, now, decode)).valid);
    assert.deepEqual(counts, [2, 2]);
    store(() => Response.json({ signedTransactionInfo: 'server' }));
    await assert.rejects(
      verifyPurchase(ios, env, now, async () =>
        transaction({ productId: CLUB_PASS.productId, type: CLUB_PASS.appleType }),
      ),
      /purchase-invalid/,
    );
    store(() => Response.json(product(CLUB_PASS.productId)));
    await assert.rejects(verifyPurchase(android, env, now), /purchase-invalid/);
  });
  it('never answers "does not exist": every provider error stays purchase-unavailable', async () => {
    for (const status of [404, 410]) {
      store(() => new Response('', { status }));
      await assert.rejects(
        verifyPurchase(android, env, now),
        (error: unknown) => (error as { code?: string }).code === 'purchase-unavailable',
      );
    }
    for (const answer of [
      () => Response.json({ errorCode: 4040010 }, { status: 404 }),
      () => Response.json({ errorCode: 4000006 }, { status: 400 }),
    ]) {
      store(answer);
      await assert.rejects(
        verifyPurchase(ios, env, now, async () => transaction()),
        (error: unknown) => (error as { code?: string }).code === 'purchase-unavailable',
      );
    }
  });
  it('answers a consumed purchase as not valid with exactly one Google read', async () => {
    const urls = store(() =>
      Response.json({
        ...product('remove_ads'),
        productLineItem: [
          {
            productId: 'remove_ads',
            productOfferDetails: {
              quantity: 1,
              refundableQuantity: 1,
              consumptionState: 'CONSUMPTION_STATE_CONSUMED',
            },
          },
        ],
      }),
    );
    assert.equal((await verifyPurchase(android, env, now)).valid, false);
    assert.deepEqual(urls, [
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PURCHASE.app}/purchases/productsv2/tokens/${TOKEN}`,
    ]);
  });
});
