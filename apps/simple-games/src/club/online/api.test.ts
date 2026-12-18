import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Preferences } from '@capacitor/preferences';
import { clubConnectionsSchema, type ClubConnection } from '@/storage/schemas';
import { removeRecord } from '@/storage/repo';
import type { Locale } from '@/i18n';
import { OnlineApiError, OnlineClient, validAccount, validRound, validSession } from './api';
import { catalogs as onlineCatalogs } from './i18n';
import { changeOnlineIdentity, ensureOnlineIdentity } from './storage';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' },
}));
const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: store.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      store.delete(key);
    }),
  },
}));
const account = {
  id: 'a_1',
  balance: 3,
  timeZone: 'Asia/Tokyo',
  day: '2026-12-01',
  serverTime: Date.now(),
};
const connection: ClubConnection = {
  endpoint: 'https://club.example.com',
  clubId: 'c_1',
  clubName: 'Family',
  memberId: 'm_1',
  memberToken: 'secret-membership',
  nickname: 'Sam',
  role: 'member',
  joinedAt: '2026-12-01',
};
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const session = () => ({
  v: 1,
  accountToken: 'account-secret',
  account,
  accessToken: 'club-secret',
  expires: Date.now() + 300000,
  participantToken: 'public-signed',
  membership: {
    clubId: 'opaque-club-scope',
    memberId: 'm_1',
    nickname: 'Sam',
    allowedGameIds: null,
  },
  rating: { value: 1000, games: 0 },
});
async function consent() {
  await ensureOnlineIdentity();
  await changeOnlineIdentity((current) => ({ ...current!, consentVersion: 2 }));
}
beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
});

