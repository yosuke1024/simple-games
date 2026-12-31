import { describe, expect, it, vi } from 'vitest';
import { createMemoryKV } from '@/storage/kv';
import {
  clubConnectionsSchema,
  isClubEndpoint,
  STORAGE_KEYS,
  type ClubConnection,
  type PendingClubJoin,
} from '@/storage/schemas';
import { createClient } from './api/client';
import {
  assertManagedOrigin,
  BASIC_CAPACITY,
  createManagedClient,
  TRIAL_CAPACITY,
  validateOwner,
} from './api/managed';
import { ClubApiError } from './api/errors';
import { createBridge } from './bridge';
import { inviteFromHref } from './invite';
import { joinOrRestore } from './join';
import {
  addClubConnection,
  admitPendingJoin,
  forgetPendingJoin,
  loadClubConnections,
  loadManagedOwner,
  loadPendingJoins,
  saveManagedOwner,
  savePendingJoin,
  updateClubGames,
  updateClubName,
} from './storage/connections';
import { enqueueResult, flushOutbox, pendingFor } from './storage/outbox';
import { dailyComparisonKey } from './ui/RecordBookScreen';
import type { RecordDaily } from './api/ownerRecords';
import { PUBLIC_CLUB_ENDPOINT } from './public';
import { PIXAPPS_CLUB_ORIGIN } from '@/ui/clubFeatures';

describe('the managed service origin', () => {
  it('is the Public Club House origin: one deployment serves both', () => {
    expect(PIXAPPS_CLUB_ORIGIN).toBe(PUBLIC_CLUB_ENDPOINT);
  });
});

const ORIGIN = 'https://managed.example.com';
const E = `${ORIGIN}/clubs/c_one`;
const CLUB = { id: 'c_one', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' };
const MEMBER = { id: 'm_one', nickname: 'Ken', role: 'member' as const, joinedAt: CLUB.createdAt };
const connection: ClubConnection = {
  endpoint: E,
  clubId: CLUB.id,
  clubName: CLUB.name,
  memberId: MEMBER.id,
  memberToken: 'member-token',
  nickname: MEMBER.nickname,
  role: 'member',
  joinedAt: MEMBER.joinedAt,
  autoSend: true,
};
const application = {
  id: 'jr_one',
  nickname: 'Ken',
  createdAt: CLUB.createdAt,
  expiresAt: '2026-10-30T00:00:00.000Z',
  status: 'pending' as const,
};
const pending: PendingClubJoin = {
  endpoint: E,
  requestId: application.id,
  requestToken: 'request-token-is-secret',
  clubName: CLUB.name,
  nickname: MEMBER.nickname,
  createdAt: application.createdAt,
  expiresAt: application.expiresAt,
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
const payload = {
  gameId: 'sudoku' as const,
  outcome: 'completed' as const,
  params: { difficulty: 'hard' },
  facts: { elapsedSeconds: 100, hints: 0, mistakes: 0 },
  seed: 's',
  boardDigest: 'sd1:a',
};

describe('managed endpoint boundaries', () => {
  it('accepts one exact Club prefix while rejecting other paths, credentials and query strings', () => {
    expect(isClubEndpoint(E)).toBe(true);
    expect(isClubEndpoint(ORIGIN)).toBe(true);
    for (const bad of [
      `${E}/`,
      `${E}?token=x`,
      `${ORIGIN}/clubs/../other`,
      `${ORIGIN}/clubs/a/b`,
      'https://user:secret@managed.example.com/clubs/c_one',
    ])
      expect(isClubEndpoint(bad)).toBe(false);
  });
  it('takes the Club ID from a root invite fragment and rejects ambiguous IDs', () => {
    expect(inviteFromHref(`${ORIGIN}/join#club=c_one&invite=abcdefghijklmnopqrstuv`)).toEqual({
      endpoint: E,
      token: 'abcdefghijklmnopqrstuv',
    });
    expect(
      inviteFromHref(`${ORIGIN}/join#club=c_one&club=c_two&invite=abcdefghijklmnopqrstuv`),
    ).toBeNull();
    expect(inviteFromHref(`${ORIGIN}/join#club=../evil&invite=abcdefghijklmnopqrstuv`)).toBeNull();
  });
  it('never accepts a service response that would send a member key to a different host', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      json({
        club: CLUB,
        member: MEMBER,
        memberToken: 'secret',
        endpoint: 'https://other.example.com/clubs/c_one',
      }),
    );
    await expect(
      createManagedClient(ORIGIN, 'owner-token', fetcher).connect('c_one'),
    ).rejects.toMatchObject({ code: 'malformed_response' });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]![0]).toBe(`${ORIGIN}/api/v1/managed/clubs/c_one/connect`);
  });
});

