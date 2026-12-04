import { publicKeyValid, verifyValue } from './auth';
import { failure, type Env } from './env';
import { GAME_CAPACITY, PUBLIC, ticketValid, type QuotaKind, type Ticket } from './publicPolicy';
import { object } from './policy';
import { limitedBody } from './http';
import {
  onlineContext,
  onlineEnabled,
  refuseWhenStopped,
  verifyOnlineActor,
  type OnlineContext,
} from './onlineRoutes';

export async function publicRoute(
  request: Request,
  env: Env,
  ip: string,
): Promise<Response | null> {
  const original = new URL(request.url).pathname;
  const scoped = original.startsWith('/v2/lobbies');
  const path = scoped ? original.replace('/v2/', '/v1/') : original;
  if (!path.startsWith('/v1/lobbies')) return null;
  if (scoped && !onlineEnabled(env)) return failure('disabled', 503);
  if (!scoped && env.ONLINE_ENABLED === '1') return failure('club-required', 426);
  let context: OnlineContext | null = null;
  let body: Record<string, unknown> = {};
  if (request.method === 'POST') {
    try {
      const value = await limitedBody(request, 9000);
      if (!object(value)) return failure('body', 400);
      body = value;
    } catch {
      return failure('body', 400);
    }
  }
  let action: string,
    kind: QuotaKind,
    game: unknown = body.game,
    lobby = '',
    reservation = '',
    controlProtocol: string = PUBLIC.controlProtocol,
    ticket: Ticket | null = null;
  if (path === '/v1/lobbies' && request.method === 'POST') {
    action = 'create';
    kind = 'create';
  } else if (path === '/v1/lobbies/search' && request.method === 'POST') {
    action = 'search';
    kind = 'search';
  } else {
    const match =
      /^\/v1\/lobbies\/([a-z0-9-]+)\/([a-f0-9]{32})(?:\/(close|park|reservations)(?:\/([a-f0-9]{32})(?:\/(room|fulfill))?)?)?$/.exec(
        path,
      );
    if (!match) return failure('route', 404);
    game = match[1];
    lobby = match[2]!;
    reservation = match[4] ?? '';
    const socket =
      request.method === 'GET' &&
      request.headers.get('upgrade')?.toLowerCase() === 'websocket' &&
      !match[3];
    if (socket) {
      action = 'connect';
      kind = 'control';
    } else if (
      (match[3] === 'close' || (scoped && match[3] === 'park')) &&
      !reservation &&
      request.method === 'POST'
    ) {
      action = match[3];
      kind = 'control';
    } else if (match[3] === 'reservations' && !reservation && request.method === 'POST') {
      action = 'reserve';
      kind = 'reserve';
    } else if (reservation && match[5] && request.method === 'POST') {
      action = match[5];
      kind = 'control';
    } else if (reservation && !match[5] && request.method === 'GET') {
      action = 'poll';
      kind = 'poll';
    } else if (reservation && !match[5] && request.method === 'DELETE') {
      action = 'release';
      kind = 'control';
    } else return failure('method', 405);
    if (action !== 'reserve') {
      let token = '';
      if (socket) {
        const protocols = (request.headers.get('sec-websocket-protocol') ?? '')
          .split(',')
          .map((x) => x.trim());
        if (
          protocols.length === 2 &&
          (protocols[0] === PUBLIC.controlProtocol || protocols[0] === PUBLIC.controlProtocolV2) &&
          protocols[1]?.startsWith('sg-token.')
        ) {
          token = protocols[1].slice(9);
          controlProtocol = protocols[0]!;
        }
      } else
        token = scoped
          ? (request.headers.get('x-lobby-token') ?? '')
          : (/^Bearer ([A-Za-z0-9_.-]+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ??
            '');
      const value = await verifyValue(token, env.SIGNING_SECRET, 2048);
      if (
        !ticketValid(value, Date.now(), action === 'close') ||
        value.game !== game ||
        value.lobby !== lobby
      )
        return failure('credential', 401);
      ticket = value;
      if (scoped) {
        if (!ticket.online) return failure('credential', 401);
        context = socket
          ? await verifyOnlineActor(ticket.online, env)
          : await onlineContext(request, env);
        if (
          ticket.online.accountId !== context.actor.accountId ||
          ticket.online.clubId !== context.actor.clubId ||
          ticket.online.memberId !== context.actor.memberId ||
          ticket.online.epoch !== context.actor.epoch
        )
          return failure('credential', 401);
      } else if (ticket.online) return failure('credential', 401);
      if (!['poll', 'release'].includes(action) && ticket.kind !== 'lobby')
        return failure('role', 403);
      if (ticket.kind === 'reservation' && ticket.id !== reservation)
        return failure('credential', 401);
    }
  }
  if (scoped && !context) context = await onlineContext(request, env);
  if (context && (action === 'create' || action === 'reserve')) refuseWhenStopped(context);
  if (
    !(scoped && action === 'search' && game === null) &&
    (typeof game !== 'string' || !Object.hasOwn(GAME_CAPACITY, game))
  )
    return failure('game', 400);
  if (
    context?.membership.allowedGameIds &&
    typeof game === 'string' &&
    !context.membership.allowedGameIds.includes(game)
  )
    return failure('game', 403);
  if (action === 'create' && !(await publicKeyValid(body.hostKey))) return failure('key', 400);
  if (
    action === 'reserve' &&
    (!(await publicKeyValid(body.guestKey)) || !(await publicKeyValid(body.exchangeKey)))
  )
    return failure('key', 400);
  if (action === 'fulfill' && !(await publicKeyValid(body.exchangeKey))) return failure('key', 400);
  const quota = await env.ADMISSION.get(env.ADMISSION.idFromName('remote-beta-budget-v1')).fetch(
    new Request('https://internal/quota', {
      headers: { 'x-admission-key': ip, 'x-quota-kind': kind },
    }),
  );
  if (!quota.ok) return failure('rate', 429);
  const directory = context
    ? `club:${env.ONLINE_ENVIRONMENT === 'test' ? 'test' : 'production'}:${context.actor.clubId}`
    : String(game);
  return env.DIRECTORY.get(env.DIRECTORY.idFromName(directory)).fetch(
    new Request(`https://internal/${action}`, {
      method: action === 'connect' ? 'GET' : 'POST',
      headers: {
        'x-game': game === null ? '' : String(game),
        'x-lobby': lobby,
        'x-reservation': reservation,
        'x-ticket': JSON.stringify(ticket),
        'x-ip': ip,
        ...(context
          ? {
              'x-online': JSON.stringify(context.actor),
              'x-allowed-games': JSON.stringify(context.membership.allowedGameIds),
            }
          : {}),
        ...(action === 'connect'
          ? { Upgrade: 'websocket', 'x-control-protocol': controlProtocol }
          : {}),
      },
      ...(action === 'connect' ? {} : { body: JSON.stringify(body) }),
    }),
  );
}
