import { signValue, verifyValue } from './auth';
import { failure, json, type Env } from './env';
import { limitedBody } from './http';
import { object } from './policy';
import { onlineLedger } from './onlineLedger';
import { actorValid, type OnlineActor } from './onlineIdentity';
import {
  checkMemberships,
  clubEndpoint,
  verifyMembership,
  type VerifiedMembership,
} from './onlineMembership';
import { unitComponent, verifyRewardCallback } from './rewardVerification';
import { purchaseAccount } from './purchaseRoutes';

export class OnlineAccessError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}
function denied(code: string, status = 403): never {
  throw new OnlineAccessError(code, status);
}
async function read(response: Response): Promise<Record<string, unknown>> {
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok)
    denied(typeof body.error === 'string' ? body.error : 'unavailable', response.status);
  return body;
}
export function onlineEnabled(env: Env): boolean {
  return env.ONLINE_ENABLED === '1' && !!env.ONLINE;
}
const bearer = (request: Request) =>
  /^Bearer ([A-Za-z0-9_.-]{1,2048})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
export async function accountIdentity(request: Request, env: Env): Promise<string> {
  const value = await verifyValue(bearer(request), env.SIGNING_SECRET);
  if (
    !object(value) ||
    value.v !== 1 ||
    value.kind !== 'online-account' ||
    typeof value.id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(value.id)
  )
    denied('credential', 401);
  return value.id;
}
export interface OnlineContext {
  actor: OnlineActor;
  membership: VerifiedMembership;
  clubStopped: boolean;
}
export function refuseWhenStopped(context: OnlineContext): void {
  if (context.clubStopped) denied('club-stopped');
}
export async function verifyOnlineActor(actor: OnlineActor, env: Env): Promise<OnlineContext> {
  if (!onlineEnabled(env) || !actorValid(actor)) denied('disabled', 503);
  const stored = (await read(
    await onlineLedger(env, 'membership', { actor }),
  )) as unknown as VerifiedMembership;
  let current: Awaited<ReturnType<typeof checkMemberships>>;
  try {
    current = await checkMemberships(stored.endpoint, [actor.memberId], env);
  } catch {
    denied('club-unavailable', 503);
  }
  if (
    current.nativeClubId !== stored.nativeClubId ||
    !current.members.some((x) => x.id === actor.memberId)
  ) {
    await onlineLedger(env, 'deactivate', { actor });
    denied('membership');
  }
  const membership = {
    ...stored,
    nickname: current.members[0]!.nickname,
    allowedGameIds: current.allowedGameIds,
  };
  if (
    membership.nickname !== stored.nickname ||
    JSON.stringify(membership.allowedGameIds) !== JSON.stringify(stored.allowedGameIds)
  )
    await onlineLedger(env, 'refresh-membership', { actor, membership });
  return { actor, membership, clubStopped: current.stopped };
}
export async function onlineContext(request: Request, env: Env): Promise<OnlineContext> {
  const value = await verifyValue(bearer(request), env.SIGNING_SECRET);
  if (
    !object(value) ||
    value.v !== 1 ||
    value.kind !== 'online' ||
    !actorValid(value) ||
    !Number.isSafeInteger(value.expires) ||
    Number(value.expires) <= Date.now()
  )
    denied('credential', 401);
  return verifyOnlineActor(
    {
      accountId: value.accountId,
      clubId: value.clubId,
      memberId: value.memberId,
      epoch: value.epoch,
    },
    env,
  );
}
export function allowedRewardUnit(env: Env, platform: 'android' | 'ios'): string | null {
  const configured =
    env.ONLINE_ENVIRONMENT === 'test'
      ? platform === 'android'
        ? env.ADMOB_TEST_ANDROID_REWARDED_UNIT
        : env.ADMOB_TEST_IOS_REWARDED_UNIT
      : platform === 'android'
        ? env.ADMOB_ANDROID_REWARDED_UNIT
        : env.ADMOB_IOS_REWARDED_UNIT;
  if (env.ONLINE_ENVIRONMENT !== 'test' && configured?.startsWith('ca-app-pub-3940256099942544/'))
    return null;
  return unitComponent(configured);
}
export async function rewardCallbackRoute(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== '/v2/online/rewards/admob/ssv') return null;
  if (request.method !== 'GET') return failure('method', 405);
  if (!onlineEnabled(env) || env.SERVICE_ENABLED !== '1' || env.SIGNING_SECRET.length < 32)
    return failure('disabled', 503);
  const units = new Set(
    [allowedRewardUnit(env, 'android'), allowedRewardUnit(env, 'ios')].filter(
      (x): x is string => !!x,
    ),
  );
  if (!units.size) return failure('reward-unavailable', 503);
  // Observed AdMob console URL verification uses this synthetic unit/transaction.
  // Authenticate Google's entire query, but never pass a configuration probe to the ledger.
  const configurationProbe =
    url.searchParams.get('ad_unit') === '1234567890' &&
    url.searchParams.get('transaction_id') === '123456789';
  const reward = await verifyRewardCallback(
    url,
    configurationProbe ? new Set(['1234567890']) : units,
  );
  if (!reward) return failure('signature', 400);
  if (configurationProbe)
    return json({ verified: true, granted: false, kind: 'configuration-check' });
  return onlineLedger(env, 'grant-reward', { reward });
}
export async function onlineRoute(
  request: Request,
  env: Env,
  ip: string,
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/v2/online/')) return null;
  if (!onlineEnabled(env)) return failure('disabled', 503);
  let body: Record<string, unknown> = {};
  if (request.method === 'POST') {
    try {
      const value = await limitedBody(
        request,
        path === '/v2/online/purchases/verify' ? 34000 : 12000,
      );
      if (!object(value)) return failure('body', 400);
      body = value;
    } catch {
      return failure('body', 400);
    }
  }
  if (path === '/v2/online/account' && request.method === 'POST') {
    const quota = await env.ADMISSION.get(env.ADMISSION.idFromName('remote-beta-budget-v1')).fetch(
      new Request('https://internal/quota', {
        headers: { 'x-admission-key': ip, 'x-quota-kind': 'create' },
      }),
    );
    if (!quota.ok) return failure('rate', 429);
    return onlineLedger(env, 'bootstrap', { ...body, admissionKey: ip });
  }
  if (path === '/v2/online/balance' && request.method === 'GET')
    return purchaseAccount(env, await accountIdentity(request, env));
  if (path === '/v2/online/purchases/verify' && request.method === 'POST')
    return purchaseAccount(env, await accountIdentity(request, env), body);
  if (path === '/v2/online/account/deletion-request' && request.method === 'POST') {
    if (Object.keys(body).length) return failure('body', 400);
    return onlineLedger(env, 'deletion-request', {
      accountId: await accountIdentity(request, env),
    });
  }
  if (path.startsWith('/v2/online/support/')) {
    const supplied = bearer(request),
      expected = env.ONLINE_ERASURE_SECRET;
    if (!expected || expected.length < 32) return failure('disabled', 503);
    // HMAC verification compares the secret without data-dependent string equality.
    if (
      supplied.length < 32 ||
      !(await verifyValue(await signValue({ purpose: 'online-erasure' }, supplied), expected))
    )
      return failure('credential', 401);
    if (
      request.method !== 'POST' ||
      typeof body.requestCode !== 'string' ||
      !/^[a-f0-9]{64}$/.test(body.requestCode)
    )
      return failure('request', 400);
    if (path === '/v2/online/support/erasure-preview')
      return onlineLedger(env, 'erasure-preview', { requestCode: body.requestCode });
    if (path === '/v2/online/support/erase')
      return onlineLedger(env, 'erase', {
        requestCode: body.requestCode,
        confirmationToken: body.confirmationToken,
      });
    return failure('route', 404);
  }
  if (path === '/v2/online/session' && request.method === 'POST') {
    const accountId = await accountIdentity(request, env),
      endpoint = clubEndpoint(body.clubEndpoint, env);
    if (
      !endpoint ||
      typeof body.memberToken !== 'string' ||
      !/^[A-Za-z0-9_-]{20,100}$/.test(body.memberToken) ||
      body.consentVersion !== 1
    )
      return failure('body', 400);
    let membership: VerifiedMembership;
    try {
      membership = await verifyMembership(endpoint, body.memberToken, env);
    } catch (error) {
      return error instanceof Error && error.message === 'membership'
        ? failure('membership', 403)
        : failure('club-unavailable', 503);
    }
    return onlineLedger(env, 'session', { accountId, membership });
  }
  if (path === '/v2/online/rewards' && request.method === 'POST') {
    const accountId = await accountIdentity(request, env);
    if (body.platform !== 'android' && body.platform !== 'ios') return failure('body', 400);
    const unit = allowedRewardUnit(env, body.platform);
    if (!unit) return failure('reward-unavailable', 503);
    return onlineLedger(env, 'prepare-reward', { accountId, unit });
  }
  const reward = /^\/v2\/online\/rewards\/([a-f0-9]{32})$/.exec(path);
  if (reward && request.method === 'GET')
    return onlineLedger(env, 'reward-status', {
      accountId: await accountIdentity(request, env),
      rewardId: reward[1],
    });
  const context = await onlineContext(request, env),
    { actor, membership } = context;
  if (path === '/v2/online/membership' && request.method === 'DELETE')
    return onlineLedger(env, 'deactivate', { actor });
  if (path === '/v2/online/rankings' && request.method === 'GET') {
    const candidates = await read(await onlineLedger(env, 'ranking-candidates', { actor }));
    const ids = candidates.memberIds as string[];
    const checked = ids.length
      ? await checkMemberships(membership.endpoint, ids, env)
      : { members: [] };
    return onlineLedger(env, 'ranking', {
      actor,
      checkedIds: ids,
      activeIds: checked.members.map((m) => m.id),
      currentMembers: checked.members,
    });
  }
  if (path === '/v2/online/rounds' && request.method === 'POST') {
    refuseWhenStopped(context);
    if (
      typeof body.game !== 'string' ||
      (membership.allowedGameIds && !membership.allowedGameIds.includes(body.game))
    )
      return failure('game', 403);
    return onlineLedger(env, 'propose', { actor, proposal: body });
  }
  const round = /^\/v2\/online\/rounds\/([a-f0-9]{32})(?:\/(ready|commit|cancel|result))?$/.exec(
    path,
  );
  if (!round) return failure('route', 404);
  const action = round[2] ?? 'round',
    matchId = round[1]!;
  if (action === 'round' ? request.method !== 'GET' : request.method !== 'POST')
    return failure('method', 405);
  let activeIds: string[] | undefined,
    clubStopped = false;
  if (action === 'commit' || action === 'result') {
    const roster = await read(await onlineLedger(env, 'round-members', { actor, matchId }));
    const checked = await checkMemberships(membership.endpoint, roster.members as string[], env);
    if (
      checked.nativeClubId !== membership.nativeClubId ||
      (checked.allowedGameIds && !checked.allowedGameIds.includes(String(roster.game)))
    )
      return failure('membership', 403);
    activeIds = checked.members.map((m) => m.id);
    clubStopped = checked.stopped;
    if ((roster.members as string[]).some((id) => !activeIds!.includes(id)))
      return failure('membership', 403);
  }
  return onlineLedger(env, action, {
    actor,
    matchId,
    activeIds,
    ...(action === 'commit' ? { clubStopped } : {}),
    ...(action === 'result' ? { result: body } : {}),
  });
}
