import type { Env } from './env';
import { object } from './policy';

export interface VerifiedMembership {
  endpoint: string;
  clubId: string;
  nativeClubId: string;
  memberId: string;
  nickname: string;
  allowedGameIds: string[] | null;
}
export function clubEndpoint(value: unknown, env: Env): string | null {
  if (typeof value !== 'string' || value.length > 256) return null;
  try {
    const url = new URL(value);
    const allowed = (env.ONLINE_CLUB_ORIGINS ?? 'https://club.pixapps.ai')
      .split(',')
      .map((x) => x.trim());
    if (
      !allowed.includes(url.origin) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/(?:clubs\/c_[A-Za-z0-9_-]{1,80})?$/.test(url.pathname) ||
      (url.protocol !== 'https:' &&
        !(
          env.ONLINE_ENVIRONMENT === 'test' &&
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)
        ))
    )
      return null;
    return url.origin + (url.pathname === '/' ? '' : url.pathname);
  } catch {
    return null;
  }
}
export async function digestId(value: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
  );
  return [...hash]
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}
function common(value: unknown): { nativeClubId: string; allowedGameIds: string[] | null } | null {
  if (
    !object(value) ||
    value.v !== 1 ||
    !object(value.club) ||
    typeof value.club.id !== 'string' ||
    !/^c_[A-Za-z0-9_-]{1,80}$/.test(value.club.id)
  )
    return null;
  const games = value.allowedGameIds;
  if (
    games !== null &&
    (!Array.isArray(games) ||
      games.length > 128 ||
      games.some((game) => typeof game !== 'string' || !/^[a-z0-9-]{1,64}$/.test(game)))
  )
    return null;
  return { nativeClubId: value.club.id, allowedGameIds: games as string[] | null };
}
async function read(response: Response): Promise<unknown> {
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403 ? 'membership' : 'club-unavailable',
    );
  const text = await response.text();
  if (text.length > 32768) throw new Error('club-unavailable');
  return JSON.parse(text);
}
export async function verifyMembership(
  endpoint: string,
  memberToken: string,
  env: Env,
): Promise<VerifiedMembership> {
  const value = await read(
    await fetch(`${endpoint}/api/v1/online-membership`, {
      headers: { Authorization: `Bearer ${memberToken}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    }),
  );
  const shape = common(value);
  if (
    !shape ||
    !object(value) ||
    !object(value.member) ||
    typeof value.member.id !== 'string' ||
    !/^m_[A-Za-z0-9_-]{1,80}$/.test(value.member.id) ||
    typeof value.member.nickname !== 'string' ||
    value.member.nickname.length > 100
  )
    throw new Error('club-unavailable');
  return {
    endpoint,
    ...shape,
    clubId: await digestId(`${endpoint}|${shape.nativeClubId}`),
    memberId: value.member.id,
    nickname: value.member.nickname,
  };
}
export async function checkMemberships(
  endpoint: string,
  memberIds: string[],
  env: Env,
): Promise<{
  nativeClubId: string;
  allowedGameIds: string[] | null;
  members: Array<{ id: string; nickname: string }>;
  stopped: boolean;
}> {
  if (
    !clubEndpoint(endpoint, env) ||
    !env.CLUB_VERIFICATION_SECRET ||
    env.CLUB_VERIFICATION_SECRET.length < 32
  )
    throw new Error('club-unavailable');
  const value = await read(
    await fetch(`${endpoint}/api/v1/online-membership/status`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.CLUB_VERIFICATION_SECRET}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ memberIds }),
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    }),
  );
  const shape = common(value);
  if (
    !shape ||
    !object(value) ||
    !Array.isArray(value.members) ||
    value.members.length > memberIds.length
  )
    throw new Error('club-unavailable');
  const members = value.members.map((member) => {
    if (
      !object(member) ||
      typeof member.id !== 'string' ||
      !memberIds.includes(member.id) ||
      typeof member.nickname !== 'string' ||
      member.nickname.length > 100
    )
      throw new Error('club-unavailable');
    return { id: member.id, nickname: member.nickname };
  });
  if (new Set(members.map((x) => x.id)).size !== members.length)
    throw new Error('club-unavailable');
  return { ...shape, members, stopped: object(value.club) && value.club.stopped === true };
}
