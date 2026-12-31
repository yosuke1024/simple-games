/**
 * The store calls for the Club House 12-month pass (docs/architecture/managed-clubs.md
 * §9), and the reading of their results. Native build only: this folder is reached
 * through ../loadNative.ts alone.
 *
 * - Every plugin call waits in the one store queue (monetization/storeQueue.ts);
 *   a `run` uses only the plugin it is handed and never enqueues again.
 * - The reads, acknowledge and consume carry a 15 s limit of the caller's own,
 *   counted from the call so the wait in the queue is included (the same shape as
 *   readAdRemovalPurchaseProof in monetization/nativeStore.ts). The purchase sheet
 *   has none: the owner may take minutes, and its result must never be dropped.
 * - The iOS restore carries the interactive limit (10 minutes), also counted
 *   from the call: it reads nothing and charges nothing, so a restore that never
 *   settles must not hold "Check earlier purchases" up for good.
 * - Purchase ids, proofs and bindings are kept in memory by the caller only:
 *   nothing here logs them, stores them or puts them in an error.
 * - This is the only file that names the pass product.
 */
import type { Transaction } from '@capgo/native-purchases';
import { Capacitor } from '@capacitor/core';
import {
  enqueueStoreCall,
  PURCHASE_TYPE,
  STORE_BACKSTOP_MS,
} from '../../../monetization/storeQueue';
import type { PassProof } from './activateApi';

export const CLUB_PASS_PRODUCT_ID = 'club_pass_12m';
export const SHORT_PASS_PRODUCT_ID = 'club_pass_30d';
export const WEEK_PASS_PRODUCT_ID = 'club_pass_7d';
export type PassTerm = 'annual' | 'short' | 'week';
const sku = (term: PassTerm) =>
  term === 'week'
    ? WEEK_PASS_PRODUCT_ID
    : term === 'short'
      ? SHORT_PASS_PRODUCT_ID
      : CLUB_PASS_PRODUCT_ID;
export const STORE_CALL_LIMIT_MS = 15_000;

export type PassPlatform = 'ios' | 'android';
export type TimeLimited<T> = { kind: 'ok'; value: T } | { kind: 'failed' } | { kind: 'timeout' };
export type PassPurchase = {
  term?: 'short' | 'week';
  /** iOS: transactionId. Android: purchaseToken. Memory only, never logged. */
  id: string;
  /** Null when the value fails the form check: such a purchase is never sent. */
  proof: PassProof | null;
  /** appAccountToken as the store returns it (iOS answers in upper case or not at all). */
  binding: string | null;
  /** iOS returns settled transactions only, so always 'purchased' there. */
  state: 'purchased' | 'pending';
  /** Android isAcknowledged; null on iOS, where the plugin finishes at purchase. */
  acknowledged: boolean | null;
  /** iOS only, for ordering. Android's is device local time with a Z, so never read. */
  purchaseDate: string | null;
};
export type PurchaseList = TimeLimited<PassPurchase[]>;
export type BuyResult =
  /** A pass transaction (the product id matches). */
  | { kind: 'bought'; purchase: PassPurchase }
  /** Another product's transaction, or a shape that cannot be read. */
  | { kind: 'unknown' }
  /** pendingText: iOS rejected with 'Transaction pending'; always false on Android. */
  | { kind: 'rejected'; pendingText: boolean }
  /** The plugin was not called: the binding is not the contract's form, or no store here. */
  | { kind: 'refused' };
export type StoreAction = 'ok' | 'failed' | 'timeout';

/** The contract's binding value: an upper-case UUID (managed-clubs.md §9 「パスの API」). */
const BINDING = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
/** The same form checks as the ad-removal proof (monetization/nativeStore.ts). */
const JWS = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const MAX_JWS = 32768;
const MAX_TOKEN = 8192;

/** The store of this launch, or null off a native platform (the Web sells nothing). */
export function passPlatform(): PassPlatform | null {
  const platform = Capacitor.getPlatform();
  return platform === 'ios' || platform === 'android' ? platform : null;
}

/**
 * Races a promise against one timer. The timer is cleared when the promise
 * settles first; a value or rejection that arrives after the limit is not read.
 */
export function withTimeLimit<T>(promise: Promise<T>, ms: number): Promise<TimeLimited<T>> {
  return new Promise<TimeLimited<T>>((resolve) => {
    let settled = false;
    const finish = (result: TimeLimited<T>): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ kind: 'timeout' }), ms);
    promise.then(
      (value) => finish({ kind: 'ok', value }),
      () => finish({ kind: 'failed' }),
    );
  });
}

