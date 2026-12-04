import { DurableObject } from 'cloudflare:workers';
import { randomId, signValue, verifyValue } from './auth';
import { admit, type Counters } from './budget';
import { failure, json, type Env } from './env';
import { GAME_CAPACITY } from './publicPolicy';
import { object } from './policy';
import {
  actorValid,
  calendarDay,
  canonicalTimeZone,
  eloChanges,
  ONLINE,
  resultValid,
  type OnlineActor,
} from './onlinePolicy';
import { digestId, type VerifiedMembership } from './onlineMembership';
import type {
  OnlineAccount,
  OnlineRoundProposal,
  OnlineRoundResult,
  OnlineRoundStatus,
} from './onlineTypes';
import type { VerifiedReward } from './rewardVerification';
import { PurchaseLedger, type PurchaseRefresh } from './purchaseLedger';
import { PassBudget, passCallKind } from './passBudget';
import type { VerifiedPurchase } from './purchaseVerification';

interface AccountRow {
  id: string;
  balance: number;
  time_zone: string;
  day: string;
  created: number;
}
interface MemberRow {
  club: string;
  member: string;
  account: string;
  body: string;
  active: number;
  epoch: number;
  rating: number;
  games: number;
}
export interface ConnectionRecord {
  roomId: string;
  game: string;
  clubId: string;
  host: OnlineActor;
  guest: OnlineActor;
  seat: number;
  expires: number;
}
interface RoundRecord {
  state: OnlineRoundStatus;
  clubId: string;
  host: string;
  proposal: OnlineRoundProposal;
  members: Array<{ seat: number; memberId: string; accountId: string }>;
  reports: Record<string, OnlineRoundResult>;
  /** Private per-member settlement receipt. Never serialize this map to clients. */
  ratingChanges?: Record<string, { before: number; after: number }>;
}
class Rejection extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}
const reject = (code: string, status = 400): never => {
  throw new Rejection(code, status);
};

/** One bounded beta ledger gives credits and every participant's start one atomic boundary.
 * Gameplay is never sent here. Records are bounded by admission limits and retention.
 */
