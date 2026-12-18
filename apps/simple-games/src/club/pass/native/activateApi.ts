/**
 * `POST /managed/passes/activate` and `POST /managed/passes/recover`
 * (managed-clubs.md chapter 9 「パスの API」), and the reading of their answers
 * into what the app does next. For the native build: only a native store
 * purchase produces a proof to send. Keeping this file out of the Web build is
 * the job of the code that loads it; nothing in this file enforces it. One call
 * is one request: no retry and no timer of its own;
 * a send again is the owner's action (the canon's 「もう一度試す」).
 */
import { createApiRequest } from '../../api/client';
import { ClubApiError, type ClubErrorCode } from '../../api/errors';
import { assertManagedOrigin, ownerSpaceValidator, type OwnerSpace } from '../../api/managed';
import { isObject } from '../../api/managementTypes';

/**
 * The server gives its purchase verification up to 25 s and then does its own
 * work (`activate` re-reads every ready Club of the contract; `recover`
 * replaces the keys of each of them), so 10 s would report "try again" for
 * purchases already applied.
 * 35 s leaves room for that; it is not a guarantee. An answer that arrives after
 * it is lost to this call: a purchase `activate` applied answers
 * `already-applied` on the next send; after a `recover` that succeeded, the key
 * was replaced and the owner recovers again (that uses another of the day's
 * reissues).
 */
export const PASS_REQUEST_TIMEOUT_MS = 35_000;

/**
 * A new owner key as `recover` accepts it: 16–128 characters (what the stored
 * owner key accepts) of printable ASCII without a space. A key the
 * `Authorization` header cannot carry would be stored in place of one that
 * can: a line break inside it, or a character above U+00FF, makes `fetch`
 * throw, so every later owner request would fail before it is sent; a space or
 * a line break at its end is stripped from the header, so the server would be
 * sent another key. The server issues base64url keys.
 */
const OWNER_KEY = /^[\x21-\x7E]{16,128}$/;

export type PassProof =
  { platform: 'ios'; signedTransaction: string } | { platform: 'android'; purchaseToken: string };
export type ActivateRequest =
  | { platform: 'ios'; signedTransaction: string }
  | { platform: 'android'; purchaseToken: string; preconsume?: boolean };

export type ActivateOutcome =
  | { kind: 'applied' | 'already-applied'; space: OwnerSpace | null }
  | { kind: 'pending' }
  | { kind: 'revoked' }
  | { kind: 'elsewhere'; appliedElsewhere: boolean }
  | { kind: 'unbound' }
  | { kind: 'invalid' }
  | { kind: 'disabled' }
  | { kind: 'unauthorized' }
  /**
   * The server speaks a Club API version this app does not know: the caller is
   * to show the version line and send nothing more to it (club.md §10). The
   * answer's status and body are not read, so nothing here says whether the
   * purchase was applied: it is to be neither acknowledged nor consumed.
   */
  | { kind: 'unsupported' }
  | { kind: 'temporary'; code: ClubErrorCode };

export type RecoverOutcome =
  | { kind: 'recovered'; ownerToken: string }
  | { kind: 'next'; revoked: boolean }
  | { kind: 'unavailable' }
  | { kind: 'stale' }
  | { kind: 'limited' }
  /**
   * The server speaks a Club API version this app does not know: the caller is
   * to show the version line and send nothing more to it (club.md §10). The
   * answer's status and body are not read, so nothing here says whether that
   * server replaced the owner key; if it did, the new key is lost.
   */
  | { kind: 'unsupported' }
  | { kind: 'temporary'; code: ClubErrorCode };

/**
 * The proof as the server takes it, built key by key: the server refuses any
 * key it does not know, so the caller's object is never spread into the body.
 * `preconsume: true` is the one addition, and only for an Android `activate`.
 */
function proofBody(proof: PassProof, preconsume: boolean): Record<string, unknown> {
  if (proof.platform === 'ios') {
    return { platform: 'ios', signedTransaction: proof.signedTransaction };
  }
  return preconsume
    ? { platform: 'android', purchaseToken: proof.purchaseToken, preconsume: true }
    : { platform: 'android', purchaseToken: proof.purchaseToken };
}

