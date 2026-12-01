import { publicKeyValid, verifyValue } from './auth';
import { failure, type Env } from './env';
import { GAME_CAPACITY, PUBLIC, ticketValid, type QuotaKind, type Ticket } from './publicPolicy';
import { object } from './policy';
import { limitedBody } from './http';

export async function publicRoute(
  request: Request,
  env: Env,
  ip: string,
): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/v1/lobbies')) return null;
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
    ticket: Ticket | null = null;
  if (path === '/v1/lobbies' && request.method === 'POST') {
    action = 'create';
    kind = 'create';
  } else if (path === '/v1/lobbies/search' && request.method === 'POST') {
    action = 'search';
    kind = 'search';
  } else {
    const match =
      /^\/v1\/lobbies\/([a-z0-9-]+)\/([a-f0-9]{32})(?:\/(close|reservations)(?:\/([a-f0-9]{32})(?:\/(room|fulfill))?)?)?$/.exec(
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
    } else if (match[3] === 'close' && request.method === 'POST') {
      action = 'close';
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
          protocols[0] === PUBLIC.controlProtocol &&
          protocols[1]?.startsWith('sg-token.')
        )
          token = protocols[1].slice(9);
      } else
        token =
          /^Bearer ([A-Za-z0-9_.-]+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
      const value = await verifyValue(token, env.SIGNING_SECRET);
      if (
        !ticketValid(value, Date.now(), action === 'close') ||
        value.game !== game ||
        value.lobby !== lobby
      )
        return failure('credential', 401);
      ticket = value;
      if (!['poll', 'release'].includes(action) && ticket.kind !== 'lobby')
        return failure('role', 403);
      if (ticket.kind === 'reservation' && ticket.id !== reservation)
        return failure('credential', 401);
    }
  }
  if (typeof game !== 'string' || !Object.hasOwn(GAME_CAPACITY, game)) return failure('game', 400);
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
  return env.DIRECTORY.get(env.DIRECTORY.idFromName(game)).fetch(
    new Request(`https://internal/${action}`, {
      method: action === 'connect' ? 'GET' : 'POST',
      headers: {
        'x-game': game,
        'x-lobby': lobby,
        'x-reservation': reservation,
        'x-ticket': JSON.stringify(ticket),
        'x-ip': ip,
        ...(action === 'connect' ? { Upgrade: 'websocket' } : {}),
      },
      ...(action === 'connect' ? {} : { body: JSON.stringify(body) }),
    }),
  );
}