describe('Club online client', () => {
  it('accepts only a server daily floor of 3 or 5, while older account responses remain valid', () => {
    expect(validAccount(account)).toBe(true);
    expect(validAccount({ ...account, dailyFloor: 3 })).toBe(true);
    expect(validAccount({ ...account, dailyFloor: 5 })).toBe(true);
    for (const dailyFloor of [0, 4, 6, '5', null, true])
      expect(validAccount({ ...account, dailyFloor })).toBe(false);
  });
  it.each([
    { platform: 'ios' as const, signedTransaction: 'header.payload.signature' },
    { platform: 'android' as const, purchaseToken: 'store-token' },
  ])('submits only the $platform store proof and trusts the returned allowance', async (proof) => {
    const paid = { ...account, balance: 7, dailyFloor: 5 as const };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply({ v: 1, account: paid }));
    const provider = vi.fn(async () => proof);
    const publish = vi.fn();
    const client = new OnlineClient(fetchImpl, publish, provider);
    expect(await client.syncPurchase()).toBeNull(); // Never creates an online account from billing alone.
    expect(provider).not.toHaveBeenCalled();
    await client.account();
    expect(await client.syncPurchase()).toEqual(paid);
    expect(fetchImpl.mock.calls[1]![0]).toMatch(/\/v2\/online\/purchases\/verify$/);
    expect(fetchImpl.mock.calls[1]![1]).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer account-secret' },
    });
    expect(JSON.parse(fetchImpl.mock.calls[1]![1].body)).toEqual(proof);
    expect(publish).toHaveBeenLastCalledWith(paid);
    expect([...store.values()].join(' ')).not.toContain(Object.values(proof)[1]);
  });
  it('does not revoke a verified allowance when the local proof is absent or verification is unreachable', async () => {
    const paid = { ...account, balance: 8, dailyFloor: 5 as const };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account: paid }))
      .mockRejectedValueOnce(new TypeError('offline'));
    const provider = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ platform: 'android', purchaseToken: 'owned-token' });
    const publish = vi.fn();
    const client = new OnlineClient(fetchImpl, publish, provider);
    await client.account();
    expect(await client.syncPurchase()).toBeNull();
    expect(fetchImpl).toHaveBeenCalledOnce();
    await expect(client.syncPurchase()).rejects.toThrow('unreachable');
    expect(publish).toHaveBeenCalledExactlyOnceWith(paid);
  });
  it('can apply a server-confirmed lower floor without locally changing its balance', async () => {
    const revoked = { ...account, balance: 8, dailyFloor: 3 as const };
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        reply({
          v: 1,
          accountToken: 'account-secret',
          account: { ...account, balance: 8, dailyFloor: 5 },
        }),
      )
      .mockResolvedValueOnce(reply({ v: 1, account: revoked }));
    const client = new OnlineClient(fetchImpl, undefined, async () => ({
      platform: 'ios',
      signedTransaction: 'header.payload.signature',
    }));
    await client.account();
    expect(await client.syncPurchase()).toEqual(revoked);
  });
  it('coalesces proof queries and discards a late proof after leaving the online screen', async () => {
    let finish!: (value: { platform: 'android'; purchaseToken: string }) => void;
    const provider = vi.fn(
      () =>
        new Promise<{ platform: 'android'; purchaseToken: string }>((resolve) => {
          finish = resolve;
        }),
    );
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }));
    const client = new OnlineClient(fetchImpl, undefined, provider);
    await client.account();
    let active = true;
    const a = client.syncPurchase(() => active),
      b = client.syncPurchase(() => active);
    active = false;
    finish({ platform: 'android', purchaseToken: 'late-token' });
    expect(await a).toBeNull();
    expect(await b).toBeNull();
    expect(provider).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
  it('checks server notification availability and sends only explicit registration fields', async () => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockResolvedValueOnce(reply({ enabled: true, ios: true, android: false }))
      .mockResolvedValueOnce(
        reply({ deviceId: 'a'.repeat(32), expires: account.serverTime + 7 * 86400000 }),
      );
    const client = new OnlineClient(fetchImpl);
    expect(await client.pushAvailable(connection)).toBe(true);
    expect(
      await client.registerPush(
        connection,
        { provider: 'apns', value: 'b'.repeat(64), environment: 'production' },
        'ja',
      ),
    ).toBe('a'.repeat(32));
    expect(JSON.parse(fetchImpl.mock.calls.at(-1)![1].body)).toEqual({
      platform: 'ios',
      token: 'b'.repeat(64),
      environment: 'production',
      locale: 'ja',
    });
  });
  it.each([
    { enabled: true, ios: false, android: false },
    { enabled: false, ios: true, android: false },
    { enabled: true, ios: 'yes', android: false },
  ])('rejects malformed notification config %j', async (config) => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockResolvedValueOnce(reply(config));
    await expect(new OnlineClient(fetchImpl).pushAvailable(connection)).rejects.toThrow(
      'invalid-response',
    );
  });
  it.each([{ deviceId: 'wrong' }, { expires: 1 }, { expires: account.serverTime + 8 * 86400000 }])(
    'rejects an invalid notification registration receipt %j',
    async (invalid) => {
      await consent();
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
        .mockResolvedValueOnce(reply(session()))
        .mockResolvedValueOnce(
          reply({
            deviceId: 'a'.repeat(32),
            expires: account.serverTime + 7 * 86400000,
            ...invalid,
          }),
        );
      await expect(
        new OnlineClient(fetchImpl).registerPush(
          connection,
          { provider: 'apns', value: 'b'.repeat(64), environment: 'production' },
          'en',
        ),
      ).rejects.toThrow('invalid-response');
    },
  );
  it('does not return an old notification registration after the membership was revoked', async () => {
    await consent();
    let finish!: (value: Response) => void;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = new OnlineClient(fetchImpl);
    const registering = client.registerPush(
      connection,
      { provider: 'apns', value: 'b'.repeat(64), environment: 'production' },
      'en',
    );
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(3));
    await client.revoke(connection);
    finish(reply({ deviceId: 'a'.repeat(32), expires: account.serverTime + 7 * 86400000 }));
    await expect(registering).rejects.toThrow('membership');
  });
  it('keeps the browser fetch receiver for account creation and balance refresh', async () => {
    const browserFetch = vi.fn(function (this: unknown, url: string | URL | Request) {
      // Window.fetch rejects an arbitrary class instance as its receiver. Node's
      // fetch and ordinary arrow-function mocks do not reproduce that constraint.
      if (this !== globalThis) throw new TypeError('Illegal invocation');
      return Promise.resolve(
        reply(
          String(url).endsWith('/account')
            ? { v: 1, accountToken: 'account-secret', account }
            : { v: 1, account },
        ),
      );
    });
    const client = new OnlineClient(browserFetch);
    expect((await client.account()).balance).toBe(3);
    expect((await client.account()).balance).toBe(3);
    expect(browserFetch).toHaveBeenCalledTimes(2);
  });
  it('creates a short-lived deletion code only on request and never exposes account credentials', async () => {
    const requestCode = 'ab'.repeat(32);
    const expires = account.serverTime + 24 * 60 * 60 * 1000;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(
        reply({ v: 1, requestCode, expires, accountToken: 'must-not-return' }),
      );
    const client = new OnlineClient(fetchImpl);
    await client.account();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await client.createDeletionRequest()).toEqual({ v: 1, requestCode, expires });
    expect(fetchImpl).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/v2\/online\/account\/deletion-request$/),
      expect.objectContaining({
        method: 'POST',
        body: '{}',
        headers: expect.objectContaining({ Authorization: 'Bearer account-secret' }),
      }),
    );
    expect(store.get('sg.club')).not.toContain(requestCode);
    expect(store.get('sg.club')).not.toContain('account-secret');
  });
  it.each([
    { requestCode: 'ab'.repeat(31) },
    { requestCode: 'AB'.repeat(32) },
    { v: 2 },
    { expires: account.serverTime - 1 },
    { expires: account.serverTime + 48 * 60 * 60 * 1000 },
  ])('rejects an invalid support-code response %j', async (invalid) => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(
        reply({
          v: 1,
          requestCode: 'ab'.repeat(32),
          expires: account.serverTime + 60000,
          ...invalid,
        }),
      );
    await expect(new OnlineClient(fetchImpl).createDeletionRequest()).rejects.toThrow(
      'invalid-response',
    );
  });
  it('does not return a deletion code whose request crossed a local reset', async () => {
    let finish!: (response: Response) => void;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      );
    const client = new OnlineClient(fetchImpl);
    await client.account();
    const pending = client.createDeletionRequest();
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(2));
    await removeRecord(clubConnectionsSchema.key);
    finish(reply({ v: 1, requestCode: 'ab'.repeat(32), expires: account.serverTime + 60000 }));
    await expect(pending).rejects.toThrow('online-reset');
  });
  it('performs no request on construction; saves the installation key before registration', async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const saved = JSON.parse(store.get('sg.club')!).online.installationKey;
      expect(JSON.parse(String(init?.body)).installationKey).toBe(saved);
      return reply({ v: 1, accountToken: 'account-secret', account });
    });
    const client = new OnlineClient(fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
    await Promise.all([client.account(), client.account()]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('does not register when the installation key could not be retained', async () => {
    vi.mocked(Preferences.set).mockImplementationOnce(async () => {});
    const fetchImpl = vi.fn();
    await expect(new OnlineClient(fetchImpl).account()).rejects.toThrow('online-storage');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('takes the shared balance only from the server, without adding three locally', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        reply({ v: 1, accountToken: 'account-secret', account: { ...account, balance: 2 } }),
      )
      .mockResolvedValueOnce(
        reply({ v: 1, account: { ...account, balance: 3, day: '2026-12-02' } }),
      )
      .mockResolvedValueOnce(
        reply({ v: 1, account: { ...account, balance: 5, day: '2026-12-03' } }),
      );
    const client = new OnlineClient(fetchImpl);
    expect((await client.account()).balance).toBe(2);
    expect((await client.account()).balance).toBe(3);
    expect((await client.account()).balance).toBe(5);
    expect(store.get('sg.club')).not.toContain('balance');
  });
  it('requires explicit online consent before sharing membership credentials', async () => {
    const fetchImpl = vi.fn();
    await expect(new OnlineClient(fetchImpl).session(connection)).rejects.toThrow(
      'consent-required',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('does not skip the combined disclosure for an older consent', async () => {
    await ensureOnlineIdentity();
    await changeOnlineIdentity((current) => ({ ...current!, consentVersion: 1 }));
    const fetchImpl = vi.fn();
    const client = new OnlineClient(fetchImpl);
    await expect(client.launch(connection, 'reversi')).rejects.toThrow('consent-required');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('still allows a previously consented membership to be revoked before accepting v2', async () => {
    await ensureOnlineIdentity();
    await changeOnlineIdentity((current) => ({ ...current!, consentVersion: 1 }));
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    await new OnlineClient(fetchImpl).revoke(connection);
    expect(fetchImpl).toHaveBeenLastCalledWith(
      expect.stringContaining('/membership'),
      expect.objectContaining({ method: 'DELETE' }),
    );
  });
  it('checks member identity and preserves the server-scoped club identity', async () => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()));
    const launch = await new OnlineClient(fetchImpl).launch(connection, 'reversi');
    expect(launch.clubId).toBe('opaque-club-scope');
    expect(launch.displayName).toBe('Sam');
    expect(launch.onlineDisclosureAccepted).toBe(true);
    expect(JSON.parse(String(fetchImpl.mock.calls[1]![1]!.body))).toMatchObject({
      consentVersion: 1,
    });
    expect(JSON.parse(store.get('sg.club')!).online.lastClubEndpoint).toBe(connection.endpoint);
    expect(launch).not.toHaveProperty('memberToken');
    expect(launch).not.toHaveProperty('accountToken');
    const second = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(
        reply({ ...session(), membership: { ...session().membership, memberId: 'someone-else' } }),
      );
    await expect(new OnlineClient(second).session(connection)).rejects.toThrow('invalid-response');
  });
  it('keeps pending SSV receipts across visits and trusts only a server grant', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(
        reply({
          v: 1,
          rewardId: 'reward_1',
          userId: 'opaque',
          customData: 'signed',
          expires: Date.now() + 60000,
          rewardAmount: 5,
          rewardItem: 'matches',
        }),
      )
      .mockResolvedValueOnce(reply({ v: 1, status: 'pending', account }))
      .mockResolvedValueOnce(
        reply({ v: 1, status: 'granted', account: { ...account, balance: 8 } }),
      );
    const observer = vi.fn();
    const client = new OnlineClient(fetchImpl, observer);
    await client.prepareReward();
    expect(store.get('sg.club')).toContain('reward_1');
    await client.reward('reward_1');
    expect(observer.mock.lastCall?.[0].balance).toBe(3);
    await client.resumeRewards();
    expect(observer.mock.lastCall?.[0].balance).toBe(8);
    expect(store.get('sg.club')).not.toContain('reward_1');
    expect(fetchImpl.mock.calls.some(([, init]) => String(init?.body).includes('balance'))).toBe(
      false,
    );
  });
  it('a response arriving after Reset cannot publish a balance or credential', async () => {
    let finish!: (value: Response) => void;
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    const observer = vi.fn();
    const pending = new OnlineClient(fetchImpl, observer).account();
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalled());
    await removeRecord(clubConnectionsSchema.key);
    finish(reply({ v: 1, accountToken: 'account-secret', account }));
    await expect(pending).rejects.toThrow('online-reset');
    expect(observer).not.toHaveBeenCalled();
    expect(store.has('sg.club')).toBe(false);
  });
  it('rejects invalid balances and sessions', () => {
    expect(validAccount({ ...account, balance: -1 })).toBe(false);
    expect(validAccount({ ...account, balance: 1.5 })).toBe(false);
    expect(validAccount({ ...account, timeZone: 'not/a/timezone' })).toBe(false);
    expect(validSession({ ...session(), rating: { value: NaN, games: 0 } })).toBe(false);
    expect(validSession({ ...session(), accessToken: '' })).toBe(false);
    expect(
      validSession({ ...session(), membership: { ...session().membership, allowedGameIds: {} } }),
    ).toBe(false);
  });
  it('does not reuse an in-flight session for another membership at the same endpoint', async () => {
    await consent();
    const requests: Array<{ token: string; finish: (response: Response) => void }> = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).endsWith('/account'))
        return reply({ v: 1, accountToken: 'account-secret', account });
      const token = JSON.parse(String(init?.body)).memberToken as string;
      return new Promise<Response>((finish) => requests.push({ token, finish }));
    });
    const client = new OnlineClient(fetchImpl);
    const first = client.session(connection);
    const other = client.session({
      ...connection,
      memberId: 'm_2',
      memberToken: 'other-membership',
    });
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    for (const request of requests) {
      const memberId = request.token === connection.memberToken ? 'm_1' : 'm_2';
      request.finish(reply({ ...session(), membership: { ...session().membership, memberId } }));
    }
    expect((await first).membership.memberId).toBe('m_1');
    expect((await other).membership.memberId).toBe('m_2');
  });
  it('ignores an older balance arriving after a newer authoritative reward balance', async () => {
    let finish!: (response: Response) => void;
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(
        reply({
          v: 1,
          status: 'pending',
          account: { ...account, balance: 8, serverTime: account.serverTime + 2 },
        }),
      );
    const publish = vi.fn();
    const client = new OnlineClient(fetchImpl, publish);
    await client.account();
    const older = client.account();
    await client.reward('reward');
    finish(
      reply({ v: 1, account: { ...account, balance: 3, serverTime: account.serverTime + 1 } }),
    );
    await older;
    expect(publish.mock.lastCall?.[0].balance).toBe(8);
  });
  it('invalidates in-memory capabilities even if server revocation fails', async () => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockRejectedValueOnce(new Error('offline'));
    const client = new OnlineClient(fetchImpl);
    const credentials = await client.credentials(connection);
    await expect(client.revoke(connection)).rejects.toThrow('unreachable');
    await expect((async () => credentials.refresh?.())()).rejects.toThrow('membership');
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
  it('removes a pruned old reward receipt and still confirms newer rewards', async () => {
    await ensureOnlineIdentity();
    await changeOnlineIdentity((current) => ({
      ...current!,
      pendingRewards: [
        { id: 'old', expires: 1 },
        { id: 'new', expires: Date.now() + 60000 },
      ],
    }));
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply({ error: 'reward' }, 404))
      .mockResolvedValueOnce(
        reply({ v: 1, status: 'granted', account: { ...account, balance: 8 } }),
      );
    const publish = vi.fn();
    await new OnlineClient(fetchImpl, publish).resumeRewards();
    expect(publish.mock.lastCall?.[0].balance).toBe(8);
    expect(JSON.parse(store.get('sg.club')!).online.pendingRewards).toEqual([]);
  });
  it('cannot start from a malformed round or a response for another match', async () => {
    await consent();
    const round = {
      matchId: 'match',
      sessionId: 'round-session',
      round: 1,
      game: 'reversi',
      roster: [
        { seat: 0, memberId: 'm_1' },
        { seat: 1, memberId: 'm_2' },
      ],
      cpuSeats: [],
      status: 'committed',
      ready: ['m_1', 'm_2'],
      expires: Date.now() + 60000,
      rated: true,
    };
    expect(validRound(round)).toBe(false);
    expect(validRound({ ...round, receipt: 'signed-receipt' })).toBe(true);
    expect(validRound({ ...round, receipt: 'signed', cpuSeats: [1] })).toBe(false);
    const rated = {
      ...round,
      receipt: 'signed',
      status: 'finished',
      ratingChange: { before: 1000, after: 1016 },
    };
    expect(validRound(rated)).toBe(true);
    expect(validRound({ ...rated, status: 'committed' })).toBe(false);
    expect(validRound({ ...rated, rated: false })).toBe(false);
    expect(validRound({ ...rated, ratingChange: { before: 1000, after: NaN } })).toBe(false);
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockResolvedValueOnce(reply(round))
      .mockResolvedValueOnce(
        reply({ ...round, receipt: 'signed-receipt', matchId: 'other-match' }),
      );
    const launch = await new OnlineClient(fetchImpl).launch(connection, 'reversi');
    await expect(launch.api.commit('match')).rejects.toThrow('invalid-response');
    await expect(launch.api.get('match')).rejects.toThrow('invalid-response');
  });
});

