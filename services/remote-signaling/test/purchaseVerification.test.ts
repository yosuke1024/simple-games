import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { Environment } from '@apple/app-store-server-library/dist/models/Environment';
import {
  decodeAppleTransaction,
  openPurchaseReference,
  PURCHASE,
  purchaseProof,
  sealPurchaseReference,
  verifyPurchase,
  type AppleDecoder,
} from '../src/purchaseVerification.ts';
import type { Env } from '../src/env.ts';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const now = Date.UTC(2026, 11, 2);
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const env = {
  APPLE_IAP_KEY_ID: 'AAAAAAAAAA',
  APPLE_IAP_ISSUER_ID: '11111111-1111-1111-1111-111111111111',
  APPLE_IAP_APP_ID: '1234567890',
  APPLE_IAP_PRIVATE_KEY: ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  PLAY_BILLING_SERVICE_ACCOUNT_JSON: JSON.stringify({
    client_email: 'iap@example.iam.gserviceaccount.com',
    private_key: rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }),
} as Env;
const transaction = {
  originalTransactionId: '12345',
  transactionId: '12345',
  bundleId: PURCHASE.app,
  productId: PURCHASE.product,
  type: 'Non-Consumable',
  environment: Environment.PRODUCTION,
  inAppOwnershipType: 'PURCHASED',
  signedDate: now - 365 * 86400000,
};
const product = {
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
};
function google(value: unknown) {
  let calls = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === 'https://oauth2.googleapis.com/token') {
      const assertion = new URLSearchParams(String(init!.body)).get('assertion')!;
      const [head, body, signature] = assertion.split('.');
      assert(
        verify(
          'RSA-SHA256',
          Buffer.from(head + '.' + body),
          rsa.publicKey,
          Buffer.from(signature!, 'base64url'),
        ),
      );
      assert.equal(
        JSON.parse(Buffer.from(body!, 'base64url').toString()).scope,
        'https://www.googleapis.com/auth/androidpublisher',
      );
      return Response.json({ access_token: 'test-oauth', expires_in: 3600 });
    }
    assert.equal(
      url,
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PURCHASE.app}/purchases/productsv2/tokens/test-token`,
    );
    assert.equal((init!.headers as Record<string, string>).Authorization, 'Bearer test-oauth');
    calls++;
    return Response.json(value);
  };
  return () => calls;
}
describe('store purchase verification trust boundary', () => {
  it('accepts only exact proof union, not a purchased boolean, owner exemption, URL or oversized proof', () => {
    assert(purchaseProof({ platform: 'android', purchaseToken: 'x' }));
    assert(purchaseProof({ platform: 'ios', signedTransaction: 'aaa.bbb.ccc' }));
    for (const body of [
      { purchased: true },
      { platform: 'android', purchaseToken: 'x', paid: true },
      { platform: 'ios', signedTransaction: 'x' },
      { platform: 'android', purchaseToken: 'x'.repeat(8193) },
      { platform: 'ios', signedTransaction: 'a'.repeat(32769) },
      { platform: 'android', purchaseToken: 'x x' },
    ])
      assert(!purchaseProof(body));
  });
  it('verifies Google OAuth scope/signature and the fixed package/product through server API', async () => {
    const calls = google(product);
    const verified = await verifyPurchase(
      { platform: 'android', purchaseToken: 'test-token' },
      env,
      now,
    );
    assert.equal(verified.valid, true);
    assert.equal(verified.environment, 'production');
    assert.equal(calls(), 1);
    assert(!verified.id.includes('test-token'));
  });
  it('rejects a different Google product, cancelled/pending/consumed/refunded status, and test purchases by default', async () => {
    google({ ...product, productLineItem: [{ productId: 'other' }] });
    await assert.rejects(
      verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now),
      /purchase-invalid/,
    );
    for (const state of ['CANCELLED', 'PENDING']) {
      google({
        ...product,
        productLineItem: [{ productId: 'remove_ads' }],
        purchaseStateContext: { purchaseState: state },
      });
      assert.equal(
        (await verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now))
          .valid,
        false,
      );
    }
    for (const patch of [
      { refundableQuantity: 0 },
      { consumptionState: 'CONSUMPTION_STATE_CONSUMED' },
    ]) {
      google({
        ...product,
        productLineItem: [
          {
            productId: 'remove_ads',
            productOfferDetails: { ...product.productLineItem[0]!.productOfferDetails, ...patch },
          },
        ],
      });
      assert.equal(
        (await verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now))
          .valid,
        false,
      );
    }
    google({ ...product, testPurchaseContext: { fopType: 'TEST' } });
    await assert.rejects(
      verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now),
      /purchase-invalid/,
    );
    const test = await verifyPurchase(
      { platform: 'android', purchaseToken: 'test-token' },
      { ...env, ALLOW_TEST_PURCHASES: '1' },
      now,
    );
    google(product);
    const live = await verifyPurchase(
      { platform: 'android', purchaseToken: 'test-token' },
      env,
      now,
    );
    assert.notEqual(test.id, live.id);
  });
  it('treats provider outages and malformed responses as unknown, never as verified ownership', async () => {
    globalThis.fetch = async () => new Response('', { status: 503 });
    await assert.rejects(
      verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now),
      /purchase-unavailable/,
    );
    google({ ...product, productLineItem: [{ productId: 'remove_ads' }] });
    await assert.rejects(
      verifyPurchase({ platform: 'android', purchaseToken: 'test-token' }, env, now),
      /purchase-unavailable/,
    );
  });
  it('authenticates Apple server lookup and verifies BOTH incoming and returned transaction; old buyers remain eligible', async () => {
    const seen: string[] = [];
    const decode: AppleDecoder = async (jws) => {
      seen.push(jws);
      return transaction;
    };
    globalThis.fetch = async (url, init) => {
      assert.equal(
        String(url),
        'https://api.storekit.itunes.apple.com/inApps/v1/transactions/12345',
      );
      const token = (init!.headers as Record<string, string>).Authorization!.slice(7);
      const [head, body, signature] = token.split('.');
      assert(
        verify(
          'sha256',
          Buffer.from(head + '.' + body),
          { key: ec.publicKey, dsaEncoding: 'ieee-p1363' },
          Buffer.from(signature!, 'base64url'),
        ),
      );
      const claims = JSON.parse(Buffer.from(body!, 'base64url').toString());
      assert.equal(claims.aud, 'appstoreconnect-v1');
      assert.equal(claims.bid, PURCHASE.app);
      return Response.json({ signedTransactionInfo: 'server-proof' });
    };
    const result = await verifyPurchase(
      { platform: 'ios', signedTransaction: 'client-proof' },
      env,
      now,
      decode,
    );
    assert(result.valid);
    assert.deepEqual(seen, ['client-proof', 'server-proof']);
  });
  it('rejects Apple transaction substitution and recognizes authoritative revocation', async () => {
    globalThis.fetch = async () => Response.json({ signedTransactionInfo: 'server' });
    await assert.rejects(
      verifyPurchase({ platform: 'ios', signedTransaction: 'client' }, env, now, async (jws) => ({
        ...transaction,
        originalTransactionId: jws === 'client' ? '12345' : '99999',
      })),
      /purchase-invalid/,
    );
    const refunded = await verifyPurchase(
      { platform: 'ios', signedTransaction: 'client' },
      env,
      now,
      async (jws) => ({ ...transaction, ...(jws === 'server' ? { revocationDate: now } : {}) }),
    );
    assert.equal(refunded.valid, false);
    for (const patch of [
      { bundleId: 'other' },
      { productId: 'other' },
      { type: 'Consumable' },
      { inAppOwnershipType: 'FAMILY_SHARED' },
      { environment: Environment.SANDBOX },
    ]) {
      await assert.rejects(
        verifyPurchase({ platform: 'ios', signedTransaction: 'client' }, env, now, async () => ({
          ...transaction,
          ...patch,
        })),
        /purchase-invalid/,
      );
    }
  });
  it('refreshes saved Apple references carrying internal ledger identity/generation metadata', async () => {
    globalThis.fetch = async () => Response.json({ signedTransactionInfo: 'server' });
    const lookup = {
      platform: 'ios' as const,
      environment: 'production' as const,
      reference: '12345',
      id: 'hashed-id',
      generation: 3,
    };
    assert((await verifyPurchase(lookup, env, now, async () => transaction)).valid);
  });
  it('production Apple verifier rejects self-signed, unsigned and locally forged JWS', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [] })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(transaction)).toString('base64url');
    await assert.rejects(
      decodeAppleTransaction(`${header}.${payload}.ZmFrZQ`, env),
      /purchase-invalid/,
    );
    await assert.rejects(
      decodeAppleTransaction(`eyJhbGciOiJub25lIn0.${payload}.`, env),
      /purchase-invalid/,
    );
  });
  it('encrypts lookup references with purchase-bound authenticated encryption', async () => {
    const secret = 'test-only-purchase-encryption-secret';
    const sealed = await sealPurchaseReference(
      'sensitive-provider-reference',
      'purchase-a',
      secret,
    );
    assert(!sealed.includes('sensitive'));
    assert.equal(
      await openPurchaseReference(sealed, 'purchase-a', secret),
      'sensitive-provider-reference',
    );
    await assert.rejects(openPurchaseReference(sealed, 'purchase-b', secret));
    await assert.rejects(openPurchaseReference(sealed, 'purchase-a', 'different'));
  });
});
