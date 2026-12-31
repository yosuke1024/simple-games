import { exactKeys, object, LIMITS } from './policy';
import { actorValid, type OnlineActor } from './onlineIdentity';
/** Must match the app's Session wire protocol; independent of signaling v2. */
export const PUBLIC_GAME_PROTOCOL = 7;
export const PUBLIC = {
  ttl: 90_000,
  lifetime: 600_000,
  reservation: 90_000,
  onlineReservation: 150_000,
  hostReturnWait: 120_000,
  maxLobbies: 50,
  maxReservations: 12,
  controlProtocol: 'sg-lobby.v1',
  controlProtocolV2: 'sg-lobby.v2',
  notificationInterval: 5000,
  notificationAttempts: 3,
  controlBurstV2: 16,
  parkMs: 300000,
  envelope: 8192,
} as const;
/** Before v2.0.1 the all-game parser rejected the entire response on any unknown game. */
export const LEGACY_SEARCH_GAMES: readonly string[] = [
  'ludo',
  'hearts',
  'backgammon',
  'ridge-cannons',
  'fleet-search',
  'chain-territory',
  'daifugo',
  'sevens',
  'old-maid',
  'crazy-eights',
  'durak',
  'spades',
  'texas-holdem',
  'blackjack',
  'indian-rummy',
  'yacht',
  'reversi',
  'connect-four',
  'gomoku',
  'checkers',
  'gin-rummy',
  'mancala',
  'dominoes',
  'dots-and-boxes',
  'chess',
  'nested-tic-tac-toe',
  'scopa',
  'nim',
];
export const GAME_CAPACITY: Record<string, number> = Object.fromEntries(
  [...LEGACY_SEARCH_GAMES, 'mini-golf', 'go-9x9', 'shogi', 'koi-koi'].map((game) => [
    game,
    [
      'ludo',
      'hearts',
      'daifugo',
      'sevens',
      'old-maid',
      'crazy-eights',
      'spades',
      'texas-holdem',
      'blackjack',
      'indian-rummy',
    ].includes(game)
      ? 4
      : 2,
  ]),
);
export function seatsValid(value: unknown, capacity: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length < capacity &&
    new Set(value).size === value.length &&
    value.every((seat) => Number.isInteger(seat) && seat >= 1 && seat < capacity)
  );
}
export interface Ticket {
  v: 1;
  kind: 'lobby' | 'reservation';
  game: string;
  id: string;
  lobby: string;
  created: number;
  expires: number;
  online?: OnlineActor;
}
export function ticketValid(value: unknown, now: number, closeOnly = false): value is Ticket {
  if (
    !object(value) ||
    !exactKeys(value, [
      'v',
      'kind',
      'game',
      'id',
      'lobby',
      'created',
      'expires',
      ...(value.online === undefined ? [] : ['online']),
    ])
  )
    return false;
  return (
    (value.online === undefined || actorValid(value.online)) &&
    value.v === 1 &&
    (value.kind === 'lobby' || value.kind === 'reservation') &&
    typeof value.game === 'string' &&
    Object.hasOwn(GAME_CAPACITY, value.game) &&
    typeof value.id === 'string' &&
    /^[a-f0-9]{32}$/.test(value.id) &&
    typeof value.lobby === 'string' &&
    /^[a-f0-9]{32}$/.test(value.lobby) &&
    Number.isSafeInteger(value.created) &&
    Number(value.created) <= now + 5000 &&
    Number.isSafeInteger(value.expires) &&
    (Number(value.expires) > now ||
      (closeOnly && value.kind === 'lobby' && now < Number(value.created) + LIMITS.roomMs)) &&
    Number(value.expires) <= Number(value.created) + PUBLIC.lifetime
  );
}
export const QUOTAS = {
  create: [4, 30],
  search: [12, 300],
  reserve: [6, 100],
  poll: [40, 2000],
  control: [60, 2000],
} as const;
export type QuotaKind = keyof typeof QUOTAS;
export interface Quota {
  minute: number;
  total: number;
  ips: Record<string, number>;
}
export function applyQuota(
  previous: Quota | undefined,
  kind: QuotaKind,
  ip: string,
  now: number,
): Quota | null {
  const minute = Math.floor(now / 60_000);
  const next =
    previous?.minute === minute
      ? { ...previous, ips: { ...previous.ips } }
      : { minute, total: 0, ips: {} };
  const [perIp, global] = QUOTAS[kind];
  if (next.total >= global || (next.ips[ip] ?? 0) >= perIp) return null;
  next.total++;
  next.ips[ip] = (next.ips[ip] ?? 0) + 1;
  return next;
}
