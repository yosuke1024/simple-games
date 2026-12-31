import type { Env } from './env';
import { exactKeys, object } from './policy';
import {
  appleIdentity,
  appleToken,
  decodeAppleTransaction,
  googleToken,
  providerJson,
  PURCHASE,
  purchaseProof,
  PurchaseError,
  result,
  type AppleDecoder,
  type MissingClassifier,
  type ProductDescriptor,
  type PurchaseLookup,
  type PurchaseProof,
} from './purchaseVerification';

export const CLUB_PASS = {
  productId: 'club_pass_12m',
  appleType: 'Non-Renewing Subscription',
  testPurchases: () => true,
} as const satisfies ProductDescriptor;
export const WEEK_PASS = { ...CLUB_PASS, productId: 'club_pass_7d' } as const;
export const SHORT_PASS = { ...CLUB_PASS, productId: 'club_pass_30d' } as const;
const passProduct = (id: unknown) =>
  id === CLUB_PASS.productId
    ? CLUB_PASS
    : id === SHORT_PASS.productId
      ? SHORT_PASS
      : id === WEEK_PASS.productId
        ? WEEK_PASS
        : invalid();
export const PASS_PATH = '/v1/store/pass-verifications';
export type PassCallKind = 'activate' | 'recover' | 'recheck' | 'preconsume';
export type PassState = 'purchased' | 'refunded' | 'pending';
export interface PassVerification {
  id: string;
  platform: 'ios' | 'android';
  environment: 'production' | 'test';
  productId: typeof CLUB_PASS.productId | typeof SHORT_PASS.productId | typeof WEEK_PASS.productId;
  reference: string;
  /** Android: the Play order id when the store gives a plain one. iOS: always null. */
  orderId: string | null;
  binding: string | null;
  purchasedAt: string | null;
  acknowledged: boolean;
  state: PassState;
}
export type PassRequest =
  | { v: 1; kind: 'activate' | 'recover'; proof: PurchaseProof }
  | { v: 1; kind: 'preconsume'; proof: { platform: 'android'; purchaseToken: string } }
  | { v: 1; kind: 'recheck'; lookup: PurchaseLookup };
/** One store API read; OAuth token requests and local JWS checks are not reads. */
export type StoreRead = 'google-purchase' | 'google-order' | 'apple-transaction';
export class PassBudgetExhausted extends Error {
  constructor() {
    super('budget');
  }
}
export interface PassOptions {
  /** Called after the provider token is obtained and before each store read; throws to refuse. */
  charge: (read: StoreRead) => Promise<void>;
  now?: number;
  decode?: AppleDecoder;
}

const KINDS = ['activate', 'recover', 'recheck', 'preconsume'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TRANSACTION = /^\d{1,32}$/;
const GOOGLE = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PURCHASE.app}`;
const APPLE_HOST = {
  production: 'api.storekit.itunes.apple.com',
  test: 'api.storekit-sandbox.itunes.apple.com',
} as const;
const invalid = (): never => {
  throw new PurchaseError('purchase-invalid');
};
const unavailable = (): never => {
  throw new PurchaseError('purchase-unavailable');
};
// encodeURIComponent leaves dots alone, so "." and ".." would change the Google URL's path.
const androidToken = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length >= 1 &&
  value.length <= 8192 &&
  !/\s/.test(value) &&
  value !== '.' &&
  value !== '..';

export function passRequest(value: unknown): value is PassRequest {
  if (!object(value) || value.v !== 1 || !KINDS.includes(value.kind as string)) return false;
  if (value.kind === 'recheck') {
    const lookup = value.lookup;
    return (
      exactKeys(value, ['v', 'kind', 'lookup']) &&
      object(lookup) &&
      exactKeys(lookup, ['platform', 'environment', 'reference']) &&
      (lookup.environment === 'production' || lookup.environment === 'test') &&
      (lookup.platform === 'ios'
        ? typeof lookup.reference === 'string' && TRANSACTION.test(lookup.reference)
        : lookup.platform === 'android' && androidToken(lookup.reference))
    );
  }
  return (
    exactKeys(value, ['v', 'kind', 'proof']) &&
    purchaseProof(value.proof) &&
    (value.proof.platform !== 'android' || androidToken(value.proof.purchaseToken)) &&
    (value.kind !== 'preconsume' || value.proof.platform === 'android')
  );
}

const googleMissing: MissingClassifier = async (response) =>
  response.status === 404 || response.status === 410;
const appleMissing: MissingClassifier = async (response) => {
  if (response.status !== 404 && response.status !== 400) return false;
  // Read only to classify; never logged.
  const text = await response.text();
  if (text.length > 65536) return false;
  try {
    const value: unknown = JSON.parse(text);
    return (
      object(value) &&
      ((response.status === 404 && value.errorCode === 4040010) ||
        (response.status === 400 && value.errorCode === 4000006))
    );
  } catch {
    return false;
  }
};
const isoTime = (ms: number) => (Number.isFinite(ms) ? new Date(ms).toISOString() : unavailable());
const binding = (value: unknown) =>
  typeof value === 'string' && UUID.test(value) ? value.toUpperCase() : null;
// The same check guards the order read's URL path, so "." and ".." are refused here too.
const plainOrderId = (value: unknown): string | null =>
  typeof value === 'string' &&
  /^[A-Za-z0-9._-]{1,256}$/.test(value) &&
  value !== '.' &&
  value !== '..'
    ? value
    : null;
const passId = async (lookup: PurchaseLookup, product: ProductDescriptor) =>
  (await result(lookup, true, product)).id;

async function android(
  reference: string,
  expected: PurchaseLookup['environment'] | undefined,
  env: Env,
  now: number,
  charge: PassOptions['charge'],
): Promise<PassVerification> {
  const purchaseAuth = `Bearer ${await googleToken(env, now)}`;
  await charge('google-purchase');
  const value = await providerJson(
    `${GOOGLE}/purchases/productsv2/tokens/${encodeURIComponent(reference)}`,
    { headers: { Authorization: purchaseAuth } },
    googleMissing,
  );
  const environment = value.testPurchaseContext !== undefined ? 'test' : 'production';
  if (expected !== undefined && environment !== expected) return invalid();
  const items = value.productLineItem;
  if (
    !Array.isArray(items) ||
    items.length !== 1 ||
    !object(items[0]) ||
    !object(value.purchaseStateContext)
  )
    return invalid();
  const product = passProduct(items[0].productId);
  const purchaseState = value.purchaseStateContext.purchaseState;
  if (!['PURCHASED', 'CANCELLED', 'PENDING'].includes(String(purchaseState))) return unavailable();
  const offer = items[0].productOfferDetails;
  if (object(offer) && offer.quantity !== undefined && offer.quantity !== 1) return unavailable();
  const completed = value.purchaseCompletionTime;
  const orderId = plainOrderId(value.orderId);
  const answer = async (state: PassState): Promise<PassVerification> => ({
    id: await passId({ platform: 'android', environment, reference }, product),
    platform: 'android',
    environment,
    productId: product.productId,
    reference,
    orderId,
    binding: binding(value.obfuscatedExternalAccountId),
    purchasedAt:
      completed === undefined
        ? null
        : typeof completed === 'string'
          ? isoTime(Date.parse(completed))
          : unavailable(),
    acknowledged: value.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    state,
  });
  if (purchaseState === 'CANCELLED') return answer('refunded');
  if (purchaseState === 'PENDING') return answer('pending');
  if (!object(offer)) return unavailable();
  if (offer.consumptionState === 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED') return answer('purchased');
  if (offer.consumptionState !== 'CONSUMPTION_STATE_CONSUMED') return unavailable();
  // Play turns a refunded purchase back to PURCHASED once it is consumed; only the order shows it.
  if (orderId === null) return unavailable();
  const orderAuth = `Bearer ${await googleToken(env, now)}`;
  await charge('google-order');
  const order = await providerJson(`${GOOGLE}/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: orderAuth },
  });
  if (order.state === 'REFUNDED') return answer('refunded');
  if (['PROCESSED', 'PENDING_REFUND', 'PARTIALLY_REFUNDED'].includes(String(order.state)))
    return answer('purchased');
  return unavailable();
}

