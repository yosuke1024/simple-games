import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { PASS_BUDGET, PassBudget, passCallKind } from '../src/passBudget.ts';
import { PurchaseLedger } from '../src/purchaseLedger.ts';
import type { PassCallKind } from '../src/passVerification.ts';
import type { Env } from '../src/env.ts';

const now = Date.UTC(2026, 11, 2, 23, 59);
const kinds = Object.keys(PASS_BUDGET) as PassCallKind[];
function setup() {
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec(query: string, ...values: Array<string | number | null>) {
      const rows = db.prepare(query).all(...values);
      return { toArray: () => rows };
    },
  } as unknown as SqlStorage;
  return { db, sql, budget: new PassBudget(sql) };
}
const spend = (budget: PassBudget, kind: PassCallKind, count: number, at = now) => {
  for (let i = 0; i < count; i++) assert(budget.charge(kind, at), `${kind} ${i}`);
};

describe('pass store-read budget', () => {
  it('allows exactly the daily budget of each kind, then refuses', () => {
    const { budget } = setup();
    for (const kind of kinds) {
      spend(budget, kind, PASS_BUDGET[kind]);
      assert.equal(budget.charge(kind, now), false);
      assert.equal(budget.charge(kind, now + 1), false);
    }
  });
  it('keeps the kinds separate', () => {
    const { budget, db } = setup();
    spend(budget, 'recover', PASS_BUDGET.recover);
    assert.equal(budget.charge('recover', now), false);
    for (const kind of ['activate', 'recheck', 'preconsume'] as const)
      assert(budget.charge(kind, now));
    assert.deepEqual(
      db
        .prepare('SELECT kind,reads FROM store_pass_budget ORDER BY kind')
        .all()
        .map((row) => ({ ...row })),
      [
        { kind: 'activate', reads: 1 },
        { kind: 'preconsume', reads: 1 },
        { kind: 'recheck', reads: 1 },
        { kind: 'recover', reads: PASS_BUDGET.recover },
      ],
    );
  });
  it('resets at 00:00 UTC and deletes the previous day', () => {
    const { budget, db } = setup();
    spend(budget, 'recover', PASS_BUDGET.recover);
    spend(budget, 'activate', 3);
    assert.equal(budget.charge('recover', now), false);
    const next = Date.UTC(2026, 11, 3, 0, 0);
    assert(budget.charge('recover', next));
    assert.deepEqual(
      db
        .prepare('SELECT day,kind,reads FROM store_pass_budget')
        .all()
        .map((row) => ({ ...row })),
      [{ day: '2026-12-03', kind: 'recover', reads: 1 }],
    );
  });
  it('stores only the day, the kind and the count', () => {
    const { budget, db } = setup();
    spend(budget, 'activate', 1);
    assert.deepEqual(
      db
        .prepare('PRAGMA table_info(store_pass_budget)')
        .all()
        .map((column) => column.name),
      ['day', 'kind', 'reads'],
    );
  });
  it('never touches the remove_ads budget', () => {
    const { budget, db, sql } = setup();
    new PurchaseLedger(sql, {} as Env);
    new PassBudget(sql);
    for (const kind of kinds) spend(budget, kind, 5);
    assert.deepEqual(db.prepare('SELECT * FROM online_purchase_budget').all(), []);
  });
  it('recognizes only the four kinds', () => {
    for (const kind of kinds) assert(passCallKind(kind));
    for (const value of [
      'toString',
      'constructor',
      '__proto__',
      'ACTIVATE',
      '',
      1,
      null,
      undefined,
    ])
      assert.equal(passCallKind(value), false);
  });
});
