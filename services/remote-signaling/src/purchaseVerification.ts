import { Buffer } from 'node:buffer';
import { Environment } from '@apple/app-store-server-library/dist/models/Environment';
import type { JWSTransactionDecodedPayload } from '@apple/app-store-server-library/dist/models/JWSTransactionDecodedPayload';
import { APPLE_ROOTS } from './appleRoots';
import type { Env } from './env';
import { object } from './policy';
import { digestId } from './onlineMembership';

export const PURCHASE = {
  app: 'com.pixapps.simplegames',
  product: 'remove_ads',
  freshMs: 86400000,
  graceMs: 7 * 86400000,
  retryMs: 3600000,
} as const;
export type PurchaseProof =
  { platform: 'ios'; signedTransaction: string } | { platform: 'android'; purchaseToken: string };
export interface PurchaseLookup {
  platform: 'ios' | 'android';
  environment: 'production' | 'test';
  reference: string;
}
export interface VerifiedPurchase extends PurchaseLookup {
  id: string;
  valid: boolean;
}
export type PurchaseErrorCode = 'purchase-invalid' | 'purchase-unavailable' | 'purchase-not-found';
export class PurchaseError extends Error {
  constructor(readonly code: PurchaseErrorCode) {
    super(code);
  }
}
const invalid = (): never => {
  throw new PurchaseError('purchase-invalid');
};
const unavailable = (): never => {
  throw new PurchaseError('purchase-unavailable');
};
export function purchaseProof(value: unknown): value is PurchaseProof {
  if (!object(value) || Object.keys(value).length !== 2) return false;
  return value.platform === 'ios'
    ? typeof value.signedTransaction === 'string' &&
        value.signedTransaction.length <= 32768 &&
        /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.signedTransaction)
    : value.platform === 'android' &&
        typeof value.purchaseToken === 'string' &&
        value.purchaseToken.length >= 1 &&
        value.purchaseToken.length <= 8192 &&
        !/\s/.test(value.purchaseToken);
}
export const testPurchasesAllowed = (env: Env) => env.ALLOW_TEST_PURCHASES === '1';
export interface ProductDescriptor {
  readonly productId: string;
  readonly appleType: 'Non-Consumable' | 'Non-Renewing Subscription';
  /** Whether Sandbox and Play test purchases are verified at all for this product. */
  readonly testPurchases: (env: Env) => boolean;
}
export const REMOVE_ADS: ProductDescriptor = {
  productId: PURCHASE.product,
  appleType: 'Non-Consumable',
  testPurchases: testPurchasesAllowed,
};
export type MissingClassifier = (response: Response) => Promise<boolean>;
const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
async function signedToken(key: string, header: unknown, body: unknown, apple: boolean) {
  const algorithm = apple
    ? { name: 'ECDSA', namedCurve: 'P-256' }
    : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const bytes = Buffer.from(key.replace(/-----[^-]+-----/g, '').replace(/\s/g, ''), 'base64');
  const imported = await crypto.subtle.importKey('pkcs8', bytes, algorithm, false, ['sign']);
  const input = encoded(header) + '.' + encoded(body);
  const signature = await crypto.subtle.sign(
    apple ? { name: 'ECDSA', hash: 'SHA-256' } : algorithm,
    imported,
    new TextEncoder().encode(input),
  );
  return input + '.' + Buffer.from(signature).toString('base64url');
}
export async function providerJson(
  url: string,
  init: RequestInit = {},
  missing?: MissingClassifier,
) {
  const response = await fetch(url, {
    ...init,
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    if (missing && (await missing(response))) throw new PurchaseError('purchase-not-found');
    return unavailable();
  }
  // Never log provider response bodies, tokens, transaction IDs or upstream error text.
  const text = await response.text();
  if (text.length > 65536) return unavailable();
  const value: unknown = JSON.parse(text);
  if (!object(value)) return unavailable();
  return value;
}
let googleCache: { config: string; token: string; expires: number } | undefined;
export async function googleToken(env: Env, now: number) {
  const config = env.PLAY_BILLING_SERVICE_ACCOUNT_JSON ?? '';
  if (googleCache?.config === config && googleCache.expires > now) return googleCache.token;
  let sa: unknown;
  try {
    sa = JSON.parse(config);
  } catch {
    return unavailable();
  }
  if (
    !object(sa) ||
    typeof sa.client_email !== 'string' ||
    !/^[A-Za-z0-9._-]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(sa.client_email) ||
    typeof sa.private_key !== 'string' ||
    !sa.private_key.includes('BEGIN PRIVATE KEY')
  )
    return unavailable();
  const iat = Math.floor(now / 1000);
  const assertion = await signedToken(
    sa.private_key,
    { alg: 'RS256', typ: 'JWT' },
    {
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    },
    false,
  );
  const value = await providerJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (
    typeof value.access_token !== 'string' ||
    typeof value.expires_in !== 'number' ||
    value.expires_in < 60
  )
    return unavailable();
  googleCache = {
    config,
    token: value.access_token,
    expires: now + Math.min(value.expires_in - 60, 3000) * 1000,
  };
  return googleCache.token;
}
let appleCache: { config: string; token: string; expires: number } | undefined;
export async function appleToken(env: Env, now: number) {
  if (
    !/^[A-Z0-9]{10}$/.test(env.APPLE_IAP_KEY_ID ?? '') ||
    !/^[a-f0-9-]{36}$/i.test(env.APPLE_IAP_ISSUER_ID ?? '') ||
    !env.APPLE_IAP_PRIVATE_KEY?.includes('BEGIN PRIVATE KEY')
  )
    return unavailable();
  const config = [env.APPLE_IAP_KEY_ID, env.APPLE_IAP_ISSUER_ID, env.APPLE_IAP_PRIVATE_KEY].join(
    '|',
  );
  if (appleCache?.config === config && appleCache.expires > now) return appleCache.token;
  const iat = Math.floor(now / 1000);
  const token = await signedToken(
    env.APPLE_IAP_PRIVATE_KEY,
    { alg: 'ES256', kid: env.APPLE_IAP_KEY_ID, typ: 'JWT' },
    {
      iss: env.APPLE_IAP_ISSUER_ID,
      iat,
      exp: iat + 300,
      aud: 'appstoreconnect-v1',
      bid: PURCHASE.app,
    },
    true,
  );
  appleCache = { config, token, expires: now + 240000 };
  return token;
}
/** Offline certificate-chain/signature checks accept genuine old nonconsumables.
 * Current purchase/refund state is ALWAYS obtained separately from Apple's API;
 * certificate OCSP alone cannot establish whether a purchase was refunded.
 */
export function appleEnvironments(env: Env, product: ProductDescriptor): Environment[] {
  return [Environment.PRODUCTION, ...(product.testPurchases(env) ? [Environment.SANDBOX] : [])];
}
export async function decodeAppleTransaction(
  jws: string,
  env: Env,
  product: ProductDescriptor = REMOVE_ADS,
): Promise<JWSTransactionDecodedPayload> {
  const appId = Number(env.APPLE_IAP_APP_ID);
  if (!Number.isSafeInteger(appId) || appId <= 0) return unavailable();
  // The official verifier's ASN.1 dependency initializes randomness. Import only
  // inside a request, where Workers permits crypto; unrelated routes stay light.
  const { SignedDataVerifier } =
    await import('@apple/app-store-server-library/dist/jws_verification');
  const roots = APPLE_ROOTS.map((root) => Buffer.from(root, 'base64'));
  for (const environment of appleEnvironments(env, product)) {
    try {
      return await new SignedDataVerifier(
        roots,
        false,
        environment,
        PURCHASE.app,
        appId,
      ).verifyAndDecodeTransaction(jws);
    } catch {
      /* Try only explicitly permitted Apple environments, never Xcode/local. */
    }
  }
  return invalid();
}
export function appleIdentity(
  value: JWSTransactionDecodedPayload,
  env: Env,
  product: ProductDescriptor = REMOVE_ADS,
): PurchaseLookup {
  const environment =
    value.environment === Environment.PRODUCTION
      ? 'production'
      : value.environment === Environment.SANDBOX
        ? 'test'
        : null;
  if (
    !environment ||
    (environment === 'test' && !product.testPurchases(env)) ||
    value.bundleId !== PURCHASE.app ||
    value.productId !== product.productId ||
    value.type !== product.appleType ||
    value.inAppOwnershipType !== 'PURCHASED' ||
    !/^\d{1,32}$/.test(value.originalTransactionId ?? '')
  )
    return invalid();
  return { platform: 'ios', environment, reference: value.originalTransactionId! };
}
export async function result(
  lookup: PurchaseLookup,
  valid: boolean,
  product: ProductDescriptor = REMOVE_ADS,
): Promise<VerifiedPurchase> {
  return {
    ...lookup,
    valid,
    id: await digestId(
      `sg-purchase-v1|${lookup.platform}|${lookup.environment}|${PURCHASE.app}|${product.productId}|${lookup.reference}`,
    ),
  };
}
export type AppleDecoder = typeof decodeAppleTransaction;
export async function verifyPurchase(
  proof: PurchaseProof | PurchaseLookup,
  env: Env,
  now = Date.now(),
  decode: AppleDecoder = decodeAppleTransaction,
): Promise<VerifiedPurchase> {
  try {
    if (proof.platform === 'android') {
      const reference = 'purchaseToken' in proof ? proof.purchaseToken : proof.reference;
      const value = await providerJson(
        `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PURCHASE.app}/purchases/productsv2/tokens/${encodeURIComponent(reference)}`,
        {
          headers: { Authorization: `Bearer ${await googleToken(env, now)}` },
        },
      );
      const environment = value.testPurchaseContext !== undefined ? 'test' : 'production';
      if (environment === 'test' && !testPurchasesAllowed(env)) return invalid();
      if ('environment' in proof && environment !== proof.environment) return invalid();
      const items = value.productLineItem;
      if (
        !Array.isArray(items) ||
        items.length !== 1 ||
        !object(items[0]) ||
        items[0].productId !== PURCHASE.product ||
        !object(value.purchaseStateContext)
      )
        return invalid();
      const state = value.purchaseStateContext.purchaseState;
      if (!['PURCHASED', 'CANCELLED', 'PENDING'].includes(String(state))) return unavailable();
      if (state !== 'PURCHASED')
        return result({ platform: 'android', environment, reference }, false);
      const offer = items[0].productOfferDetails;
      if (object(offer) && offer.refundableQuantity === 0)
        return result({ platform: 'android', environment, reference }, false);
      if (
        !object(offer) ||
        !['CONSUMPTION_STATE_YET_TO_BE_CONSUMED', 'CONSUMPTION_STATE_CONSUMED'].includes(
          String(offer.consumptionState),
        )
      )
        return unavailable();
      return result(
        { platform: 'android', environment, reference },
        state === 'PURCHASED' &&
          offer.consumptionState === 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED' &&
          offer.refundableQuantity !== 0 &&
          offer.rentOfferDetails === undefined,
      );
    }
    const lookup =
      'signedTransaction' in proof
        ? appleIdentity(await decode(proof.signedTransaction, env), env)
        : proof;
    if (lookup.environment === 'test' && !testPurchasesAllowed(env)) return invalid();
    const host =
      lookup.environment === 'test'
        ? 'api.storekit-sandbox.itunes.apple.com'
        : 'api.storekit.itunes.apple.com';
    const value = await providerJson(
      `https://${host}/inApps/v1/transactions/${encodeURIComponent(lookup.reference)}`,
      {
        headers: { Authorization: `Bearer ${await appleToken(env, now)}` },
      },
    );
    if (
      typeof value.signedTransactionInfo !== 'string' ||
      value.signedTransactionInfo.length > 32768
    )
      return unavailable();
    const current = await decode(value.signedTransactionInfo, env);
    const currentLookup = appleIdentity(current, env);
    if (
      currentLookup.platform !== lookup.platform ||
      currentLookup.environment !== lookup.environment ||
      currentLookup.reference !== lookup.reference
    )
      return invalid();
    return result(
      lookup,
      current.revocationDate === undefined && current.revocationReason === undefined,
    );
  } catch (error) {
    if (error instanceof PurchaseError) throw error;
    return unavailable();
  }
}

/** Durable provider lookup references are encrypted; raw Apple JWS is never stored. */
async function encryptionKey(secret: string) {
  const material = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`sg-purchase-storage-v1|${secret}`),
  );
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function sealPurchaseReference(reference: string, id: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(id) },
    await encryptionKey(secret),
    new TextEncoder().encode(reference),
  );
  return Buffer.from(iv).toString('base64url') + '.' + Buffer.from(encrypted).toString('base64url');
}
export async function openPurchaseReference(sealed: string, id: string, secret: string) {
  const [iv, value] = sealed.split('.');
  const clear = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: Buffer.from(iv!, 'base64url'),
      additionalData: new TextEncoder().encode(id),
    },
    await encryptionKey(secret),
    Buffer.from(value!, 'base64url'),
  );
  return new TextDecoder().decode(clear);
}
