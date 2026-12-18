import { Capacitor } from '@capacitor/core';
import { REMOTE_SIGNAL_ORIGIN } from '@/app/remoteLinkFormat';
import { isNearbyGameId } from '@/app/nearbyGameIds';
import type { ClubConnection } from '@/storage/schemas';
import type { AdRemovalPurchaseProof } from '@/monetization/nativeStore';
import type {
  OnlineCredentials,
  OnlineLaunchContext,
  OnlineListing,
  OnlineRoundApi,
  OnlineRoundStatus,
  OnlineNotificationToken,
} from '@/ui/clubOnlineBridge';
import type { NearbyGameId } from '@/app/nearbyGate';
import type { Locale } from '@/i18n';
import {
  ensureOnlineIdentity,
  onlineGeneration,
  readOnlineIdentity,
  savePendingReward,
  forgetPendingReward,
  ONLINE_DISCLOSURE_VERSION,
  changeOnlineIdentity,
} from './storage';
import { catalogs as onlineText } from './i18n';

export interface OnlineAccount {
  id: string;
  balance: number;
  timeZone: string;
  day: string;
  serverTime: number;
  /** Server-verified minimum at day rollover; absent on older service responses. */
  dailyFloor?: 3 | 5;
}
interface AccountResponse {
  v: 1;
  accountToken: string;
  account: OnlineAccount;
}
export interface OnlineSession extends AccountResponse {
  accessToken: string;
  expires: number;
  participantToken: string;
  membership: {
    clubId: string;
    memberId: string;
    nickname: string;
    allowedGameIds: string[] | null;
  };
  rating: { value: number; games: number };
}
export interface Leaderboard {
  v: 1;
  clubId: string;
  entries: Array<{
    memberId: string;
    nickname: string;
    rating: number;
    games: number;
    rank: number;
  }>;
  me: { memberId: string; rating: number; games: number; rank: number | null };
}
export interface PreparedReward {
  v: 1;
  rewardId: string;
  userId: string;
  customData: string;
  expires: number;
  rewardAmount: 5;
  rewardItem: 'matches';
}
export interface RewardStatus {
  v: 1;
  status: 'pending' | 'granted' | 'expired';
  account: OnlineAccount;
}
export interface OnlineDeletionRequest {
  v: 1;
  requestCode: string;
  expires: number;
}
export class OnlineApiError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
export const onlineAvailable = () => Capacitor.isNativePlatform() && import.meta.env.MODE !== 'web';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const textValue = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 8192;
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
function validTimeZone(value: unknown): value is string {
  if (!textValue(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
export function validAccount(value: unknown): value is OnlineAccount {
  return (
    object(value) &&
    textValue(value.id) &&
    count(value.balance) &&
    validTimeZone(value.timeZone) &&
    typeof value.day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.day) &&
    count(value.serverTime) &&
    (value.dailyFloor === undefined || value.dailyFloor === 3 || value.dailyFloor === 5)
  );
}
export function validSession(value: unknown): value is OnlineSession {
  return (
    object(value) &&
    value.v === 1 &&
    validAccount(value.account) &&
    textValue(value.accountToken) &&
    textValue(value.accessToken) &&
    count(value.expires) &&
    textValue(value.participantToken) &&
    object(value.membership) &&
    textValue(value.membership.clubId) &&
    textValue(value.membership.memberId) &&
    typeof value.membership.nickname === 'string' &&
    (value.membership.allowedGameIds === null ||
      (Array.isArray(value.membership.allowedGameIds) &&
        value.membership.allowedGameIds.every((v) => typeof v === 'string'))) &&
    object(value.rating) &&
    finite(value.rating.value) &&
    count(value.rating.games)
  );
}

export function validRound(value: unknown): value is OnlineRoundStatus {
  if (
    !object(value) ||
    !textValue(value.matchId) ||
    !textValue(value.sessionId) ||
    !count(value.round) ||
    !isNearbyGameId(value.game) ||
    !count(value.expires) ||
    typeof value.rated !== 'boolean' ||
    !['pending', 'committed', 'cancelled', 'finished', 'disputed'].includes(String(value.status))
  )
    return false;
  if (
    !Array.isArray(value.roster) ||
    value.roster.length < 1 ||
    value.roster.length > 4 ||
    !value.roster.every(
      (seat) => object(seat) && count(seat.seat) && seat.seat < 4 && textValue(seat.memberId),
    )
  )
    return false;
  const roster = value.roster as Array<{ seat: number; memberId: string }>;
  if (!Array.isArray(value.cpuSeats) || !value.cpuSeats.every((seat) => count(seat) && seat < 4))
    return false;
  const seats = [...roster.map((row) => row.seat), ...value.cpuSeats];
  if (
    seats.length > 4 ||
    new Set(seats).size !== seats.length ||
    new Set(roster.map((row) => row.memberId)).size !== roster.length
  )
    return false;
  if (
    !Array.isArray(value.ready) ||
    !value.ready.every((id) => roster.some((row) => row.memberId === id)) ||
    new Set(value.ready).size !== value.ready.length
  )
    return false;
  if (
    ['committed', 'finished', 'disputed'].includes(String(value.status)) &&
    !textValue(value.receipt)
  )
    return false;
  if (value.ratingChange !== undefined) {
    if (
      value.status !== 'finished' ||
      value.rated !== true ||
      !object(value.ratingChange) ||
      !Number.isSafeInteger(value.ratingChange.before) ||
      !Number.isSafeInteger(value.ratingChange.after)
    )
      return false;
  }
  return value.receipt === undefined || textValue(value.receipt);
}

/** One instance per explicit Club House visit; no boot request or background polling. */
export class OnlineClient {
  private readonly generation = onlineGeneration();
  private accountToken: string | null = null;
  private bootstrap: Promise<OnlineAccount> | null = null;
  private sessions = new Map<string, OnlineSession>();
  private sessionTasks = new Map<string, Promise<OnlineSession>>();
  private sessionVersions = new Map<string, number>();
  private latestAccount: OnlineAccount | null = null;
  private observedAt = performance.now();
  private readonly fetchImpl: typeof fetch;
  private purchaseTask: Promise<OnlineAccount | null> | null = null;
  constructor(
    fetchImpl: typeof fetch = globalThis.fetch,
    private readonly onAccount?: (account: OnlineAccount) => void,
    private readonly purchaseProof: () => Promise<AdRemovalPurchaseProof | null> = async () =>
      (await import('@/monetization/nativeStore')).readAdRemovalPurchaseProof(),
  ) {
    // WebView fetch requires the global receiver, even when an unbound fetch
    // was supplied by the hook. Calling it on OnlineClient throws before I/O.
    this.fetchImpl = fetchImpl.bind(globalThis);
  }
  private current() {
    if (this.generation !== onlineGeneration()) throw new OnlineApiError('online-reset');
  }
  private publish(account: OnlineAccount) {
    this.current();
    if (this.latestAccount && account.id !== this.latestAccount.id)
      throw new OnlineApiError('invalid-response');
    if (!this.latestAccount || account.serverTime >= this.latestAccount.serverTime) {
      this.latestAccount = account;
      this.observedAt = performance.now();
      this.onAccount?.(account);
    }
    return account;
  }
  private sessionKey(connection: ClubConnection) {
    return JSON.stringify([connection.endpoint, connection.memberId, connection.memberToken]);
  }
  serverNow(): number {
    return this.latestAccount
      ? this.latestAccount.serverTime + Math.max(0, performance.now() - this.observedAt)
      : Date.now();
  }
  private sessionVersion(key: string) {
    return this.sessionVersions.get(key) ?? 0;
  }
  private checkSessionVersion(key: string, version: number) {
    this.current();
    if (this.sessionVersion(key) !== version) throw new OnlineApiError('membership');
  }
  private async request(
    path: string,
    token: string | null,
    body?: unknown,
    method = body === undefined ? 'GET' : 'POST',
    signal?: AbortSignal,
  ): Promise<unknown> {
    this.current();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await this.fetchImpl(`${REMOTE_SIGNAL_ORIGIN}/v2/online${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
      });
      const text = await response.text();
      if (text.length > 100000) throw new OnlineApiError('invalid-response');
      const raw: unknown = response.status === 204 && text === '' ? null : JSON.parse(text);
      this.current();
      if (!response.ok)
        throw new OnlineApiError(
          object(raw) && typeof raw.error === 'string' ? raw.error : `http-${response.status}`,
        );
      return raw;
    } catch (error) {
      if (error instanceof OnlineApiError) throw error;
      throw new OnlineApiError('unreachable');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }
  async account(): Promise<OnlineAccount> {
    if (this.accountToken) {
      const raw = await this.request('/balance', this.accountToken);
      if (!object(raw) || raw.v !== 1 || !validAccount(raw.account))
        throw new OnlineApiError('invalid-response');
      return this.publish(raw.account);
    }
    if (this.bootstrap) return this.bootstrap;
    this.bootstrap = (async () => {
      const identity = await ensureOnlineIdentity();
      this.current();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const raw = await this.request('/account', null, {
        installationKey: identity.installationKey,
        timeZone,
      });
      if (!object(raw) || raw.v !== 1 || !textValue(raw.accountToken) || !validAccount(raw.account))
        throw new OnlineApiError('invalid-response');
      this.accountToken = raw.accountToken;
      return this.publish(raw.account);
    })().finally(() => {
      this.bootstrap = null;
    });
    return this.bootstrap;
  }
  /** Optional, bounded proof refresh for an existing online account; never a local grant. */
  async syncPurchase(active: () => boolean = () => true): Promise<OnlineAccount | null> {
    this.current();
    if (!this.accountToken || !onlineAvailable() || !active()) return null;
    if (this.purchaseTask) return this.purchaseTask;
    const token = this.accountToken;
    this.purchaseTask = (async () => {
      const proof = await this.purchaseProof();
      this.current();
      if (!proof || !active()) return null;
      const raw = await this.request('/purchases/verify', token, proof);
      this.current();
      if (
        !object(raw) ||
        raw.v !== 1 ||
        !validAccount(raw.account) ||
        raw.account.dailyFloor === undefined
      )
        throw new OnlineApiError('invalid-response');
      return this.publish(raw.account);
    })().finally(() => {
      this.purchaseTask = null;
    });
    return this.purchaseTask;
  }
  private async token() {
    if (!this.accountToken) await this.account();
    this.current();
    return this.accountToken!;
  }
  /** Explicit support request only: issuing this code does not delete any data. */
  async createDeletionRequest(): Promise<OnlineDeletionRequest> {
    if (!onlineAvailable()) throw new OnlineApiError('unsupported');
    const raw = await this.request('/account/deletion-request', await this.token(), {});
    const now = this.serverNow();
    if (
      !object(raw) ||
      raw.v !== 1 ||
      typeof raw.requestCode !== 'string' ||
      !/^[a-f0-9]{64}$/.test(raw.requestCode) ||
      !count(raw.expires) ||
      raw.expires <= now ||
      raw.expires > now + 24 * 60 * 60 * 1000 + 60000
    )
      throw new OnlineApiError('invalid-response');
    return { v: 1, requestCode: raw.requestCode, expires: raw.expires };
  }
  async session(connection: ClubConnection): Promise<OnlineSession> {
    this.current();
    const key = this.sessionKey(connection);
    const version = this.sessionVersion(key);
    const cached = this.sessions.get(key);
    if (
      cached &&
      cached.membership.memberId === connection.memberId &&
      cached.expires >
        (this.latestAccount
          ? this.latestAccount.serverTime + Math.max(0, performance.now() - this.observedAt)
          : Date.now()) +
          30000
    )
      return cached;
    const existing = this.sessionTasks.get(key);
    if (existing) return existing;
    const task = (async () => {
      const identity = await readOnlineIdentity();
      // Both versions accepted this HTTP membership exchange. v2 is additionally
      // required by launch() before Nearby may skip its old setup disclosure.
      if (identity?.consentVersion !== 1 && identity?.consentVersion !== ONLINE_DISCLOSURE_VERSION)
        throw new OnlineApiError('consent-required');
      const raw = await this.request('/session', await this.token(), {
        clubEndpoint: connection.endpoint,
        memberToken: connection.memberToken,
        consentVersion: 1,
      });
      this.checkSessionVersion(key, version);
      if (!validSession(raw) || raw.membership.memberId !== connection.memberId)
        throw new OnlineApiError('invalid-response');
      this.publish(raw.account);
      this.accountToken = raw.accountToken;
      this.sessions.set(key, raw);
      return raw;
    })().finally(() => {
      if (this.sessionTasks.get(key) === task) this.sessionTasks.delete(key);
    });
    this.sessionTasks.set(key, task);
    return task;
  }
  async rankings(connection: ClubConnection): Promise<Leaderboard> {
    const session = await this.session(connection);
    const raw = await this.request('/rankings', session.accessToken);
    if (
      !object(raw) ||
      raw.v !== 1 ||
      raw.clubId !== session.membership.clubId ||
      !Array.isArray(raw.entries) ||
      raw.entries.length > 50 ||
      !object(raw.me) ||
      raw.me.memberId !== connection.memberId ||
      !finite(raw.me.rating) ||
      !count(raw.me.games) ||
      !(raw.me.rank === null || (count(raw.me.rank) && raw.me.rank > 0)) ||
      !raw.entries.every(
        (row) =>
          object(row) &&
          textValue(row.memberId) &&
          typeof row.nickname === 'string' &&
          finite(row.rating) &&
          count(row.games) &&
          count(row.rank) &&
          row.rank > 0,
      )
    )
      throw new OnlineApiError('invalid-response');
    return raw as unknown as Leaderboard;
  }
  async pushAvailable(connection: ClubConnection): Promise<boolean> {
    const platform = Capacitor.getPlatform();
    if (platform !== 'ios' && platform !== 'android') return false;
    const key = this.sessionKey(connection);
    const version = this.sessionVersion(key);
    const session = await this.session(connection);
    const raw = await this.request('/push/config', session.accessToken);
    this.checkSessionVersion(key, version);
    if (
      !object(raw) ||
      typeof raw.enabled !== 'boolean' ||
      typeof raw.ios !== 'boolean' ||
      typeof raw.android !== 'boolean' ||
      raw.enabled !== (raw.ios || raw.android)
    )
      throw new OnlineApiError('invalid-response');
    return raw.enabled && raw[platform] === true;
  }
  async registerPush(
    connection: ClubConnection,
    token: OnlineNotificationToken,
    locale: string,
  ): Promise<string> {
    const platform = Capacitor.getPlatform();
    if (
      (platform !== 'ios' && platform !== 'android') ||
      token.provider !== (platform === 'ios' ? 'apns' : 'fcm')
    )
      throw new OnlineApiError('unsupported');
    if (
      typeof token.value !== 'string' ||
      (platform === 'ios'
        ? !/^[a-fA-F0-9]{64,200}$/.test(token.value) ||
          !['sandbox', 'production'].includes(token.environment ?? '')
        : !/^[A-Za-z0-9_:-]{20,4096}$/.test(token.value)) ||
      !/^[A-Za-z0-9-]{2,32}$/.test(locale)
    )
      throw new OnlineApiError('invalid-response');
    const key = this.sessionKey(connection);
    const version = this.sessionVersion(key);
    const session = await this.session(connection);
    const raw = await this.request('/push/device', session.accessToken, {
      platform,
      token: token.value,
      locale,
      ...(platform === 'ios' ? { environment: token.environment } : {}),
    });
    this.checkSessionVersion(key, version);
    if (
      !object(raw) ||
      typeof raw.deviceId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(raw.deviceId) ||
      !count(raw.expires) ||
      raw.expires <= this.serverNow() ||
      raw.expires > this.serverNow() + 7 * 86400000 + 60000
    )
      throw new OnlineApiError('invalid-response');
    return raw.deviceId;
  }
  async prepareReward(): Promise<PreparedReward> {
    const platform = Capacitor.getPlatform();
    if (platform !== 'ios' && platform !== 'android') throw new OnlineApiError('unsupported');
    const raw = await this.request('/rewards', await this.token(), { platform });
    if (
      !object(raw) ||
      raw.v !== 1 ||
      typeof raw.rewardId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(raw.rewardId) ||
      !textValue(raw.userId) ||
      !textValue(raw.customData) ||
      !count(raw.expires) ||
      raw.rewardAmount !== 5 ||
      raw.rewardItem !== 'matches'
    )
      throw new OnlineApiError('invalid-response');
    const result = raw as unknown as PreparedReward;
    await savePendingReward(result.rewardId, result.expires, this.generation);
    return result;
  }
  async reward(id: string): Promise<RewardStatus> {
    const raw = await this.request(`/rewards/${encodeURIComponent(id)}`, await this.token());
    if (
      !object(raw) ||
      raw.v !== 1 ||
      !['pending', 'granted', 'expired'].includes(String(raw.status)) ||
      !validAccount(raw.account)
    )
      throw new OnlineApiError('invalid-response');
    this.publish(raw.account);
    if (raw.status !== 'pending') await forgetPendingReward(id, this.generation);
    return raw as unknown as RewardStatus;
  }
  async resumeRewards(shouldContinue: () => boolean = () => true): Promise<void> {
    const identity = await readOnlineIdentity();
    for (const reward of identity?.pendingRewards ?? []) {
      if (!shouldContinue()) return;
      try {
        await this.reward(reward.id);
      } catch (error) {
        // The server eventually prunes expired receipts. A missing old receipt
        // must not strand later receipts or turn every future visit into an error.
        if (!(error instanceof OnlineApiError) || error.code !== 'reward') throw error;
        await forgetPendingReward(reward.id, this.generation);
      }
    }
  }
  async revoke(connection: ClubConnection): Promise<void> {
    const key = this.sessionKey(connection);
    try {
      const identity = await readOnlineIdentity();
      if (identity?.consentVersion !== 1 && identity?.consentVersion !== ONLINE_DISCLOSURE_VERSION)
        return;
      const session = await this.session(connection);
      await this.request('/membership', session.accessToken, undefined, 'DELETE');
    } finally {
      this.sessionVersions.set(key, this.sessionVersion(key) + 1);
      this.sessions.delete(key);
      this.sessionTasks.delete(key);
    }
  }
  async credentials(connection: ClubConnection): Promise<OnlineCredentials> {
    const key = this.sessionKey(connection);
    const version = this.sessionVersion(key);
    const session = await this.session(connection);
    this.checkSessionVersion(key, version);
    return {
      now: () => this.serverNow(),
      clubId: session.membership.clubId,
      memberId: session.membership.memberId,
      accessToken: session.accessToken,
      expires: session.expires,
      refresh: () => {
        this.checkSessionVersion(key, version);
        return this.credentials(connection);
      },
    };
  }
  async launch(
    connection: ClubConnection,
    gameId: NearbyGameId,
    initialListing?: OnlineListing,
  ): Promise<OnlineLaunchContext> {
    // A cached session is not a substitute for the current disclosure after restore/reset.
    const identity = await readOnlineIdentity();
    if (identity?.consentVersion !== ONLINE_DISCLOSURE_VERSION)
      throw new OnlineApiError('consent-required');
    const key = this.sessionKey(connection);
    const version = this.sessionVersion(key);
    const account = await this.account();
    const session = await this.session(connection);
    if ((this.latestAccount ?? account).balance < 1)
      throw new OnlineApiError('insufficient-balance');
    if (session.membership.allowedGameIds && !session.membership.allowedGameIds.includes(gameId))
      throw new OnlineApiError('game-disabled');
    const call = async (path: string, body?: unknown, matchId?: string, signal?: AbortSignal) => {
      this.checkSessionVersion(key, version);
      const fresh = await this.session(connection);
      if (signal?.aborted) throw new OnlineApiError('online-cancelled');
      const raw = await this.request(
        path,
        fresh.accessToken,
        body,
        body === undefined ? 'GET' : 'POST',
        signal,
      );
      this.checkSessionVersion(key, version);
      if (
        !validRound(raw) ||
        raw.game !== gameId ||
        !raw.roster.some((seat) => seat.memberId === connection.memberId) ||
        (matchId !== undefined && raw.matchId !== matchId)
      )
        throw new OnlineApiError('invalid-response');
      return raw;
    };
    const matchPath = (id: string) => `/rounds/${encodeURIComponent(id)}`;
    const api: OnlineRoundApi = {
      propose: async (value) => {
        const result = await call('/rounds', value);
        if (result.sessionId !== value.sessionId || result.round !== value.round)
          throw new OnlineApiError('invalid-response');
        return result;
      },
      ready: (id) => call(`${matchPath(id)}/ready`, {}, id),
      commit: (id) => call(`${matchPath(id)}/commit`, {}, id),
      cancel: (id) => call(`${matchPath(id)}/cancel`, {}, id),
      get: (id, signal) => call(matchPath(id), undefined, id, signal),
      result: (id, value) => call(`${matchPath(id)}/result`, value, id),
    };
    if (identity.lastClubEndpoint !== connection.endpoint) {
      // This local shortcut is optional; failure does not invalidate the verified session.
      await changeOnlineIdentity((current) => {
        if (!current) throw new Error('online-storage');
        return { ...current, lastClubEndpoint: connection.endpoint };
      }).catch(() => undefined);
      this.checkSessionVersion(key, version);
    }
    return {
      ...(await this.credentials(connection)),
      id: crypto.randomUUID(),
      onlineDisclosureAccepted: true,
      clubEndpoint: connection.endpoint,
      clubName: connection.clubName,
      displayName: session.membership.nickname,
      gameId,
      ...(initialListing ? { initialListing } : {}),
      api,
      clubStoppedText: (locale: Locale) => onlineText[locale].clubMatchPaused,
    };
  }
}
