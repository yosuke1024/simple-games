import { failure, json, type Env } from './env';
import { onlineLedger } from './onlineLedger';
import type { OnlineAccount } from './onlineTypes';
import type { PurchaseRefresh } from './purchaseLedger';
import {
  openPurchaseReference,
  PurchaseError,
  purchaseProof,
  sealPurchaseReference,
  verifyPurchase,
} from './purchaseVerification';

/** Provider I/O stays outside the serialized ledger: a five-second store outage
 * cannot stall unrelated matchmaking/credits. Commit validates the binding again.
 */
export async function purchaseAccount(
  env: Env,
  accountId: string,
  proof?: unknown,
): Promise<Response> {
  if (proof !== undefined && !purchaseProof(proof)) return failure('body', 400);
  const prepared = await onlineLedger(env, 'purchase-prepare', {
    accountId,
    claim: proof !== undefined,
  });
  if (!prepared.ok) return prepared;
  const state = (await prepared.json()) as {
    cached: boolean;
    limited?: boolean;
    account: OnlineAccount;
    lookup?: PurchaseRefresh;
  };
  if (state.cached) {
    if (state.limited && proof !== undefined) return failure('rate', 429);
    return json({ v: 1, account: state.account });
  }
  try {
    const lookup =
      proof ??
      (state.lookup && {
        ...state.lookup,
        reference: await openPurchaseReference(
          state.lookup.reference,
          state.lookup.id,
          env.SIGNING_SECRET,
        ),
      });
    if (!lookup) return failure('purchase-unavailable', 503);
    const purchase = await verifyPurchase(lookup as Parameters<typeof verifyPurchase>[0], env);
    const reference = await sealPurchaseReference(
      purchase.reference,
      purchase.id,
      env.SIGNING_SECRET,
    );
    return onlineLedger(env, 'purchase-commit', {
      accountId,
      purchase: { ...purchase, reference: '' },
      reference,
      ...(proof === undefined ? { refresh: state.lookup } : {}),
    });
  } catch (error) {
    // A network/provider error is not proof of refund. Return the unchanged,
    // bounded server benefit for refresh; initial verification remains explicit.
    if (proof === undefined) return onlineLedger(env, 'balance', { accountId });
    return failure(
      error instanceof PurchaseError ? error.code : 'purchase-unavailable',
      error instanceof PurchaseError && error.code === 'purchase-invalid' ? 400 : 503,
    );
  }
}