describe('requests and owner credentials stay separate from sending memberships', () => {
  it('reuses an active membership or pending receipt when the same invitation is opened again', async () => {
    const kv = createMemoryKV();
    const fetcher = vi.fn();
    await savePendingJoin(pending, kv);
    const request = {
      endpoint: E,
      inviteToken: null,
      nickname: 'Ken',
      allowPending: true as const,
    };
    expect(await joinOrRestore(request, kv, fetcher)).toEqual({ pending });
    await addClubConnection(connection, kv);
    expect(await joinOrRestore(request, kv, fetcher)).toEqual({ connection, restored: true });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('returns a pending request without saving a connection or sending any result', async () => {
    const kv = createMemoryKV();
    const fetcher = vi.fn().mockResolvedValue(
      json(
        {
          status: 'pending',
          club: CLUB,
          request: application,
          requestToken: pending.requestToken,
        },
        202,
      ),
    );
    const outcome = await joinOrRestore(
      { endpoint: E, inviteToken: null, nickname: 'Ken', allowPending: true },
      kv,
      fetcher,
    );
    expect(outcome).toEqual({ pending });
    await savePendingJoin(pending, kv);
    expect(await loadClubConnections(kv)).toEqual([]);
    expect(await createBridge(kv, fetcher).sendResult(payload)).toEqual([]);
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('retains all independent updates when a pending request, owner key and name are saved together', async () => {
    const kv = createMemoryKV();
    await addClubConnection(connection, kv);
    const request = { ...pending, endpoint: `${ORIGIN}/clubs/c_two` };
    await Promise.all([
      saveManagedOwner({ origin: ORIGIN, ownerToken: 'owner-token-is-secret' }, kv),
      savePendingJoin(request, kv),
      updateClubName(E, 'Renamed', kv),
      updateClubGames(E, ['sudoku'], kv),
    ]);
    expect(await loadManagedOwner(kv)).toEqual({
      origin: ORIGIN,
      ownerToken: 'owner-token-is-secret',
    });
    expect(await loadPendingJoins(kv)).toEqual([request]);
    expect(await loadClubConnections(kv)).toEqual([
      { ...connection, clubName: 'Renamed', allowedGameIds: ['sudoku'] },
    ]);
  });
  it('preserves existing connections when new metadata is malformed', () => {
    const record = clubConnectionsSchema.validate({
      schemaVersion: 1,
      connections: [connection],
      pending: [{ ...pending, endpoint: 'javascript:alert(1)' }],
      managedOwner: { origin: ORIGIN, ownerToken: 42 },
    });
    expect(record).toEqual({ schemaVersion: 1, connections: [connection] });
  });
  it('forgets a pending request when approval becomes a real membership', async () => {
    const kv = createMemoryKV();
    await savePendingJoin(pending, kv);
    await addClubConnection(connection, kv);
    expect(await loadPendingJoins(kv)).toEqual([]);
    const raw = JSON.parse((await kv.get(STORAGE_KEYS.club))!);
    expect(raw.pending).toBeUndefined();
  });
  it('never applies a late decision to a replacement request for the same Club', async () => {
    const kv = createMemoryKV();
    const replacement = {
      ...pending,
      requestId: 'jr_replacement',
      requestToken: 'replacement-token',
    };
    await savePendingJoin(pending, kv);
    await savePendingJoin(replacement, kv);
    await expect(admitPendingJoin(connection, pending, kv)).resolves.toBeNull();
    await forgetPendingJoin(pending, kv);
    expect(await loadPendingJoins(kv)).toEqual([replacement]);
    expect(await loadClubConnections(kv)).toEqual([]);
    await expect(admitPendingJoin(connection, replacement, kv)).resolves.toEqual([connection]);
    expect(await loadPendingJoins(kv)).toEqual([]);
  });
  it('checks a pending request only via an explicit status call, with its token in the body', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      json({
        status: 'approved',
        club: CLUB,
        member: MEMBER,
        memberToken: pending.requestToken,
      }),
    );
    const status = await createClient(E, null, fetcher).joinRequestStatus(pending.requestToken);
    expect(status.memberToken).toBe(pending.requestToken);
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe(`${E}/api/v1/join-requests/status`);
    expect(url).not.toContain(pending.requestToken);
    expect(JSON.parse(options.body)).toEqual({ requestToken: pending.requestToken });
    expect(options.headers.Authorization).toBeUndefined();
  });
});

describe('Club game selection', () => {
  it('does not queue or send a newly finished game that is excluded', async () => {
    const kv = createMemoryKV();
    await addClubConnection({ ...connection, allowedGameIds: ['minesweeper'] }, kv);
    const fetcher = vi.fn();
    expect(await createBridge(kv, fetcher).sendResult(payload)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
    expect(await pendingFor(E, kv)).toEqual([]);
  });
  it('drops a queued result locally after learning that the game is excluded', async () => {
    const kv = createMemoryKV();
    await addClubConnection({ ...connection, allowedGameIds: [] }, kv);
    await enqueueResult(
      {
        kind: 'ranking',
        endpoint: E,
        createdAt: CLUB.createdAt,
        clientId: 'operation_one',
        body: {
          ...payload,
          gameId: 'sudoku',
          contractVersion: 1,
          paramsKey: 'hard',
          clientId: 'operation_one',
        },
      },
      kv,
    );
    const fetcher = vi.fn();
    const report = await flushOutbox(E, createClient(E, connection.memberToken, fetcher), kv);
    expect(report.outcomes.map((r) => r.fate)).toEqual(['rejected']);
    expect(fetcher).not.toHaveBeenCalled();
    expect(await pendingFor(E, kv)).toEqual([]);
  });
  it('treats a newly learned server exclusion as terminal instead of blocking following results', async () => {
    const kv = createMemoryKV();
    await addClubConnection(connection, kv);
    const fetcher = vi
      .fn()
      .mockResolvedValue(json({ error: { code: 'game_disabled', message: 'disabled' } }, 403));
    const result = await createBridge(kv, fetcher).sendResult(payload);
    expect(result[0]?.outcome).toBe('rejected');
    expect(await pendingFor(E, kv)).toEqual([]);
  });
  it('retains results through repeated explicit flushes while hosting access can be renewed', async () => {
    const kv = createMemoryKV();
    await addClubConnection(connection, kv);
    const fetcher = vi
      .fn()
      .mockImplementation(async () =>
        json({ error: { code: 'subscription_inactive', message: 'renewable' } }, 403),
      );
    const result = await createBridge(kv, fetcher).sendResult(payload);
    expect(result[0]?.outcome).toBe('queued');
    for (let i = 0; i < 6; i++) {
      const report = await flushOutbox(E, createClient(E, connection.memberToken, fetcher), kv);
      expect(report.blocked).toBe(true);
    }
    const held = await pendingFor(E, kv);
    expect(held).toHaveLength(1);
    expect(held[0]?.attempts).toBeUndefined();
  });
});

it('compares daily boards by every board-defining field and ignores JSON property order', () => {
  const daily: RecordDaily = {
    challengeId: 'ch_one',
    gameId: 'sudoku',
    contractVersion: 1,
    params: { difficulty: 'hard', nested: { x: 1, y: 2 } },
    seed: 'seed',
    boardDigest: 'sd1:a',
    daily: '2026-10-23',
    participantCount: 2,
    axis: { fact: 'elapsedSeconds', direction: 'asc' },
    leader: null,
    me: null,
  };
  expect(dailyComparisonKey(daily)).toBe(
    dailyComparisonKey({
      ...daily,
      challengeId: 'ch_other',
      params: { nested: { y: 2, x: 1 }, difficulty: 'hard' },
    }),
  );
  expect(dailyComparisonKey(daily)).not.toBe(dailyComparisonKey({ ...daily, seed: 'other' }));
  expect(dailyComparisonKey(daily)).not.toBe(
    dailyComparisonKey({ ...daily, boardDigest: 'sd1:b' }),
  );
});

describe('GET /managed/owner validation through the public client (characterization)', () => {
  // Pins the accept/reject set of `createManagedClient(...).owner()` and the
  // error it throws (code and status), so moving the validators out of the
  // client cannot change what an owner screen accepts. The cases that
  // managed-trial.test.ts already covers are not repeated here.
  const EXPIRY = '2099-11-23T00:00:00.000Z';
  const club = (index: number, memberCount: number) => ({
    id: `c_${index}`,
    name: `Club ${index}`,
    endpoint: `${ORIGIN}/clubs/c_${index}`,
    createdAt: '2026-10-23T00:00:00.000Z',
    memberCount,
    status: 'ready',
    visibility: 'private',
    approvalRequired: false,
    allowedGameIds: null,
  });
  // A plain JSON object, so each case can change any field to any value.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Raw = Record<string, any>;
  function space(plan: 'trial' | 'basic', counts: number[] = []): Raw {
    const validUntil = plan === 'trial' ? null : EXPIRY;
    const memberCount = counts.reduce((sum, count) => sum + count, 0);
    return {
      owner: { id: 'o_one', plan, validUntil, status: 'active' },
      limits: {
        maxClubs: plan === 'trial' ? 1 : 3,
        maxMembersPerClub: plan === 'trial' ? 10 : 50,
      },
      clubs: counts.map((count, index) => club(index, count)),
      benefits: {
        adRemoval: { requiredMembers: 50, memberCount, active: memberCount >= 50, validUntil },
      },
    };
  }
  const read = (body: unknown) =>
    createManagedClient(ORIGIN, 'owner-token', vi.fn().mockResolvedValue(json(body))).owner();
  async function refused(body: unknown): Promise<void> {
    const error = await read(body).then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ClubApiError);
    expect(error).toMatchObject({ code: 'malformed_response', status: 0 });
  }

  it('accepts the base shapes the cases below change', async () => {
    expect(await read(space('trial', [5]))).toEqual(space('trial', [5]));
    expect(await read(space('basic', [50]))).toEqual(space('basic', [50]));
  });

  it.each<[string, unknown]>([
    ['a body that is not an object', 'owner'],
    ['a null body', null],
    ['an array body', [space('trial')]],
    ['no owner', { ...space('trial'), owner: undefined }],
    ['an owner that is not an object', { ...space('trial'), owner: 'o_one' }],
    ['no limits', { ...space('trial'), limits: null }],
    ['no benefits object', { ...space('trial'), benefits: 'none' }],
    ['no adRemoval', { ...space('trial'), benefits: {} }],
    ['clubs that are not a list', { ...space('trial'), clubs: {} }],
    ['no clubs', { ...space('trial'), clubs: undefined }],
  ])('refuses %s', async (_reason, body) => {
    await refused(body);
  });

  const changed = (plan: 'trial' | 'basic', counts: number[], change: (raw: Raw) => void): Raw => {
    const raw = space(plan, counts);
    change(raw);
    return raw;
  };
  it.each<[string, Raw]>([
    ['a club the club validator refuses', changed('trial', [1], (r) => (r.clubs[0].id = 'a/b'))],
    [
      'a club whose endpoint is another host',
      changed('trial', [1], (r) => (r.clubs[0].endpoint = 'https://other.example.com/clubs/c_0')),
    ],
    ['an owner id that is not text', changed('trial', [], (r) => (r.owner.id = 7))],
    ['a missing owner id', changed('trial', [], (r) => delete r.owner.id)],
    ['a missing plan', changed('trial', [], (r) => delete r.owner.plan)],
    [
      'a validUntil that is a number',
      changed('basic', [], (r) => {
        r.owner.validUntil = Date.parse(EXPIRY);
        r.benefits.adRemoval.validUntil = r.owner.validUntil;
      }),
    ],
    [
      'a missing validUntil',
      changed('trial', [], (r) => {
        delete r.owner.validUntil;
        delete r.benefits.adRemoval.validUntil;
      }),
    ],
    [
      'an empty validUntil',
      changed('basic', [], (r) => {
        r.owner.validUntil = '';
        r.benefits.adRemoval.validUntil = '';
      }),
    ],
    ['an unknown status', changed('trial', [], (r) => (r.owner.status = 'paused'))],
    ['a missing status', changed('basic', [], (r) => delete r.owner.status)],
    [
      'an expired owner without an expiry',
      changed('trial', [], (r) => {
        r.owner.status = 'expired';
        r.benefits.adRemoval.active = false;
      }),
    ],
    [
      'a Basic owner with the Trial member limit',
      changed('basic', [], (r) => (r.limits.maxMembersPerClub = 5)),
    ],
    [
      'a Trial owner with the Basic member limit',
      changed('trial', [], (r) => (r.limits.maxMembersPerClub = 50)),
    ],
    [
      'limits as text',
      changed('trial', [], (r) => (r.limits = { maxClubs: '1', maxMembersPerClub: '5' })),
    ],
    [
      'a member count that is not a count',
      changed('basic', [], (r) => (r.benefits.adRemoval.memberCount = -1)),
    ],
    [
      'a fractional member count',
      changed('basic', [], (r) => (r.benefits.adRemoval.memberCount = 0.5)),
    ],
    [
      'a member count as text',
      changed('basic', [], (r) => (r.benefits.adRemoval.memberCount = '0')),
    ],
    [
      'an active that is not boolean',
      changed('basic', [], (r) => (r.benefits.adRemoval.active = 0)),
    ],
    [
      'an inactive benefit at 50 active members',
      changed('basic', [50], (r) => (r.benefits.adRemoval.active = false)),
    ],
    [
      'an active benefit on an expired owner',
      changed('basic', [50], (r) => (r.owner.status = 'expired')),
    ],
    [
      'a requiredMembers as text',
      changed('basic', [], (r) => (r.benefits.adRemoval.requiredMembers = '50')),
    ],
  ])('refuses %s', async (_reason, body) => {
    await refused(body);
  });

  it('accepts a Trial with a readable expiry, and an expired Basic', async () => {
    const trial = changed('trial', [], (r) => {
      r.owner.validUntil = EXPIRY;
      r.benefits.adRemoval.validUntil = EXPIRY;
    });
    expect(await read(trial)).toEqual(trial);
    const expired = changed('basic', [], (r) => (r.owner.status = 'expired'));
    expect(await read(expired)).toEqual(expired);
  });

  it('returns fresh objects with only the known keys', async () => {
    const raw = changed('basic', [3], (r) => {
      r.extra = true;
      r.owner.email = 'x';
      r.limits.extra = 1;
      r.benefits.other = {};
      r.benefits.adRemoval.extra = 1;
    });
    const result = await read(raw);
    expect(result).toEqual(space('basic', [3]));
    expect(Object.keys(result.owner).sort()).toEqual(['id', 'plan', 'status', 'validUntil']);
    expect(result.owner).not.toBe(raw.owner);
  });

  it.each([
    `${ORIGIN}/`,
    `${ORIGIN}/clubs/c_one`,
    'http://managed.example.com',
    'https://user:secret@managed.example.com',
    `${ORIGIN}?x=1`,
    'managed.example.com',
    '',
  ])('refuses the origin %j with invalid_request (status 0) before any request', (origin) => {
    const fetcher = vi.fn();
    let error: unknown = null;
    try {
      createManagedClient(origin, 'owner-token', fetcher);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ClubApiError);
    expect(error).toMatchObject({ code: 'invalid_request', status: 0 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([ORIGIN, 'http://localhost:8787', 'http://127.0.0.1:8787'])(
    'accepts the bare origin %s',
    (origin) => {
      expect(() => createManagedClient(origin, 'owner-token', vi.fn())).not.toThrow();
    },
  );
});

describe('plan capacities (managed-clubs.md §1)', () => {
  it('pins Free at 1 Club of 10 members and Basic at 3 Clubs of 50', () => {
    // The Trial capacity is also the free floor after a Basic ends (chapter 9 「期限が過ぎたあと」):
    // the simple-games-club server takes its floor from the same numbers
    // (src/managed/floor.ts: FLOOR_CLUBS = TRIAL_PLAN.maxClubs, FLOOR_MEMBERS = TRIAL_PLAN.maxMembersPerClub).
    expect(TRIAL_CAPACITY).toEqual({ clubs: 1, members: 10 });
    expect(BASIC_CAPACITY).toEqual({ clubs: 3, members: 50 });
  });

  it('are the limits the owner validator requires and returns', async () => {
    const read = (body: unknown) =>
      createManagedClient(ORIGIN, 'owner-token', vi.fn().mockResolvedValue(json(body))).owner();
    const body = (plan: 'trial' | 'basic', validUntil: string | null) => ({
      owner: { id: 'o_one', plan, validUntil, status: 'active' },
      limits:
        plan === 'trial'
          ? { maxClubs: TRIAL_CAPACITY.clubs, maxMembersPerClub: TRIAL_CAPACITY.members }
          : { maxClubs: BASIC_CAPACITY.clubs, maxMembersPerClub: BASIC_CAPACITY.members },
      clubs: [],
      benefits: { adRemoval: { requiredMembers: 50, memberCount: 0, active: false, validUntil } },
    });
    expect((await read(body('trial', null))).limits).toEqual({
      maxClubs: TRIAL_CAPACITY.clubs,
      maxMembersPerClub: TRIAL_CAPACITY.members,
    });
    expect((await read(body('basic', '2099-11-23T00:00:00.000Z'))).limits).toEqual({
      maxClubs: BASIC_CAPACITY.clubs,
      maxMembersPerClub: BASIC_CAPACITY.members,
    });
    // The other plan's limits are refused, so these are required, not merely passed through.
    const swapped = (plan: 'trial' | 'basic', validUntil: string | null) => ({
      ...body(plan, validUntil),
      limits: body(plan === 'trial' ? 'basic' : 'trial', validUntil).limits,
    });
    await expect(read(swapped('trial', null))).rejects.toMatchObject({
      code: 'malformed_response',
      status: 0,
    });
    await expect(read(swapped('basic', '2099-11-23T00:00:00.000Z'))).rejects.toMatchObject({
      code: 'malformed_response',
      status: 0,
    });
  });
});

describe('validateOwner (the owner object of GET /owner and GET /passes)', () => {
  const EXPIRY = '2099-11-23T00:00:00.000Z';
  const trial = { id: 'o_one', plan: 'trial', validUntil: null, status: 'active' };
  const basic = { id: 'o_one', plan: 'basic', validUntil: EXPIRY, status: 'active' };

  it.each<[string, unknown]>([
    ['an indefinite active Trial', trial],
    ['a Trial with an expiry', { ...trial, validUntil: EXPIRY }],
    ['an expired Trial with an expiry', { ...trial, validUntil: EXPIRY, status: 'expired' }],
    ['an active Basic', basic],
    ['an expired Basic', { ...basic, status: 'expired' }],
  ])('accepts %s', (_reason, raw) => {
    expect(validateOwner(raw)).toEqual(raw);
  });

  it.each<[string, unknown]>([
    ['not an object', 'o_one'],
    ['null', null],
    ['an id that is not text', { ...trial, id: 1 }],
    ['no id', { plan: 'trial', validUntil: null, status: 'active' }],
    ['an unknown plan', { ...trial, plan: 'plus' }],
    ['a Basic without an expiry', { ...basic, validUntil: null }],
    ['an expiry Date.parse cannot read', { ...basic, validUntil: 'later' }],
    ['an expiry that is a number', { ...basic, validUntil: Date.parse(EXPIRY) }],
    ['a missing expiry', { id: 'o_one', plan: 'trial', status: 'active' }],
    ['an unknown status', { ...basic, status: 'paused' }],
    ['an expired owner without an expiry', { ...trial, status: 'expired' }],
  ])('refuses %s', (_reason, raw) => {
    expect(validateOwner(raw)).toBeNull();
  });

  it('returns a fresh object with only the four keys', () => {
    const raw = { ...basic, email: 'x', tokenHash: 'y' };
    const owner = validateOwner(raw);
    expect(owner).toEqual(basic);
    expect(Object.keys(owner ?? {}).sort()).toEqual(['id', 'plan', 'status', 'validUntil']);
    expect(owner).not.toBe(raw);
  });
});

describe('assertManagedOrigin', () => {
  it.each([ORIGIN, 'http://localhost:8787', 'http://127.0.0.1:8787'])(
    'accepts the bare origin %s',
    (origin) => {
      expect(() => assertManagedOrigin(origin)).not.toThrow();
    },
  );
  it.each([
    `${ORIGIN}/`,
    `${ORIGIN}/clubs/c_one`,
    'http://managed.example.com',
    'https://user:secret@managed.example.com',
    `${ORIGIN}?x=1`,
    `${ORIGIN}#x`,
    'managed.example.com',
    '',
  ])('refuses %j with invalid_request (status 0)', (origin) => {
    let error: unknown = null;
    try {
      assertManagedOrigin(origin);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ClubApiError);
    expect(error).toMatchObject({ code: 'invalid_request', status: 0 });
  });
});