export class OnlineLedger extends DurableObject<Env> {
  private purchases: PurchaseLedger;
  private passBudget: PassBudget;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const sql of [
      'CREATE TABLE IF NOT EXISTS online_accounts(id TEXT PRIMARY KEY,installation_hash TEXT UNIQUE NOT NULL,balance INTEGER NOT NULL,time_zone TEXT NOT NULL,day TEXT NOT NULL,created INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS online_memberships(club TEXT NOT NULL,member TEXT NOT NULL,account TEXT NOT NULL,body TEXT NOT NULL,active INTEGER NOT NULL,epoch INTEGER NOT NULL,rating REAL NOT NULL,games INTEGER NOT NULL,PRIMARY KEY(club,member),UNIQUE(club,account))',
      'CREATE INDEX IF NOT EXISTS online_rankings ON online_memberships(club,active,games,rating DESC)',
      'CREATE TABLE IF NOT EXISTS online_connections(id TEXT PRIMARY KEY,body TEXT NOT NULL,expires INTEGER NOT NULL)',
      'CREATE INDEX IF NOT EXISTS online_connections_expiry ON online_connections(expires)',
      'CREATE TABLE IF NOT EXISTS online_rounds(id TEXT PRIMARY KEY,host TEXT NOT NULL,session TEXT NOT NULL,round INTEGER NOT NULL,body TEXT NOT NULL,expires INTEGER NOT NULL,UNIQUE(host,session,round))',
      'CREATE INDEX IF NOT EXISTS online_rounds_expiry ON online_rounds(expires)',
      'CREATE TABLE IF NOT EXISTS online_rewards(id TEXT PRIMARY KEY,account TEXT NOT NULL,unit TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,transaction_id TEXT UNIQUE,granted INTEGER)',
      'CREATE INDEX IF NOT EXISTS online_reward_account ON online_rewards(account,created)',
      'CREATE INDEX IF NOT EXISTS online_rewards_expiry ON online_rewards(expires)',
      'CREATE INDEX IF NOT EXISTS online_played_rankings ON online_memberships(club,rating DESC,member) WHERE active=1 AND games>0',
      'CREATE INDEX IF NOT EXISTS online_member_account ON online_memberships(account)',
      'CREATE TABLE IF NOT EXISTS online_erasure_requests(account TEXT PRIMARY KEY,code_hash TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL)',
      'CREATE INDEX IF NOT EXISTS online_erasure_expiry ON online_erasure_requests(expires)',
      ...[0, 1, 2, 3].map(
        (seat) =>
          `CREATE INDEX IF NOT EXISTS online_round_account${seat} ON online_rounds(json_extract(body,'$.members[${seat}].accountId'))`,
      ),
      ...['host', 'guest'].map(
        (role) =>
          `CREATE INDEX IF NOT EXISTS online_connection_${role} ON online_connections(json_extract(body,'$.${role}.accountId'))`,
      ),
    ])
      ctx.storage.sql.exec(sql);
    this.purchases = new PurchaseLedger(ctx.storage.sql, env);
    this.passBudget = new PassBudget(ctx.storage.sql);
  }
  private row<T>(sql: string, ...bindings: SqlStorageValue[]): T | undefined {
    return this.ctx.storage.sql.exec(sql, ...bindings).toArray()[0] as unknown as T | undefined;
  }
  private rows<T>(sql: string, ...bindings: SqlStorageValue[]): T[] {
    return this.ctx.storage.sql.exec(sql, ...bindings).toArray() as unknown as T[];
  }
  private async schedulePurchaseCleanup() {
    const next = this.purchases.nextCleanup();
    if (next !== undefined) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, next));
  }
  async alarm() {
    this.purchases.cleanup(Date.now());
    await this.schedulePurchaseCleanup();
  }
  private account(id: string, now: number): OnlineAccount {
    const row = this.row<AccountRow>('SELECT * FROM online_accounts WHERE id=?', id);
    if (!row) return reject('credential', 401);
    const day = calendarDay(row.time_zone, now);
    const benefit = this.purchases.floor(id, day, now);
    const oldBalance = row.balance;
    const oldDay = row.day;
    if (day > row.day) {
      row.balance = Math.max(row.balance, 3);
      row.day = day;
    }
    if (benefit.promote) row.balance = Math.max(row.balance, 5);
    if (oldDay !== row.day || oldBalance !== row.balance) {
      this.ctx.storage.sql.exec(
        'UPDATE online_accounts SET balance=?,day=? WHERE id=?',
        row.balance,
        day,
        id,
      );
    }
    return {
      id,
      balance: row.balance,
      timeZone: row.time_zone,
      day: row.day,
      serverTime: now,
      dailyFloor: benefit.dailyFloor,
    };
  }
  private async accountResponse(id: string, now: number) {
    const row = this.row<AccountRow>('SELECT * FROM online_accounts WHERE id=?', id);
    if (!row) return reject('credential', 401);
    return {
      v: 1,
      account: this.account(id, now),
      accountToken: await signValue(
        { v: 1, kind: 'online-account', id, created: row.created },
        this.env.SIGNING_SECRET,
      ),
    };
  }
  private member(actor: OnlineActor): MemberRow {
    const row = this.row<MemberRow>(
      'SELECT * FROM online_memberships WHERE club=? AND member=?',
      actor.clubId,
      actor.memberId,
    );
    if (!row || !row.active || row.account !== actor.accountId || row.epoch !== actor.epoch)
      return reject('membership', 403);
    return row;
  }
  private round(id: string, actor: OnlineActor, now: number): RoundRecord {
    const row = this.row<{ body: string }>('SELECT body FROM online_rounds WHERE id=?', id);
    if (!row) return reject('round', 404);
    const round: RoundRecord = JSON.parse(row.body);
    if (
      round.clubId !== actor.clubId ||
      !round.members.some((m) => m.accountId === actor.accountId && m.memberId === actor.memberId)
    )
      return reject('round', 404);
    if (now >= round.state.expires && ['pending', 'committed'].includes(round.state.status)) {
      round.state.status = round.state.status === 'pending' ? 'cancelled' : 'disputed';
      this.saveRound(round);
    }
    return round;
  }
  private saveRound(round: RoundRecord) {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO online_rounds VALUES(?,?,?,?,?,?)',
      round.state.matchId,
      round.host,
      round.state.sessionId,
      round.state.round,
      JSON.stringify(round),
      round.state.expires,
    );
  }
  private roundResponse(round: RoundRecord, memberId: string): OnlineRoundStatus {
    const own = round.ratingChanges?.[memberId];
    return {
      ...round.state,
      ...(round.state.status === 'finished' && round.state.rated && own
        ? { ratingChange: own }
        : {}),
    };
  }
  private deactivate(club: string, member: string) {
    this.ctx.storage.sql.exec(
      'UPDATE online_memberships SET active=0,epoch=epoch+1 WHERE club=? AND member=? AND active=1',
      club,
      member,
    );
  }
  private accountRows(accountId: string) {
    const roundsWhere = [0, 1, 2, 3]
      .map((seat) => `json_extract(body,'$.members[${seat}].accountId')=?`)
      .join(' OR ');
    const connectionsWhere =
      "json_extract(body,'$.host.accountId')=? OR json_extract(body,'$.guest.accountId')=?";
    return {
      roundsWhere,
      connectionsWhere,
      counts: {
        purchases: this.purchases.count(accountId),
        memberships: this.row<{ n: number }>(
          'SELECT COUNT(*) AS n FROM online_memberships WHERE account=?',
          accountId,
        )!.n,
        rewards: this.row<{ n: number }>(
          'SELECT COUNT(*) AS n FROM online_rewards WHERE account=?',
          accountId,
        )!.n,
        rounds: this.row<{ n: number }>(
          `SELECT COUNT(*) AS n FROM online_rounds WHERE ${roundsWhere}`,
          ...Array(4).fill(accountId),
        )!.n,
        connections: this.row<{ n: number }>(
          `SELECT COUNT(*) AS n FROM online_connections WHERE ${connectionsWhere}`,
          accountId,
          accountId,
        )!.n,
      },
    };
  }
  private propose(actor: OnlineActor, value: unknown, now: number): OnlineRoundStatus {
    if (
      !object(value) ||
      typeof value.sessionId !== 'string' ||
      !/^[A-Za-z0-9_-]{8,128}$/.test(value.sessionId) ||
      !Number.isInteger(value.round) ||
      Number(value.round) < 1 ||
      Number(value.round) > 10000 ||
      typeof value.game !== 'string' ||
      !Object.hasOwn(GAME_CAPACITY, value.game) ||
      !Array.isArray(value.participants) ||
      !Array.isArray(value.cpuSeats)
    )
      return reject('body');
    const capacity = GAME_CAPACITY[value.game]!;
    if (
      value.participants.length < 1 ||
      value.participants.length > capacity ||
      value.cpuSeats.length >= capacity
    )
      return reject('body');
    const members: RoundRecord['members'] = [];
    const seats = new Set<number>();
    let horizon = now + ONLINE.roundMs;
    for (const entry of value.participants) {
      if (
        !object(entry) ||
        !Number.isInteger(entry.seat) ||
        Number(entry.seat) < 0 ||
        Number(entry.seat) >= capacity ||
        seats.has(Number(entry.seat))
      )
        return reject('body');
      const seat = Number(entry.seat);
      seats.add(seat);
      if (seat === 0) {
        if (entry.roomId !== undefined) return reject('body');
        members.push({ seat, memberId: actor.memberId, accountId: actor.accountId });
      } else {
        if (typeof entry.roomId !== 'string' || !/^[a-f0-9]{32}$/.test(entry.roomId))
          return reject('body');
        const row = this.row<{ body: string }>(
          'SELECT body FROM online_connections WHERE id=? AND expires>?',
          entry.roomId,
          now,
        );
        if (!row) return reject('connection', 403);
        const connection: ConnectionRecord = JSON.parse(row.body);
        if (
          connection.clubId !== actor.clubId ||
          connection.host.accountId !== actor.accountId ||
          connection.host.memberId !== actor.memberId ||
          connection.game !== value.game ||
          connection.seat !== seat
        )
          return reject('connection', 403);
        this.member(connection.guest);
        horizon = Math.min(horizon, connection.expires);
        members.push({
          seat,
          memberId: connection.guest.memberId,
          accountId: connection.guest.accountId,
        });
      }
    }
    if (!seats.has(0) || new Set(members.map((m) => m.accountId)).size !== members.length)
      return reject('roster', 409);
    for (const seat of value.cpuSeats) {
      if (!Number.isInteger(seat) || seat < 1 || seat >= capacity || seats.has(seat))
        return reject('body');
      seats.add(seat);
    }
    if (seats.size !== capacity) return reject('body');
    members.sort((a, b) => a.seat - b.seat);
    const proposal: OnlineRoundProposal = {
      sessionId: value.sessionId,
      round: Number(value.round),
      game: value.game,
      participants: (value.participants as OnlineRoundProposal['participants'])
        .map((p) => ({ seat: p.seat, ...(p.roomId ? { roomId: p.roomId } : {}) }))
        .sort((a, b) => a.seat - b.seat),
      cpuSeats: [...(value.cpuSeats as number[])].sort((a, b) => a - b),
    };
    const old = this.row<{ body: string }>(
      'SELECT body FROM online_rounds WHERE host=? AND session=? AND round=?',
      actor.accountId,
      proposal.sessionId,
      proposal.round,
    );
    if (old) {
      const previous = JSON.parse(old.body) as RoundRecord;
      if (previous.state.status !== 'cancelled') {
        if (
          previous.clubId !== actor.clubId ||
          JSON.stringify(previous.proposal) !== JSON.stringify(proposal)
        )
          return reject('round-conflict', 409);
        return this.roundResponse(previous, actor.memberId);
      }
      this.ctx.storage.sql.exec('DELETE FROM online_rounds WHERE id=?', previous.state.matchId);
    }
    const state: OnlineRoundStatus = {
      matchId: randomId(),
      sessionId: proposal.sessionId,
      round: proposal.round,
      game: proposal.game,
      roster: members.map(({ seat, memberId }) => ({ seat, memberId })),
      cpuSeats: proposal.cpuSeats,
      status: 'pending',
      ready: [],
      expires: Math.min(horizon, now + ONLINE.prepareMs),
      rated:
        proposal.cpuSeats.length === 0 &&
        members.length >= 2 &&
        !['blackjack', 'spades'].includes(proposal.game),
    };
    const round: RoundRecord = {
      state,
      clubId: actor.clubId,
      host: actor.accountId,
      proposal,
      members,
      reports: {},
    };
    this.saveRound(round);
    return state;
  }
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      try {
        const action = new URL(request.url).pathname.slice(1);
        const body = (await request.json()) as Record<string, unknown>;
        const now = Date.now();
        // Bounded opportunistic cleanup; credits and ratings themselves are durable.
        this.ctx.storage.sql.exec(
          'DELETE FROM online_connections WHERE id IN (SELECT id FROM online_connections WHERE expires<? LIMIT 100)',
          now,
        );
        this.ctx.storage.sql.exec(
          'DELETE FROM online_rounds WHERE id IN (SELECT id FROM online_rounds WHERE expires<? LIMIT 100)',
          now - 90 * 86400000,
        );
        this.ctx.storage.sql.exec(
          'DELETE FROM online_rewards WHERE id IN (SELECT id FROM online_rewards WHERE expires<? LIMIT 100)',
          now - 7 * 86400000,
        );
        this.ctx.storage.sql.exec(
          'DELETE FROM online_erasure_requests WHERE account IN (SELECT account FROM online_erasure_requests WHERE expires<=? LIMIT 100)',
          now,
        );
        const actor = actorValid(body.actor) ? body.actor : null;
        if (action === 'bootstrap') {
          if (
            typeof body.installationKey !== 'string' ||
            !/^[a-f0-9]{64}$/.test(body.installationKey)
          )
            return failure('body', 400);
          const hash = await digestId(
            `simple-games-online-installation-v1|${body.installationKey}`,
          );
          let account = this.row<AccountRow>(
            'SELECT * FROM online_accounts WHERE installation_hash=?',
            hash,
          );
          if (!account) {
            if (
              typeof body.admissionKey !== 'string' ||
              !/^[A-Za-z0-9_-]{43}$/.test(body.admissionKey)
            )
              return failure('rate', 429);
            const quota = admit(
              await this.ctx.storage.get<Counters>('new-account-quota'),
              body.admissionKey,
              now,
            );
            if (!quota) return failure('capacity', 429);
            await this.ctx.storage.put('new-account-quota', quota);
            const id = randomId(),
              zone = canonicalTimeZone(body.timeZone);
            this.ctx.storage.sql.exec(
              'INSERT INTO online_accounts VALUES(?,?,?,?,?,?)',
              id,
              hash,
              3,
              zone,
              calendarDay(zone, now),
              now,
            );
            account = this.row<AccountRow>('SELECT * FROM online_accounts WHERE id=?', id)!;
          }
          return json(await this.accountResponse(account.id, now));
        }
        if (action === 'balance')
          return json({ v: 1, account: this.account(String(body.accountId), now) });
        if (action === 'pass-budget') {
          if (!passCallKind(body.kind)) return failure('body', 400);
          return this.passBudget.charge(body.kind, now)
            ? json({ allowed: true })
            : failure('budget', 429);
        }
        if (action === 'purchase-prepare') {
          const accountId = String(body.accountId);
          const account = this.account(accountId, now);
          const prepared = this.purchases.prepare(accountId, now, body.claim === true);
          return json({ ...prepared, account });
        }
        if (action === 'purchase-commit') {
          const accountId = String(body.accountId);
          const row = this.row<AccountRow>('SELECT * FROM online_accounts WHERE id=?', accountId);
          if (!row) return failure('credential', 401);
          this.ctx.storage.transactionSync(() => {
            this.purchases.commit(
              accountId,
              body.purchase as unknown as VerifiedPurchase,
              String(body.reference),
              row.time_zone,
              now,
              body.refresh as PurchaseRefresh | undefined,
            );
          });
          await this.schedulePurchaseCleanup();
          return json({ v: 1, account: this.account(accountId, now) });
        }
        if (action === 'deletion-request') {
          const accountId = String(body.accountId);
          this.account(accountId, now);
          const requestCode = randomId() + randomId(),
            expires = now + 86400000;
          const hash = await digestId(`online-erasure-v1|${requestCode}`);
          this.ctx.storage.sql.exec(
            'INSERT OR REPLACE INTO online_erasure_requests VALUES(?,?,?)',
            accountId,
            hash,
            expires,
          );
          return json({ v: 1, requestCode, expires });
        }
        if (action === 'erasure-preview' || action === 'erase') {
          if (typeof body.requestCode !== 'string' || !/^[a-f0-9]{64}$/.test(body.requestCode))
            return failure('request', 400);
          const hash = await digestId(`online-erasure-v1|${body.requestCode}`);
          const request = this.row<{ account: string; expires: number }>(
            'SELECT account,expires FROM online_erasure_requests WHERE code_hash=? AND expires>?',
            hash,
            now,
          );
          if (!request) return failure('request', 404);
          const accountId = request.account;
          this.account(accountId, now);
          const { counts, roundsWhere, connectionsWhere } = this.accountRows(accountId);
          if (action === 'erasure-preview') {
            const expires = Math.min(request.expires, now + 600000);
            return json({
              v: 1,
              accountId,
              counts,
              expires,
              confirmationToken: await signValue(
                { v: 1, kind: 'online-erasure', accountId, hash, expires },
                this.env.SIGNING_SECRET,
              ),
            });
          }
          const confirmation =
            typeof body.confirmationToken === 'string'
              ? await verifyValue(body.confirmationToken, this.env.SIGNING_SECRET)
              : null;
          if (
            !object(confirmation) ||
            confirmation.v !== 1 ||
            confirmation.kind !== 'online-erasure' ||
            confirmation.accountId !== accountId ||
            confirmation.hash !== hash ||
            !Number.isSafeInteger(confirmation.expires) ||
            Number(confirmation.expires) <= now
          )
            return failure('confirmation', 403);
          // Remove notification destinations before erasing the key needed to retry cleanup.
          if (this.env.PUSH) {
            const cleaned = await this.env.PUSH.get(
              this.env.PUSH.idFromName(`account:${accountId}`),
            ).fetch('https://internal/erase');
            if (!cleaned.ok) return failure('cleanup', 503);
          }
          this.ctx.storage.transactionSync(() => {
            this.purchases.erase(accountId, now);
            this.ctx.storage.sql.exec(
              `DELETE FROM online_rounds WHERE ${roundsWhere}`,
              ...Array(4).fill(accountId),
            );
            this.ctx.storage.sql.exec(
              `DELETE FROM online_connections WHERE ${connectionsWhere}`,
              accountId,
              accountId,
            );
            this.ctx.storage.sql.exec('DELETE FROM online_rewards WHERE account=?', accountId);
            this.ctx.storage.sql.exec('DELETE FROM online_memberships WHERE account=?', accountId);
            this.ctx.storage.sql.exec(
              'DELETE FROM online_erasure_requests WHERE account=?',
              accountId,
            );
            this.ctx.storage.sql.exec('DELETE FROM online_accounts WHERE id=?', accountId);
          });
          await this.schedulePurchaseCleanup();
          return json({ v: 1, deleted: true, counts });
        }
        if (action === 'session') {
          const accountId = String(body.accountId),
            membership = body.membership as VerifiedMembership;
          this.account(accountId, now);
          const previous = this.row<MemberRow>(
            'SELECT * FROM online_memberships WHERE club=? AND member=?',
            membership.clubId,
            membership.memberId,
          );
          const alias = this.row<MemberRow>(
            'SELECT * FROM online_memberships WHERE club=? AND account=?',
            membership.clubId,
            accountId,
          );
          if (
            (previous && previous.account !== accountId) ||
            (alias && alias.member !== membership.memberId)
          )
            return failure('identity-conflict', 409);
          const epoch = previous ? previous.epoch + (previous.active ? 0 : 1) : 1;
          this.ctx.storage.sql.exec(
            'INSERT OR REPLACE INTO online_memberships VALUES(?,?,?,?,?,?,?,?)',
            membership.clubId,
            membership.memberId,
            accountId,
            JSON.stringify(membership),
            1,
            epoch,
            previous?.rating ?? 1000,
            previous?.games ?? 0,
          );
          const actor: OnlineActor = {
            accountId,
            clubId: membership.clubId,
            memberId: membership.memberId,
            epoch,
          };
          const expires = now + ONLINE.accessMs;
          return json({
            ...(await this.accountResponse(accountId, now)),
            accessToken: await signValue(
              { v: 1, kind: 'online', ...actor, expires },
              this.env.SIGNING_SECRET,
            ),
            expires,
            participantToken: await signValue(
              {
                v: 1,
                kind: 'participant',
                clubId: actor.clubId,
                memberId: actor.memberId,
                expires: now + ONLINE.roundMs,
              },
              this.env.SIGNING_SECRET,
            ),
            membership: {
              clubId: actor.clubId,
              memberId: actor.memberId,
              nickname: membership.nickname,
              allowedGameIds: membership.allowedGameIds,
            },
            rating: { value: Math.round(previous?.rating ?? 1000), games: previous?.games ?? 0 },
          });
        }
        if (action === 'connection') {
          const connection = body.connection as ConnectionRecord;
          this.member(connection.host);
          this.member(connection.guest);
          if (
            connection.host.clubId !== connection.guest.clubId ||
            connection.host.accountId === connection.guest.accountId
          )
            return failure('membership', 403);
          const old = this.row<{ body: string }>(
            'SELECT body FROM online_connections WHERE id=?',
            connection.roomId,
          );
          if (old && old.body !== JSON.stringify(connection)) return failure('connection', 409);
          this.ctx.storage.sql.exec(
            'INSERT OR IGNORE INTO online_connections VALUES(?,?,?)',
            connection.roomId,
            JSON.stringify(connection),
            connection.expires,
          );
          return json({ registered: true });
        }
        if (action === 'prepare-reward') {
          const accountId = String(body.accountId);
          this.account(accountId, now);
          if (typeof body.unit !== 'string' || !/^\d{6,30}$/.test(body.unit))
            return failure('reward-unavailable', 503);
          const count = this.row<{ n: number }>(
            'SELECT count(*) AS n FROM online_rewards WHERE account=? AND created>?',
            accountId,
            now - 60_000,
          )!.n;
          if (count >= 4) return failure('rate', 429);
          const id = randomId(),
            expires = now + ONLINE.rewardMs;
          this.ctx.storage.sql.exec(
            'INSERT INTO online_rewards VALUES(?,?,?,?,?,NULL,NULL)',
            id,
            accountId,
            body.unit,
            now,
            expires,
          );
          return json({
            v: 1,
            rewardId: id,
            userId: accountId,
            customData: id,
            expires,
            rewardAmount: 5,
            rewardItem: 'matches',
          });
        }
        if (action === 'reward-status') {
          const row = this.row<{ transaction_id: string | null; expires: number }>(
            'SELECT transaction_id,expires FROM online_rewards WHERE id=? AND account=?',
            String(body.rewardId),
            String(body.accountId),
          );
          if (!row) return failure('reward', 404);
          return json({
            v: 1,
            status: row.transaction_id ? 'granted' : row.expires <= now ? 'expired' : 'pending',
            account: this.account(String(body.accountId), now),
          });
        }
        if (action === 'grant-reward') {
          const reward = body.reward as VerifiedReward;
          return this.ctx.storage.transactionSync(() => {
            const row = this.row<{
              account: string;
              unit: string;
              created: number;
              expires: number;
              transaction_id: string | null;
            }>('SELECT * FROM online_rewards WHERE id=?', reward.rewardId);
            if (
              !row ||
              row.account !== reward.userId ||
              row.unit !== reward.adUnit ||
              reward.timestamp < row.created - 5000 ||
              reward.timestamp > row.expires
            )
              return failure('reward', 400);
            if (row.transaction_id)
              return row.transaction_id === reward.transactionId
                ? json({ granted: true })
                : failure('reward-used', 409);
            if (
              this.row('SELECT id FROM online_rewards WHERE transaction_id=?', reward.transactionId)
            )
              return failure('transaction-used', 409);
            const account = this.account(row.account, now);
            if (!Number.isSafeInteger(account.balance + 5)) return failure('balance', 409);
            this.ctx.storage.sql.exec(
              'UPDATE online_accounts SET balance=balance+5 WHERE id=?',
              row.account,
            );
            this.ctx.storage.sql.exec(
              'UPDATE online_rewards SET transaction_id=?,granted=? WHERE id=?',
              reward.transactionId,
              now,
              reward.rewardId,
            );
            return json({ granted: true });
          });
        }
        if (!actor) return failure('credential', 401);
        const member = this.member(actor);
        const membership = JSON.parse(member.body) as VerifiedMembership;
        if (action === 'membership') return json({ ...membership, actor });
        if (action === 'refresh-membership') {
          const fresh = body.membership as VerifiedMembership;
          if (
            fresh.clubId !== actor.clubId ||
            fresh.memberId !== actor.memberId ||
            fresh.endpoint !== membership.endpoint ||
            fresh.nativeClubId !== membership.nativeClubId
          )
            return failure('membership', 403);
          this.ctx.storage.sql.exec(
            'UPDATE online_memberships SET body=? WHERE club=? AND member=?',
            JSON.stringify(fresh),
            actor.clubId,
            actor.memberId,
          );
          return json({ refreshed: true });
        }
        if (action === 'deactivate') {
          this.deactivate(actor.clubId, actor.memberId);
          return json({ removed: true });
        }
        if (action === 'ranking-candidates')
          return json({
            endpoint: membership.endpoint,
            memberIds: this.rows<{ member: string }>(
              'SELECT member FROM online_memberships WHERE club=? AND active=1 AND games>0 ORDER BY rating DESC,member LIMIT 50',
              actor.clubId,
            ).map((x) => x.member),
          });
        if (action === 'ranking') {
          const activeIds = new Set(body.activeIds as string[]);
          const checked = body.checkedIds as string[];
          for (const id of checked) if (!activeIds.has(id)) this.deactivate(actor.clubId, id);
          for (const current of (body.currentMembers as Array<{ id: string; nickname: string }>) ??
            []) {
            const row = this.row<MemberRow>(
              'SELECT * FROM online_memberships WHERE club=? AND member=?',
              actor.clubId,
              current.id,
            );
            if (row)
              this.ctx.storage.sql.exec(
                'UPDATE online_memberships SET body=? WHERE club=? AND member=?',
                JSON.stringify({ ...JSON.parse(row.body), nickname: current.nickname }),
                actor.clubId,
                current.id,
              );
          }
          const rows = this.rows<MemberRow>(
            'SELECT * FROM online_memberships WHERE club=? AND active=1 AND games>0 ORDER BY rating DESC,member LIMIT 50',
            actor.clubId,
          ).filter((row) => activeIds.has(row.member));
          const rank = (rating: number) =>
            1 +
            this.row<{ n: number }>(
              'SELECT count(*) AS n FROM online_memberships WHERE club=? AND active=1 AND games>0 AND rating>?',
              actor.clubId,
              rating,
            )!.n;
          return json({
            v: 1,
            clubId: actor.clubId,
            entries: rows.map((row) => ({
              memberId: row.member,
              nickname: (JSON.parse(row.body) as VerifiedMembership).nickname,
              rating: Math.round(row.rating),
              games: row.games,
              rank: rank(row.rating),
            })),
            me: {
              memberId: actor.memberId,
              rating: Math.round(member.rating),
              games: member.games,
              rank: member.games ? rank(member.rating) : null,
            },
          });
        }
        if (action === 'propose') return json(this.propose(actor, body.proposal, now), 201);
        const id = String(body.matchId),
          round = this.round(id, actor, now);
        if (action === 'round-members')
          return json({
            endpoint: membership.endpoint,
            nativeClubId: membership.nativeClubId,
            members: round.members.map((x) => x.memberId),
            game: round.state.game,
          });
        if (action === 'round') return json(this.roundResponse(round, actor.memberId));
        if (action === 'ready') {
          if (round.state.status !== 'pending') return failure('round-state', 409);
          if (this.account(actor.accountId, now).balance < 1) return failure('balance', 409);
          if (!round.state.ready.includes(actor.memberId)) round.state.ready.push(actor.memberId);
          this.saveRound(round);
          return json(this.roundResponse(round, actor.memberId));
        }
        if (action === 'cancel') {
          if (round.state.status === 'cancelled')
            return json(this.roundResponse(round, actor.memberId));
          if (round.state.status !== 'pending') return failure('round-state', 409);
          round.state.status = 'cancelled';
          this.saveRound(round);
          return json(this.roundResponse(round, actor.memberId));
        }
        if (action === 'commit') {
          if (round.host !== actor.accountId) return failure('role', 403);
          if (
            ['committed', 'finished', 'disputed'].includes(round.state.status) &&
            round.state.receipt
          )
            return json(this.roundResponse(round, actor.memberId));
          if (round.state.status !== 'pending') return failure('round-state', 409);
          if (body.clubStopped === true) return failure('club-stopped', 403);
          if (round.members.some((m) => !round.state.ready.includes(m.memberId)))
            return failure('not-ready', 409);
          const activeIds = new Set(body.activeIds as string[]);
          if (round.members.some((m) => !activeIds.has(m.memberId)))
            return failure('membership', 403);
          const receipt = await signValue(
            { v: 1, kind: 'round', id, clubId: round.clubId, started: now },
            this.env.SIGNING_SECRET,
          );
          return this.ctx.storage.transactionSync(() => {
            for (const item of round.members) {
              const row = this.row<MemberRow>(
                'SELECT * FROM online_memberships WHERE club=? AND member=?',
                round.clubId,
                item.memberId,
              );
              if (!row?.active || row.account !== item.accountId) reject('membership', 403);
              if (this.account(item.accountId, now).balance < 1) reject('balance', 409);
            }
            for (const item of round.members)
              this.ctx.storage.sql.exec(
                'UPDATE online_accounts SET balance=balance-1 WHERE id=?',
                item.accountId,
              );
            round.state.status = 'committed';
            round.state.receipt = receipt;
            round.state.expires = now + ONLINE.roundMs;
            this.saveRound(round);
            return json(this.roundResponse(round, actor.memberId));
          });
        }
        if (action === 'result') {
          const result = body.result;
          if (
            !resultValid(
              result,
              round.members.map((m) => m.memberId),
            )
          )
            return failure('result', 400);
          const canonical = {
            outcomeDigest: result.outcomeDigest,
            placements: [...result.placements].sort((a, b) => a.memberId.localeCompare(b.memberId)),
            ratedEligible: result.ratedEligible,
          };
          const old = round.reports[actor.memberId];
          if (old && JSON.stringify(old) === JSON.stringify(canonical))
            return json(this.roundResponse(round, actor.memberId));
          if (round.state.status !== 'committed') return failure('round-state', 409);
          if (
            old ||
            Object.values(round.reports).some(
              (report) => JSON.stringify(report) !== JSON.stringify(canonical),
            )
          ) {
            round.state.status = 'disputed';
            round.state.rated = false;
            this.saveRound(round);
            return json(this.roundResponse(round, actor.memberId));
          }
          round.reports[actor.memberId] = canonical;
          if (Object.keys(round.reports).length === round.members.length) {
            this.ctx.storage.transactionSync(() => {
              round.state.rated = round.state.rated && canonical.ratedEligible;
              if (round.state.rated) {
                const players = round.members.map((item) => {
                  const row = this.row<MemberRow>(
                    'SELECT * FROM online_memberships WHERE club=? AND member=?',
                    round.clubId,
                    item.memberId,
                  );
                  if (!row || !row.active || row.account !== item.accountId)
                    return reject('membership', 403);
                  return {
                    id: item.memberId,
                    rating: row.rating,
                    rank: canonical.placements.find((p) => p.memberId === item.memberId)!.rank,
                  };
                });
                round.ratingChanges = {};
                for (const [memberId, rating] of eloChanges(players)) {
                  this.ctx.storage.sql.exec(
                    'UPDATE online_memberships SET rating=?,games=games+1 WHERE club=? AND member=?',
                    rating,
                    round.clubId,
                    memberId,
                  );
                  round.ratingChanges[memberId] = {
                    before: Math.round(players.find((player) => player.id === memberId)!.rating),
                    after: Math.round(rating),
                  };
                }
              }
              round.state.status = 'finished';
              this.saveRound(round);
            });
          } else this.saveRound(round);
          return json(this.roundResponse(round, actor.memberId));
        }
        return failure('route', 404);
      } catch (error) {
        if (error instanceof Rejection) return failure(error.code, error.status);
        return failure('unavailable', 503);
      }
    });
  }
}

export function onlineLedger(env: Env, action: string, body: unknown): Promise<Response> {
  if (!env.ONLINE) return Promise.resolve(failure('disabled', 503));
  return env.ONLINE.get(
    env.ONLINE.idFromName(
      `clubhouse-ledger-v1:${env.ONLINE_ENVIRONMENT === 'test' ? 'test' : 'production'}`,
    ),
  ).fetch(
    new Request(`https://internal/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}
