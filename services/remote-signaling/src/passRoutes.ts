import { secretMatches } from './auth';
import { failure, json, type Env } from './env';
import { limitedBody } from './http';
import { onlineLedger } from './onlineLedger';
import {
  PASS_PATH,
  PassBudgetExhausted,
  passRequest,
  verifyPass,
  type PassRequest,
} from './passVerification';
import { PurchaseError } from './purchaseVerification';

export function passVerificationConfigured(env: Env): boolean {
  const secret = env.PASS_VERIFICATION_SECRET;
  return (
    env.PASS_VERIFICATION_ENABLED === '1' &&
    !!env.ONLINE &&
    typeof secret === 'string' &&
    /^[A-Za-z0-9_.-]{32,2048}$/.test(secret) &&
    secret !== env.SIGNING_SECRET &&
    secret !== env.CLUB_VERIFICATION_SECRET &&
    secret !== env.ONLINE_ERASURE_SECRET
  );
}

/** Server-to-server lookup for the club. Once the path matches, nothing falls through. */
export async function passVerificationRoute(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== PASS_PATH) return null;
  try {
    if (!passVerificationConfigured(env)) return failure('disabled', 503);
    // Browsers always send Origin on a cross-origin POST; the club's binding call sends none.
    if (request.headers.has('origin')) return failure('origin', 403);
    if (request.method !== 'POST') return failure('method', 405);
    if (url.search) return failure('query', 400);
    const supplied =
      /^Bearer ([A-Za-z0-9_.-]{1,2048})$/.exec(request.headers.get('authorization') ?? '')?.[1] ??
      '';
    if (!(await secretMatches(supplied, env.PASS_VERIFICATION_SECRET!, 'store-pass-verification')))
      return failure('credential', 401);
    let body: PassRequest;
    try {
      const value = await limitedBody(request, 34000);
      if (!passRequest(value)) return failure('body', 400);
      body = value;
    } catch {
      return failure('body', 400);
    }
    const charge = async () => {
      const response = await onlineLedger(env, 'pass-budget', { kind: body.kind });
      if (response.status === 429) throw new PassBudgetExhausted();
      if (!response.ok) throw new PurchaseError('purchase-unavailable');
    };
    return json(await verifyPass(body, env, { charge }));
  } catch (error) {
    if (error instanceof PassBudgetExhausted) return failure('budget', 429);
    if (error instanceof PurchaseError && error.code === 'purchase-invalid')
      return failure('purchase-invalid', 400);
    if (error instanceof PurchaseError && error.code === 'purchase-not-found')
      return failure('purchase-not-found', 404);
    return failure('purchase-unavailable', 503);
  }
}
