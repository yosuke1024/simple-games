import { calendarDay } from './onlinePolicy';
import type { PassCallKind } from './passVerification';

/** Store reads per UTC day and call kind. Launch values; not yet tuned against real traffic. */
export const PASS_BUDGET = {
  activate: 1000,
  recover: 200,
  recheck: 1000,
  preconsume: 500,
} as const satisfies Record<PassCallKind, number>;

export const passCallKind = (value: unknown): value is PassCallKind =>
  typeof value === 'string' && Object.hasOwn(PASS_BUDGET, value);

/** Called only inside OnlineLedger's serialized request boundary. Rows hold no purchase data. */
export class PassBudget {
  constructor(private sql: SqlStorage) {
    sql.exec(
      'CREATE TABLE IF NOT EXISTS store_pass_budget(day TEXT NOT NULL,kind TEXT NOT NULL,reads INTEGER NOT NULL,PRIMARY KEY(day,kind))',
    );
  }
  /** Counts one store read; false when the kind's budget for the UTC day is spent. */
  charge(kind: PassCallKind, now: number): boolean {
    const day = calendarDay('UTC', now);
    this.sql.exec('DELETE FROM store_pass_budget WHERE day<?', day);
    const reads =
      (
        this.sql
          .exec('SELECT reads FROM store_pass_budget WHERE day=? AND kind=?', day, kind)
          .toArray()[0] as { reads: number } | undefined
      )?.reads ?? 0;
    if (reads >= PASS_BUDGET[kind]) return false;
    this.sql.exec(
      'INSERT INTO store_pass_budget VALUES(?,?,?) ON CONFLICT(day,kind) DO UPDATE SET reads=excluded.reads',
      day,
      kind,
      reads + 1,
    );
    return true;
  }
}