async function apple(
  input: PurchaseProof | PurchaseLookup,
  env: Env,
  now: number,
  charge: PassOptions['charge'],
  decode: AppleDecoder,
): Promise<PassVerification> {
  let environment: PurchaseLookup['environment'];
  let reference: string;
  let original: string | undefined;
  let clientProduct: ProductDescriptor | undefined;
  if ('signedTransaction' in input) {
    const client = await decode(input.signedTransaction, env, CLUB_PASS);
    clientProduct = passProduct(client.productId);
    const base = appleIdentity(client, env, clientProduct);
    if (!TRANSACTION.test(client.transactionId ?? '')) return invalid();
    environment = base.environment;
    reference = client.transactionId!;
    original = base.reference;
  } else {
    if (!('environment' in input)) return invalid();
    environment = input.environment;
    reference = input.reference;
  }
  const auth = `Bearer ${await appleToken(env, now)}`;
  await charge('apple-transaction');
  const value = await providerJson(
    `https://${APPLE_HOST[environment]}/inApps/v1/transactions/${encodeURIComponent(reference)}`,
    { headers: { Authorization: auth } },
    appleMissing,
  );
  if (typeof value.signedTransactionInfo !== 'string' || value.signedTransactionInfo.length > 32768)
    return unavailable();
  const current = await decode(value.signedTransactionInfo, env, CLUB_PASS);
  const product = passProduct(current.productId);
  if (clientProduct && product.productId !== clientProduct.productId) return invalid();
  const currentBase = appleIdentity(current, env, product);
  if (
    currentBase.environment !== environment ||
    current.transactionId !== reference ||
    (original !== undefined && currentBase.reference !== original)
  )
    return invalid();
  return {
    id: await passId(currentBase, product),
    platform: 'ios',
    environment,
    productId: product.productId,
    reference,
    orderId: null,
    binding: binding(current.appAccountToken),
    purchasedAt:
      typeof current.purchaseDate === 'number' &&
      Number.isFinite(new Date(current.purchaseDate).getTime())
        ? new Date(current.purchaseDate).toISOString()
        : null,
    acknowledged: true,
    state:
      current.revocationDate !== undefined || current.revocationReason !== undefined
        ? 'refunded'
        : 'purchased',
  };
}

/** Looks the pass up at the store. Stores nothing; `charge` runs before every store read. */
export async function verifyPass(
  request: PassRequest,
  env: Env,
  { charge, now = Date.now(), decode = decodeAppleTransaction }: PassOptions,
): Promise<PassVerification> {
  const input = 'lookup' in request ? request.lookup : request.proof;
  try {
    if (input.platform === 'android')
      return await android(
        'purchaseToken' in input ? input.purchaseToken : input.reference,
        'environment' in input ? input.environment : undefined,
        env,
        now,
        charge,
      );
    return await apple(input, env, now, charge, decode);
  } catch (error) {
    if (error instanceof PurchaseError || error instanceof PassBudgetExhausted) throw error;
    return unavailable();
  }
}
