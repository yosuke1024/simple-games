import { isClubEndpoint } from '@/storage/schemas';
import { createApiRequest } from './client';
import { ClubApiError } from './errors';
import {
  isCount,
  isObject,
  isText,
  validateClubSettings,
  type ClubSettings,
} from './managementTypes';
import { validateJoinResponse, validateList, type JoinResponse } from './types';

export interface ManagedClub extends ClubSettings {
  id: string;
  name: string;
  endpoint: string;
  createdAt: string;
  memberCount: number;
  status: 'ready' | 'provisioning';
}
export interface OwnerSpace {
  owner: {
    id: string;
    plan: 'trial' | 'basic';
    graceUntil?: string;
    validUntil: string | null;
    status: 'active' | 'expired';
  };
  limits: { maxClubs: number; maxMembersPerClub: number };
  clubs: ManagedClub[];
  benefits: {
    adRemoval: {
      requiredMembers: 50;
      graceUntil?: string;
      memberCount: number;
      active: boolean;
      validUntil: string | null;
    };
  };
}
export interface ManagedMembership extends JoinResponse {
  endpoint: string;
}
export interface DirectoryPage {
  clubs: ManagedClub[];
  nextCursor: string | null;
}

function check<T>(value: T | null): T {
  if (value === null) throw new ClubApiError('malformed_response', 0);
  return value;
}
function clubValidator(origin: string) {
  return (raw: unknown): ManagedClub | null => {
    const settings = validateClubSettings(raw);
    if (
      !settings ||
      !isObject(raw) ||
      !isText(raw.id) ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(raw.id) ||
      !isText(raw.name) ||
      !isText(raw.createdAt) ||
      !isCount(raw.memberCount) ||
      !['ready', 'provisioning'].includes(raw.status as string)
    )
      return null;
    // Never send member credentials to a URL supplied by an unexpected host/path.
    const endpoint = `${origin}/clubs/${raw.id}`;
    if (raw.endpoint !== endpoint || !isClubEndpoint(endpoint)) return null;
    return {
      ...settings,
      id: raw.id,
      name: raw.name,
      endpoint,
      createdAt: raw.createdAt,
      memberCount: raw.memberCount,
      status: raw.status as ManagedClub['status'],
    };
  };
}
/** Throws `invalid_request` (status 0) unless `origin` is a bare Club origin: the owner key goes nowhere else. */
export function assertManagedOrigin(origin: string): void {
  if (!isClubEndpoint(origin) || new URL(origin).origin !== origin)
    throw new ClubApiError('invalid_request', 0);
}

/** The `owner` object of `GET /owner` (and of `GET /passes`), or null. */
export function validateOwner(raw: unknown): OwnerSpace['owner'] | null {
  if (!isObject(raw)) return null;
  const expires = raw.validUntil;
  // Only a Trial may run without an expiry; any expiry must be a time Date.parse can read.
  const validExpiry =
    (raw.plan === 'trial' && expires === null) ||
    (isText(expires) && Number.isFinite(Date.parse(expires)));
  if (
    !isText(raw.id) ||
    (raw.plan !== 'trial' && raw.plan !== 'basic') ||
    !validExpiry ||
    (raw.status !== 'active' && raw.status !== 'expired') ||
    (expires === null && raw.status !== 'active')
  )
    return null;
  return {
    id: raw.id,
    plan: raw.plan,
    ...(raw.plan === 'basic' &&
    typeof expires === 'string' &&
    typeof raw.graceUntil === 'string' &&
    [1, 7, 30].includes((Date.parse(raw.graceUntil) - Date.parse(expires)) / 86400000)
      ? { graceUntil: raw.graceUntil }
      : {}),
    validUntil: expires as string | null,
    status: raw.status,
  };
}

/** A plan's capacity (managed-clubs.md §1). The wire must carry exactly these limits. */
export interface PlanCapacity {
  readonly clubs: number;
  readonly members: number;
}
/** Trial: 1 Club of 10 members. Also the free floor after a Basic ends (chapter 9 「期限が過ぎたあと」). */
export const TRIAL_CAPACITY: PlanCapacity = { clubs: 1, members: 10 };
/** Basic, bought or granted: 3 Clubs of 50 members. */
export const BASIC_CAPACITY: PlanCapacity = { clubs: 3, members: 50 };

