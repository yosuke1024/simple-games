/**
 * `GET /managed/passes` (managed-clubs.md chapter 9 「パスの API」): whether this
 * Club service sells the 12-month pass, and what the app needs to start a
 * purchase. Meant for both builds; the purchase itself is native only.
 */
import { createApiRequest } from '../api/client';
import { ClubApiError } from '../api/errors';
import { assertManagedOrigin, validateOwner, type OwnerSpace } from '../api/managed';
import { isObject } from '../api/managementTypes';

export type PassesView =
  | { kind: 'unavailable' }
  | {
      kind: 'enabled';
      sales: 'open' | 'ended';
      purchasable: boolean;
      products: { ios: string; android: string };
      weekProducts?: { ios: string; android: string };
      shortProducts?: { ios: string; android: string };
      binding: string;
      owner: OwnerSpace['owner'];
    };

/** The contract's binding value: an upper-case UUID (chapter 9 「パスの API」, `binding`). */
const BINDING = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
/** A store product id, checked for form only: this file never compares it with anything. */
const PRODUCT_ID = /^[a-z0-9_.]{1,100}$/;

const isProductId = (value: unknown): value is string =>
  typeof value === 'string' && PRODUCT_ID.test(value);

/** The body of `GET /passes`, or null when it is not the canon's shape. */
export function validatePasses(raw: unknown): PassesView | null {
  // `passes` must be a list, but its elements are not read: the app does not
  // show them, and a value the server adds to them later must not stop the read.
  if (
    !isObject(raw) ||
    raw.v !== 1 ||
    typeof raw.enabled !== 'boolean' ||
    !Array.isArray(raw.passes)
  )
    return null;
  const owner = validateOwner(raw.owner);
  if (owner === null) return null;
  if (!raw.enabled) {
    // A service that does not verify passes says so with `sales`, `products`
    // and `binding` null and `purchasable` false; `passes` may still list the
    // contract's passes.
    if (
      raw.sales !== null ||
      raw.products !== null ||
      raw.binding !== null ||
      raw.purchasable !== false
    )
      return null;
    return { kind: 'unavailable' };
  }
  const { sales, purchasable, binding, products } = raw;
  if (
    (sales !== 'open' && sales !== 'ended') ||
    typeof purchasable !== 'boolean' ||
    typeof binding !== 'string' ||
    !BINDING.test(binding) ||
    !isObject(products) ||
    !isProductId(products.ios) ||
    !isProductId(products.android)
  )
    return null;
  return {
    kind: 'enabled',
    sales,
    // `purchasable` while sales have ended reads as false instead of refusing
    // the answer, so a buy entry never comes from it. The canon keeps applying
    // purchases after sales end, and refusing the whole answer would stop that
    // over a field that only concerns the buy entry.
    purchasable: purchasable && sales === 'open',
    products: { ios: products.ios, android: products.android },
    ...(isObject(raw.weekProducts) &&
    isProductId(raw.weekProducts.ios) &&
    isProductId(raw.weekProducts.android)
      ? { weekProducts: { ios: raw.weekProducts.ios, android: raw.weekProducts.android } }
      : {}),
    ...(isObject(raw.shortProducts) &&
    isProductId(raw.shortProducts.ios) &&
    isProductId(raw.shortProducts.android)
      ? { shortProducts: { ios: raw.shortProducts.ios, android: raw.shortProducts.android } }
      : {}),
    binding,
    owner,
  };
}

/**
 * Reads the pass state of the owner's contract. The three answers the canon
 * gives for "no pass here" — `enabled: false`, 404 `not_found` (a service
 * without the route) and 404 `passes_disabled` — all resolve `unavailable`;
 * every other error is thrown unchanged for the caller to handle. The owner
 * screen treats a 401 as a refused owner key and shows nothing for any other
 * error (the canon's rule for the Web build: managed-clubs.md chapter 9
 * 「販売を終えるとき」), never retrying on any build (chapter 7
 * 「ビルドでの有効化と読み取りのきっかけ」); a
 * caller may instead show the version line for `unsupported_server` (club.md
 * §10) or offer a retry.
 */
export async function fetchPasses(
  origin: string,
  ownerToken: string,
  fetchImpl?: typeof fetch,
): Promise<PassesView> {
  if (import.meta.env.MODE === 'web') return { kind: 'unavailable' };
  assertManagedOrigin(origin);
  const request = createApiRequest(origin, ownerToken, fetchImpl);
  let raw: unknown;
  try {
    raw = await request('GET', '/managed/passes');
  } catch (error) {
    if (
      error instanceof ClubApiError &&
      (error.code === 'not_found' || error.code === 'passes_disabled')
    )
      return { kind: 'unavailable' };
    throw error;
  }
  const view = validatePasses(raw);
  if (view === null) throw new ClubApiError('malformed_response', 0);
  return view;
}
