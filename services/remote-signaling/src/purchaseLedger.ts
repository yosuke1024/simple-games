import type { Env } from './env';
import { calendarDay } from './onlinePolicy';
import { PURCHASE, testPurchasesAllowed, type VerifiedPurchase } from './purchaseVerification';

interface PurchaseRow {
  id: string;
  account: string | null;
  platform: 'ios' | 'android';
  environment: 'production' | 'test';
  reference: string;
  verified: number;
  next_check: number;
  valid: number;
  generation: number;
  grant_day: string;
  grant_zone: string;
  erase_after: number;
}
export interface PurchaseRefresh {
  id: string;
  generation: number;
  platform: 'ios' | 'android';
  environment: 'production' | 'test';
  reference: string;
}
/** Called only inside OnlineLedger's serialized request/transaction boundary. */
export class PurchaseLedger {
  constructor(
    private sql: SqlStorage,
    private env: Env,
  ) {
    sql.exec(
      'CREATE TABLE IF NOT EXISTS online_purchases(id TEXT PRIMARY KEY,account TEXT UNIQUE,platform TEXT NOT NULL,environment TEXT NOT NULL,reference TEXT NOT NULL,verified INTEGER NOT NULL,next_check INTEGER NOT NULL,valid INTEGER NOT NULL,generation INTEGER NOT NULL,grant_day TEXT NOT NULL,grant_zone TEXT NOT NULL,erase_after INTEGER NOT NULL)',
    );
    sql.exec(
      'CREATE TABLE IF NOT EXISTS online_purchase_accounts(account TEXT PRIMARY KEY,grant_day TEXT NOT NULL,hour INTEGER NOT NULL,attempts INTEGER NOT NULL)',
    );
    sql.exec(
      'CREATE TABLE IF NOT EXISTS online_purchase_budget(day TEXT PRIMARY KEY,attempts INTEGER NOT NULL)',
    );
    sql.exec('CREATE INDEX IF NOT EXISTS online_purchase_erasure ON online_purchases(erase_after)');
  }
  private row<T>(query: string, ...args: SqlStorageValue[]) {
    return this.sql.exec(query, ...args).toArray()[0] as unknown as T | undefined;
  }
  private eligible(row: PurchaseRow, now: number) {
    return (
      row.valid === 1 &&
      now < row.verified + PURCHASE.graceMs &&
      (row.environment === 'production' || testPurchasesAllowed(this.env))
    );
  }
  floor(account: string, day: string, now: number): { dailyFloor: 3 | 5; promote: boolean } {
    const row = this.row<PurchaseRow>('SELECT * FROM online_purchases WHERE account=?', account);
    if (!row || !this.eligible(row, now)) return { dailyFloor: 3, promote: false };
    const applied = this.row<{ grant_day: string }>(
      'SELECT grant_day FROM online_purchase_accounts WHERE account=?',
      account,
    );
    if (applied && applied.grant_day >= day) return { dailyFloor: 5, promote: false };
    const purchaseDay = calendarDay(row.grant_zone, now);
    const promote = purchaseDay > row.grant_day;
    // Mark even if the balance already exceeds five, or this purchase was used on
    // another installation today. Restoring/toggling must never refill repeatedly.
    this.sql.exec(
      'INSERT INTO online_purchase_accounts VALUES(?,?,0,0) ON CONFLICT(account) DO UPDATE SET grant_day=excluded.grant_day',
      account,
      day,
    );
    if (promote)
      this.sql.exec('UPDATE online_purchases SET grant_day=? WHERE id=?', purchaseDay, row.id);
    return { dailyFloor: 5, promote };
  }
  prepare(
    account: string,
    now: number,
    claim: boolean,
  ): { cached: boolean; lookup?: PurchaseRefresh; limited?: boolean } {
    this.cleanup(now);
    const row = this.row<PurchaseRow>('SELECT * FROM online_purchases WHERE account=?', account);
    if (claim && row && this.eligible(row, now) && row.verified + PURCHASE.freshMs > now)
      return { cached: true };
    if (
      !claim &&
      (!row ||
        !row.reference ||
        row.next_check > now ||
        (row.environment === 'test' && !testPurchasesAllowed(this.env)))
    )
      return { cached: true };
    const hour = Math.floor(now / PURCHASE.retryMs);
    const counter = this.row<{ hour: number; attempts: number }>(
      'SELECT hour,attempts FROM online_purchase_accounts WHERE account=?',
      account,
    );
    const attempts = counter?.hour === hour ? counter.attempts : 0;
    const day = calendarDay('UTC', now);
    const total =
      this.row<{ attempts: number }>('SELECT attempts FROM online_purchase_budget WHERE day=?', day)
        ?.attempts ?? 0;
    if (attempts >= 6 || total >= 3000) return { cached: true, limited: true };
    this.sql.exec(
      'INSERT INTO online_purchase_accounts VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET hour=excluded.hour,attempts=excluded.attempts',
      account,
      '',
      hour,
      attempts + 1,
    );
    this.sql.exec('DELETE FROM online_purchase_budget WHERE day<?', day);
    this.sql.exec(
      'INSERT INTO online_purchase_budget VALUES(?,?) ON CONFLICT(day) DO UPDATE SET attempts=excluded.attempts',
      day,
      total + 1,
    );
    if (!claim && row) {
      // Reserve the next retry before I/O. Parallel balance requests coalesce;
      // a network timeout neither extends verification freshness nor grants credit.
      this.sql.exec(
        'UPDATE online_purchases SET next_check=? WHERE id=?',
        now + PURCHASE.retryMs,
        row.id,
      );
      return {
        cached: false,
        lookup: {
          id: row.id,
          generation: row.generation,
          platform: row.platform,
          environment: row.environment,
          reference: row.reference,
        },
      };
    }
    return { cached: false };
  }
  commit(
    account: string,
    purchase: VerifiedPurchase,
    sealedReference: string,
    zone: string,
    now: number,
    refresh?: PurchaseRefresh,
  ): boolean {
    const old = this.row<PurchaseRow>('SELECT * FROM online_purchases WHERE id=?', purchase.id);
    if (
      refresh &&
      (!old ||
        old.account !== account ||
        old.generation !== refresh.generation ||
        old.id !== refresh.id)
    )
      return false;
    if (purchase.environment === 'test' && !testPurchasesAllowed(this.env)) return false;
    if (!purchase.valid) {
      // A verified refund can invalidate the existing binding; a new invalid
      // receipt never creates or transfers an entitlement.
      if (old)
        this.sql.exec(
          'UPDATE online_purchases SET valid=0,verified=?,next_check=?,generation=generation+1 WHERE id=?',
          now,
          now + PURCHASE.freshMs,
          old.id,
        );
      return false;
    }
    // One benefit per installation and one installation per purchase. Replaced
    // proof material is erased, while its short anti-replay tombstone survives.
    this.sql.exec(
      "UPDATE online_purchases SET account=NULL,reference='',valid=0,erase_after=? WHERE account=? AND id<>?",
      now + 2 * 86400000,
      account,
      purchase.id,
    );
    this.sql.exec(
      'INSERT INTO online_purchases VALUES(?,?,?,?,?,?,?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET account=excluded.account,reference=excluded.reference,verified=excluded.verified,next_check=excluded.next_check,valid=1,generation=online_purchases.generation+1,erase_after=0',
      purchase.id,
      account,
      purchase.platform,
      purchase.environment,
      sealedReference,
      now,
      now + PURCHASE.freshMs,
      1,
      (old?.generation ?? 0) + 1,
      old?.grant_day ?? '',
      old?.grant_zone ?? zone,
    );
    return true;
  }
  erase(account: string, now: number) {
    this.sql.exec(
      "UPDATE online_purchases SET account=NULL,reference='',verified=0,next_check=0,valid=0,generation=generation+1,erase_after=? WHERE account=?",
      now + 2 * 86400000,
      account,
    );
    this.sql.exec('DELETE FROM online_purchase_accounts WHERE account=?', account);
  }
  count(account: string) {
    return this.row<{ n: number }>(
      'SELECT COUNT(*) AS n FROM online_purchases WHERE account=?',
      account,
    )!.n;
  }
  cleanup(now: number) {
    this.sql.exec(
      'DELETE FROM online_purchases WHERE id IN (SELECT id FROM online_purchases WHERE erase_after>0 AND erase_after<=? LIMIT 100)',
      now,
    );
  }
  nextCleanup(): number | undefined {
    return (
      this.row<{ expires: number | null }>(
        'SELECT MIN(erase_after) expires FROM online_purchases WHERE erase_after>0',
      )?.expires ?? undefined
    );
  }
}