/** The whole `GET /owner` body for one origin; throws `malformed_response` (status 0). */
export function ownerSpaceValidator(origin: string): (raw: unknown) => OwnerSpace {
  const validateClub = clubValidator(origin);
  return (raw: unknown): OwnerSpace => {
    if (
      !isObject(raw) ||
      !isObject(raw.owner) ||
      !isObject(raw.limits) ||
      !isObject(raw.benefits) ||
      !isObject(raw.benefits.adRemoval)
    )
      throw new ClubApiError('malformed_response', 0);
    const { limits } = raw;
    const benefit = raw.benefits.adRemoval;
    const clubs = check(validateList(raw.clubs, validateClub));
    const owner = check(validateOwner(raw.owner));
    const expires = owner.validUntil;
    const capacity = owner.plan === 'trial' ? TRIAL_CAPACITY : BASIC_CAPACITY;
    if (
      limits.maxClubs !== capacity.clubs ||
      limits.maxMembersPerClub !== capacity.members ||
      clubs.length > capacity.clubs ||
      new Set(clubs.map((club) => club.id)).size !== clubs.length ||
      clubs.some((club) => club.memberCount > capacity.members) ||
      benefit.requiredMembers !== 50 ||
      !isCount(benefit.memberCount) ||
      typeof benefit.active !== 'boolean' ||
      benefit.validUntil !== expires ||
      benefit.memberCount !==
        clubs.reduce((sum, club) => sum + (club.status === 'ready' ? club.memberCount : 0), 0) ||
      benefit.active !== (owner.status === 'active' && benefit.memberCount >= 50)
    )
      throw new ClubApiError('malformed_response', 0);
    return {
      owner,
      limits: { maxClubs: capacity.clubs, maxMembersPerClub: capacity.members },
      clubs,
      benefits: {
        adRemoval: {
          requiredMembers: 50,
          memberCount: benefit.memberCount,
          active: benefit.active,
          ...(owner.graceUntil ? { graceUntil: owner.graceUntil } : {}),
          validUntil: expires,
        },
      },
    };
  };
}

export function createManagedClient(
  origin: string,
  ownerToken?: string | null,
  fetchImpl?: typeof fetch,
) {
  assertManagedOrigin(origin);
  const request = createApiRequest(origin, ownerToken, fetchImpl);
  const validateClub = clubValidator(origin);
  const ownerSpace = ownerSpaceValidator(origin);
  const membership = (raw: unknown): ManagedMembership => {
    const joined = check(validateJoinResponse(raw));
    const endpoint = `${origin}/clubs/${joined.club.id}`;
    if (!isObject(raw) || raw.endpoint !== endpoint || !isClubEndpoint(endpoint))
      throw new ClubApiError('malformed_response', 0);
    return { ...joined, endpoint };
  };
  return {
    async owner(): Promise<OwnerSpace> {
      return ownerSpace(await request('GET', '/managed/owner'));
    },
    async startTrial(): Promise<OwnerSpace> {
      if (import.meta.env.MODE === 'web') throw new ClubApiError('forbidden', 0);
      if (!ownerToken || !/^[a-f0-9]{64}$/.test(ownerToken))
        throw new ClubApiError('invalid_request', 0);
      return ownerSpace(await request('POST', '/managed/trial', {}));
    },
    async directory(after?: string): Promise<DirectoryPage> {
      const raw = await request(
        'GET',
        `/managed/directory${after ? `?after=${encodeURIComponent(after)}` : ''}`,
      );
      if (!isObject(raw) || !(raw.nextCursor === null || isText(raw.nextCursor)))
        throw new ClubApiError('malformed_response', 0);
      const clubs = check(validateList(raw.clubs, validateClub));
      if (clubs.some((c) => c.visibility !== 'public'))
        throw new ClubApiError('malformed_response', 0);
      return { clubs, nextCursor: raw.nextCursor };
    },
    async create(name: string, nickname: string, clientId: string): Promise<ManagedMembership> {
      if (import.meta.env.MODE === 'web') throw new ClubApiError('forbidden', 0);
      return membership(await request('POST', '/managed/clubs', { name, nickname, clientId }));
    },
    async connect(id: string): Promise<ManagedMembership> {
      const result = membership(
        await request('POST', `/managed/clubs/${encodeURIComponent(id)}/connect`, {}),
      );
      if (result.club.id !== id) throw new ClubApiError('malformed_response', 0);
      return result;
    },
  };
}

/** An idempotency key names an operation, never a device. */
export function operationId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A private 256-bit recovery credential, generated once before an idempotent Trial signup. */
export function newOwnerKey(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
