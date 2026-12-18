import { admissionKey, randomId, signCredential, verifyCredential } from './auth';
import { failure, json, type Env } from './env';
import { exactKeys, LIMITS, object, ORIGINS, PROTOCOL, type Credential } from './policy';
import { invitePage } from './invite';
import { publicRoute } from './publicRoutes';
import { onlinePushRoute } from './onlinePush';
import { PASS_PATH } from './passVerification';
import { passVerificationConfigured, passVerificationRoute } from './passRoutes';
import {
  onlineRoute,
  rewardCallbackRoute,
  onlineEnabled,
  verifyOnlineActor,
  OnlineAccessError,
} from './onlineRoutes';
export { Admission } from './admission';
export { SignalingRoom } from './room';
export { PublicDirectory } from './directory';
export { OnlineLedger } from './onlineLedger';
export { PushRegistry } from './pushRegistry';

async function limitedBody(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body)
    throw new Error('body');
  const reader = request.body.getReader();
  let length = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > LIMITS.createBodyBytes) {
      await reader.cancel();
      throw new Error('body');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function tokenFor(request: Request, socket: boolean): string | null {
  if (!socket)
    return (
      /^Bearer ([A-Za-z0-9_.-]+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? null
    );
  const protocols = (request.headers.get('sec-websocket-protocol') ?? '')
    .split(',')
    .map((p) => p.trim());
  if (protocols.length !== 2 || protocols[0] !== PROTOCOL || !protocols[1]?.startsWith('sg-token.'))
    return null;
  return protocols[1].slice('sg-token.'.length);
}
async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const pass = await passVerificationRoute(request, env);
  if (pass) return pass;
  const reward = await rewardCallbackRoute(request, env);
  if (reward) return reward;
  if (request.method === 'GET' && url.pathname === '/invite' && !url.search) return invitePage();
  if (request.method === 'GET' && url.pathname === '/health' && !url.search) {
    return json({
      service: 'simple-games-remote-beta',
      version: 3,
      enabled: env.SERVICE_ENABLED === '1',
      onlineEnabled: onlineEnabled(env),
      passVerificationEnabled: passVerificationConfigured(env),
    });
  }
  const origin = request.headers.get('origin');
  if (!origin || !ORIGINS.has(origin)) return failure('origin', 403);
  if (url.search) return failure('query', 400);
  if (request.method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Lobby-Token',
        'Access-Control-Max-Age': '600',
      },
    });
  if (env.SERVICE_ENABLED !== '1' || !env.SIGNING_SECRET || env.SIGNING_SECRET.length < 32)
    return failure('disabled', 503);
  const now = Date.now();
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const ipKey = await admissionKey(ip, env.SIGNING_SECRET, Math.floor(now / 3_600_000));
  if (!(await env.EDGE_RATE.limit({ key: ipKey })).success) return failure('rate', 429);
  const pushResponse = await onlinePushRoute(request, env);
  if (pushResponse) return pushResponse;
  const onlineResponse = await onlineRoute(request, env, ipKey);
  if (onlineResponse) return onlineResponse;
  const publicResponse = await publicRoute(request, env, ipKey);
  if (publicResponse) return publicResponse;
  if (url.pathname === '/v1/rooms') {
    if (env.ONLINE_ENABLED === '1') return failure('club-required', 426);
    if (request.method !== 'POST') return failure('method', 405);
    let body: unknown;
    try {
      body = await limitedBody(request);
    } catch {
      return failure('body', 400);
    }
    if (
      !object(body) ||
      !exactKeys(body, ['v', 'seat']) ||
      body.v !== 2 ||
      !Number.isInteger(body.seat) ||
      Number(body.seat) < 1 ||
      Number(body.seat) > 3
    )
      return failure('body', 400);
    const admitted = await env.ADMISSION.get(
      env.ADMISSION.idFromName('remote-beta-budget-v1'),
    ).fetch(
      new Request('https://internal/admit', {
        headers: { 'x-admission-key': ipKey },
      }),
    );
    if (!admitted.ok) return failure('capacity', 429);
    const id = randomId();
    const base = {
      v: 2 as const,
      room: id,
      seat: Number(body.seat),
      created: now,
      expires: now + LIMITS.roomMs,
    };
    const host: Credential = { ...base, role: 'host' };
    const guest: Credential = { ...base, role: 'guest' };
    const initialized = await env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(
      new Request('https://internal/init', {
        headers: { 'x-credential': JSON.stringify(host) },
      }),
    );
    if (!initialized.ok) return failure('unavailable', 503);
    const [hostToken, guestToken] = await Promise.all([
      signCredential(host, env.SIGNING_SECRET),
      signCredential(guest, env.SIGNING_SECRET),
    ]);
    return json(
      {
        v: 2,
        id,
        hostToken,
        guestToken,
        expires: base.expires,
        inviteExpires: now + LIMITS.inviteMs,
      },
      201,
    );
  }
  const id = /^\/v1\/rooms\/([a-f0-9]{32})$/.exec(url.pathname)?.[1];
  if (!id) return failure('route', 404);
  const socket =
    request.method === 'GET' && request.headers.get('upgrade')?.toLowerCase() === 'websocket';
  if (!socket && request.method !== 'DELETE') return failure('method', 405);
  const token = tokenFor(request, socket);
  const credential = token ? await verifyCredential(token, env.SIGNING_SECRET, now) : null;
  if (!credential || credential.room !== id) return failure('credential', 401);
  if (credential.online) await verifyOnlineActor(credential.online, env);
  if (!socket && credential.role !== 'host') return failure('role', 403);
  return env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(
    new Request(`https://internal/${socket ? 'connect' : 'end'}`, {
      headers: {
        'x-credential': JSON.stringify(credential),
        ...(socket ? { Upgrade: 'websocket' } : {}),
      },
    }),
  );
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    let response: Response;
    try {
      response = await route(request, env);
    } catch (error) {
      response =
        error instanceof OnlineAccessError
          ? failure(error.code, error.status)
          : failure('unavailable', 503);
    }
    const origin = request.headers.get('origin');
    if (
      origin &&
      ORIGINS.has(origin) &&
      response.status !== 101 &&
      new URL(request.url).pathname !== PASS_PATH
    ) {
      // DO subrequest response headers are immutable. WebSockets do not use CORS
      // and must retain the original response with its attached socket.
      const headers = new Headers(response.headers);
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Vary', 'Origin');
      response = new Response(response.body, { status: response.status, headers });
    }
    return response;
  },
} satisfies ExportedHandler<Env>;