/** A read-kind queue call under the caller limit; a synchronous throw is a failure. */
function limitedRead<T>(run: Parameters<typeof enqueueStoreCall<T>>[1]): Promise<TimeLimited<T>> {
  let call: Promise<T>;
  try {
    call = enqueueStoreCall('read', run);
  } catch {
    return Promise.resolve({ kind: 'failed' });
  }
  return withTimeLimit(call, STORE_CALL_LIMIT_MS);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value !== '';

/**
 * One store transaction read as a pass purchase, or null when it is not one
 * this app can use: another product, a refunded iOS transaction, an Android
 * state other than purchased or pending, or no id.
 */
function readPurchase(platform: PassPlatform, value: unknown): PassPurchase | null {
  if (!isRecord(value)) return null;
  const item = value as { [K in keyof Transaction]?: unknown };
  if (
    item.productIdentifier !== CLUB_PASS_PRODUCT_ID &&
    item.productIdentifier !== WEEK_PASS_PRODUCT_ID &&
    item.productIdentifier !== SHORT_PASS_PRODUCT_ID
  )
    return null;
  const binding = typeof item.appAccountToken === 'string' ? item.appAccountToken : null;
  if (platform === 'ios') {
    if (item.revocationDate !== undefined && item.revocationDate !== null) return null;
    if (!nonEmpty(item.transactionId)) return null;
    const jws = item.jwsRepresentation;
    const proof: PassProof | null =
      typeof jws === 'string' && jws.length <= MAX_JWS && JWS.test(jws)
        ? { platform: 'ios', signedTransaction: jws }
        : null;
    return {
      id: item.transactionId,
      ...(item.productIdentifier === SHORT_PASS_PRODUCT_ID
        ? { term: 'short' as const }
        : item.productIdentifier === WEEK_PASS_PRODUCT_ID
          ? { term: 'week' as const }
          : {}),
      proof,
      binding,
      state: 'purchased',
      acknowledged: null,
      purchaseDate: typeof item.purchaseDate === 'string' ? item.purchaseDate : null,
    };
  }
  // Play's states: '1' purchased, '2' pending; anything else grants nothing.
  const state =
    item.purchaseState === '1' ? 'purchased' : item.purchaseState === '2' ? 'pending' : null;
  if (state === null) return null;
  const token = item.purchaseToken;
  if (!nonEmpty(token)) return null;
  const proof: PassProof | null =
    token.length <= MAX_TOKEN && !/\s/.test(token)
      ? { platform: 'android', purchaseToken: token }
      : null;
  return {
    id: token,
    ...(item.productIdentifier === SHORT_PASS_PRODUCT_ID
      ? { term: 'short' as const }
      : item.productIdentifier === WEEK_PASS_PRODUCT_ID
        ? { term: 'week' as const }
        : {}),
    proof,
    binding,
    state,
    acknowledged: item.isAcknowledged === true,
    purchaseDate: null,
  };
}

/**
 * The pass purchases the store lists for this device. A list that is not an
 * array, or an answer marked `queryFailed`, is a failure, not an empty answer. On iOS only current entitlements
 * are asked for (no other Apple ID's purchases), and no binding filter is
 * passed: the caller compares bindings itself.
 */
export async function readPassPurchases(): Promise<PurchaseList> {
  const platform = passPlatform();
  if (platform === null) return { kind: 'failed' };
  const result = await limitedRead((plugin) =>
    plugin.getPurchases(
      platform === 'ios'
        ? { productType: PURCHASE_TYPE.INAPP, onlyCurrentEntitlements: true }
        : { productType: PURCHASE_TYPE.INAPP },
    ),
  );
  if (result.kind !== 'ok') return result;
  const answer: unknown = result.value;
  // The patched plugin still resolves when Play answers the query with a
  // failure, and marks it: whatever list came with it may hide a purchase.
  if (isRecord(answer) && answer.queryFailed === true) return { kind: 'failed' };
  const list: unknown = isRecord(answer) ? answer.purchases : undefined;
  if (!Array.isArray(list)) return { kind: 'failed' };
  const purchases: PassPurchase[] = [];
  for (const value of list) {
    const purchase = readPurchase(platform, value);
    if (purchase) purchases.push(purchase);
  }
  return { kind: 'ok', value: purchases };
}

/** The store's price text for the pass, or null when it cannot be read now. */
export async function getPassPrice(term: PassTerm = 'annual'): Promise<string | null> {
  const result = await limitedRead((plugin) =>
    plugin.getProduct({
      productIdentifier: sku(term),
      productType: PURCHASE_TYPE.INAPP,
    }),
  );
  if (result.kind !== 'ok') return null;
  const product: unknown = isRecord(result.value) ? result.value.product : undefined;
  return isRecord(product) &&
    product.identifier === sku(term) &&
    nonEmpty(product.priceString) &&
    product.priceString.trim().length > 0
    ? product.priceString
    : null;
}

function rejectionText(reason: unknown): string | null {
  if (typeof reason !== 'object' || reason === null) return null;
  const message: unknown = (reason as { message?: unknown }).message;
  return typeof message === 'string' ? message : null;
}

/**
 * Opens the store's purchase sheet for the pass, bound to the contract's
 * binding. `onStarted` is called when the queue reaches the call, so the caller
 * can tell queue wait from sheet time. On Android the pass is not acknowledged
 * by the plugin: it is acknowledged only after the server applied it
 * (managed-clubs.md §9). Not one-time-consumable: consuming is the caller's
 * explicit step.
 */
export async function buyPass(
  binding: string,
  onStarted: () => void,
  term: PassTerm = 'annual',
): Promise<BuyResult> {
  const platform = passPlatform();
  if (platform === null || !BINDING.test(binding)) return { kind: 'refused' };
  let value: unknown;
  try {
    value = await enqueueStoreCall('interactive', (plugin) => {
      onStarted();
      return plugin.purchaseProduct(
        platform === 'ios'
          ? {
              productIdentifier: sku(term),
              productType: PURCHASE_TYPE.INAPP,
              appAccountToken: binding,
            }
          : {
              productIdentifier: sku(term),
              productType: PURCHASE_TYPE.INAPP,
              appAccountToken: binding,
              autoAcknowledgePurchases: false,
            },
      );
    });
  } catch (reason) {
    // Android's cancel and already-owned share one text, so only iOS's
    // pending text is read.
    return {
      kind: 'rejected',
      pendingText: platform === 'ios' && rejectionText(reason) === 'Transaction pending',
    };
  }
  // On Android a purchase call can settle with whatever purchase the billing
  // client saw first, so the product and state are checked, not assumed.
  if (!isRecord(value) || value.productIdentifier !== sku(term)) return { kind: 'unknown' };
  const purchase = readPurchase(platform, value);
  return purchase && purchase.state === 'purchased'
    ? { kind: 'bought', purchase }
    : { kind: 'unknown' };
}

/**
 * Acknowledge and consume resolve with no data. An object that carries a
 * purchase is a stray purchase handed to this call, not its answer.
 */
function actionResult(result: TimeLimited<unknown>): StoreAction {
  if (result.kind !== 'ok') return result.kind;
  const value = result.value;
  if (value === undefined || value === null) return 'ok';
  return isRecord(value) && !('transactionId' in value) && !('purchaseToken' in value)
    ? 'ok'
    : 'failed';
}

/** Android only: iOS finishes at purchase, so a call there is a bug and sends nothing. */
export async function acknowledgePass(token: string): Promise<StoreAction> {
  if (passPlatform() !== 'android') return 'failed';
  return actionResult(
    await limitedRead<unknown>((plugin) => plugin.acknowledgePurchase({ purchaseToken: token })),
  );
}

/** Android only, as acknowledgePass. */
export async function consumePass(token: string): Promise<StoreAction> {
  if (passPlatform() !== 'android') return 'failed';
  return actionResult(
    await limitedRead<unknown>((plugin) => plugin.consumePurchase({ purchaseToken: token })),
  );
}

/**
 * iOS only: asks the store to sync this Apple account's purchases (it may show
 * a sign-in prompt). An interactive call in the shared store queue, under a
 * caller limit of STORE_BACKSTOP_MS.interactive counted from this call (the
 * wait in the queue included); a settle after the limit is not read. 'failed'
 * on Android, off a native platform, on a rejection or a synchronous throw.
 */
export function restoreStore(): Promise<TimeLimited<void>> {
  if (passPlatform() !== 'ios') return Promise.resolve({ kind: 'failed' });
  let call: Promise<void>;
  try {
    call = enqueueStoreCall('interactive', (plugin) => plugin.restorePurchases());
  } catch {
    return Promise.resolve({ kind: 'failed' });
  }
  return withTimeLimit(call, STORE_BACKSTOP_MS.interactive);
}