/** The canon's 「`POST /passes/activate`」 answers, for a known error code. */
function activateFailure(error: ClubApiError): ActivateOutcome {
  switch (error.code) {
    case 'pass_revoked':
      return { kind: 'revoked' };
    case 'pass_bound_elsewhere':
      // Missing reads as `false`: the reading that never leads to a consume.
      return { kind: 'elsewhere', appliedElsewhere: error.details?.appliedElsewhere === true };
    case 'pass_unbound':
      return { kind: 'unbound' };
    case 'purchase_invalid':
    case 'invalid_request':
    case 'too_large':
      return { kind: 'invalid' };
    case 'passes_disabled':
    case 'not_found':
      return { kind: 'disabled' };
    case 'unauthorized':
      return { kind: 'unauthorized' };
    case 'unsupported_server':
      return { kind: 'unsupported' };
    default:
      // 429, 500, 503 `pass_verification_unavailable`, no response, and any
      // other code: the purchase stays in the store; the owner sends it again.
      return { kind: 'temporary', code: error.code };
  }
}

/** The canon's 「`POST /passes/recover`」 answers, for a known error code. */
function recoverFailure(error: ClubApiError): RecoverOutcome {
  switch (error.code) {
    case 'invalid_request':
    case 'purchase_invalid':
    case 'too_large':
    case 'pass_not_found':
      return { kind: 'next', revoked: false };
    case 'pass_revoked':
      return { kind: 'next', revoked: true };
    case 'passes_disabled':
    case 'not_found':
      return { kind: 'unavailable' };
    case 'pass_proof_stale':
      return { kind: 'stale' };
    case 'recover_limited':
      return { kind: 'limited' };
    case 'unsupported_server':
      return { kind: 'unsupported' };
    default:
      // Including `unauthorized`: the route never answers 401, and if it does,
      // the owner-key handling of 401 must not run here. A temporary failure
      // stops the walk through the proofs; the owner retries the same proof.
      return { kind: 'temporary', code: error.code };
  }
}

/** A 2xx body that is not the canon's: the caller offers a retry. */
const malformed = (): { kind: 'temporary'; code: ClubErrorCode } => ({
  kind: 'temporary',
  code: 'malformed_response',
});

/**
 * Applies one store purchase to the owner's contract. A `ClubApiError` is read
 * into an outcome, never thrown; a wrong origin throws before any request (it
 * is not "this purchase cannot be applied").
 */
export async function activate(
  origin: string,
  ownerToken: string,
  request: ActivateRequest,
  fetchImpl?: typeof fetch,
): Promise<ActivateOutcome> {
  assertManagedOrigin(origin);
  const send = createApiRequest(origin, ownerToken, fetchImpl);
  const body = proofBody(request, request.platform === 'android' && request.preconsume === true);
  let raw: unknown;
  try {
    raw = await send('POST', '/managed/passes/activate', body, {
      timeoutMs: PASS_REQUEST_TIMEOUT_MS,
    });
  } catch (error) {
    if (error instanceof ClubApiError) return activateFailure(error);
    throw error;
  }
  // The transport does not expose a 2xx status, so 200 and 202 are told apart by `result`.
  if (!isObject(raw) || raw.v !== 1) return malformed();
  if (raw.result === 'pending') return { kind: 'pending' };
  if (raw.result !== 'applied' && raw.result !== 'already-applied') return malformed();
  // The purchase is applied whether or not the rest of the body reads: the
  // caller is to acknowledge it either way and read the owner screen again.
  let space: OwnerSpace | null;
  try {
    space = ownerSpaceValidator(origin)(raw);
  } catch {
    space = null;
  }
  return { kind: raw.result, space };
}

/**
 * Asks for a new owner key with a store purchase as the credential. No
 * `Authorization` header: the proof is the credential. `preconsume` is never
 * sent, whatever the object handed in carries.
 */
export async function recover(
  origin: string,
  proof: PassProof,
  fetchImpl?: typeof fetch,
): Promise<RecoverOutcome> {
  assertManagedOrigin(origin);
  const send = createApiRequest(origin, null, fetchImpl);
  let raw: unknown;
  try {
    raw = await send('POST', '/managed/passes/recover', proofBody(proof, false), {
      timeoutMs: PASS_REQUEST_TIMEOUT_MS,
    });
  } catch (error) {
    if (error instanceof ClubApiError) return recoverFailure(error);
    throw error;
  }
  // Only `result` and the key are read: the server has already replaced the
  // old key and returns the new one this once, so refusing the answer over
  // `v`, `owner` or `applied` would throw away the only copy of the new key.
  if (
    !isObject(raw) ||
    raw.result !== 'recovered' ||
    typeof raw.ownerToken !== 'string' ||
    !OWNER_KEY.test(raw.ownerToken)
  )
    return malformed();
  return { kind: 'recovered', ownerToken: raw.ownerToken };
}