describe('the stopped-Club sentence handed to Nearby', () => {
  it('launch gives Nearby the decided stopped sentence in every locale', async () => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()));
    const launch = await new OnlineClient(fetchImpl).launch(connection, 'reversi');
    const locales = Object.keys(onlineCatalogs) as Locale[];
    expect(locales).toHaveLength(14);
    for (const locale of locales)
      expect(launch.clubStoppedText(locale)).toBe(onlineCatalogs[locale].clubMatchPaused);
    expect(launch.clubStoppedText('en')).toBe(
      'This Club is not taking new matches right now. Its match rankings and records stay.',
    );
    expect(launch.clubStoppedText('ja')).toBe(
      'このクラブは、今は新しい対戦を受け付けていません。対戦順位と記録は残ります。',
    );
  });
  it('a 403 club-stopped round answer rejects with OnlineApiError code club-stopped', async () => {
    await consent();
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply({ v: 1, accountToken: 'account-secret', account }))
      .mockResolvedValueOnce(reply(session()))
      .mockResolvedValueOnce(reply({ error: 'club-stopped' }, 403));
    const launch = await new OnlineClient(fetchImpl).launch(connection, 'reversi');
    const refused = launch.api.propose({
      sessionId: 'b'.repeat(32),
      round: 1,
      game: 'reversi',
      participants: [{ seat: 0 }, { seat: 1, roomId: 'c'.repeat(32) }],
      cpuSeats: [],
    });
    await expect(refused).rejects.toBeInstanceOf(OnlineApiError);
    await expect(refused).rejects.toMatchObject({ code: 'club-stopped' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(fetchImpl.mock.calls[2]![0]).toMatch(/\/rounds$/);
  });
});
