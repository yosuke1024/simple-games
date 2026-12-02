import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { PurchaseLedger } from '../src/purchaseLedger.ts';
import { PURCHASE, type VerifiedPurchase } from '../src/purchaseVerification.ts';
import type { Env } from '../src/env.ts';

const now = Date.UTC(2026, 11, 2, 3);
const day = '2026-12-02';
const purchase: VerifiedPurchase = {
  id: 'verified-purchase',
  platform: 'android',
  environment: 'production',
  reference: 'never-store-plain',
  valid: true,
};
function setup() {
  const db = new DatabaseSync(':memory:');
  const sql = {
    exec(query: string, ...values: Array<string | number | null>) {
      const stmt = db.prepare(query);
      const rows = stmt.all(...values);
      return { toArray: () => rows };
    },
  } as unknown as SqlStorage;
  const env = { ALLOW_TEST_PURCHASES: '0' } as Env;
  return { ledger: new PurchaseLedger(sql, env), db, env };
}
describe('verified purchase credit ledger', () => {
  it('promotes once per account/day and purchase/day, then rolls over to five', () => {
    const { ledger } = setup();
    assert.deepEqual(ledger.floor('a', day, now), { dailyFloor: 3, promote: false });
    assert(ledger.commit('a', purchase, 'encrypted', 'Asia/Tokyo', now));
    assert.deepEqual(ledger.floor('a', day, now), { dailyFloor: 5, promote: true });
    assert.deepEqual(ledger.floor('a', day, now + 1), { dailyFloor: 5, promote: false });
    ledger.commit('a', purchase, 'encrypted', 'Asia/Tokyo', now + 2);
    assert.equal(ledger.floor('a', day, now + 3).promote, false);
    assert.deepEqual(ledger.floor('a', '2026-12-03', now + PURCHASE.freshMs), {
      dailyFloor: 5,
      promote: true,
    });
  });
  it('restoring transfers exclusive benefit without refilling any installation twice', () => {
    const { ledger } = setup();
    ledger.commit('a', purchase, 'encrypted', 'Asia/Tokyo', now);
    assert(ledger.floor('a', day, now).promote);
    ledger.commit('b', purchase, 'encrypted', 'Asia/Tokyo', now + 1);
    assert.equal(ledger.floor('a', day, now + 2).dailyFloor, 3);
    assert.deepEqual(ledger.floor('b', day, now + 2), { dailyFloor: 5, promote: false });
    ledger.commit('a', purchase, 'encrypted', 'Asia/Tokyo', now + 3);
    assert.equal(ledger.floor('a', day, now + 4).promote, false);
    ledger.commit(
      'a',
      { ...purchase, id: 'other-store-purchase' },
      'encrypted',
      'Asia/Tokyo',
      now + 5,
    );
    assert.equal(ledger.floor('a', day, now + 6).promote, false);
  });
  it('keeps purchase calendar fixed across restore timezone changes', () => {
    const { ledger, db } = setup();
    ledger.commit('a', purchase, 'encrypted', 'Asia/Tokyo', now);
    ledger.floor('a', day, now);
    ledger.commit('b', purchase, 'encrypted', 'Pacific/Kiritimati', now + 1);
    assert.equal(ledger.floor('b', '2026-12-03', now + 2).promote, false);
    assert.equal(
      db.prepare('SELECT grant_zone FROM online_purchases').get()!.grant_zone,
      'Asia/Tokyo',
    );
  });
  it('coalesces refreshes, expires outage grace, and a refund does not renew grace', () => {
    const { ledger } = setup();
    ledger.commit('a', purchase, 'encrypted', 'UTC', now);
    const stale = now + PURCHASE.freshMs;
    assert(ledger.prepare('a', stale, false).lookup);
    assert(ledger.prepare('a', stale + 1, false).cached);
    assert.equal(ledger.floor('a', day, now + PURCHASE.graceMs - 1).dailyFloor, 5);
    assert.equal(ledger.floor('a', day, now + PURCHASE.graceMs).dailyFloor, 3);
    ledger.commit('a', { ...purchase, valid: false }, 'encrypted', 'UTC', stale);
    assert.equal(ledger.floor('a', day, stale).dailyFloor, 3);
  });
  it('cannot revive a transferred purchase with a stale in-flight refresh', () => {
    const { ledger } = setup();
    ledger.commit('a', purchase, 'encrypted', 'UTC', now);
    const refresh = ledger.prepare('a', now + PURCHASE.freshMs, false).lookup!;
    ledger.commit('b', purchase, 'encrypted', 'UTC', now + PURCHASE.freshMs + 1);
    assert.equal(
      ledger.commit('a', purchase, 'encrypted', 'UTC', now + PURCHASE.freshMs + 2, refresh),
      false,
    );
    assert.equal(ledger.floor('a', day, now + PURCHASE.freshMs + 2).dailyFloor, 3);
    assert.equal(ledger.floor('b', day, now + PURCHASE.freshMs + 2).dailyFloor, 5);
  });
  it('default-off test gate applies to stored benefits, not just incoming receipts', () => {
    const { ledger, env } = setup();
    const test = { ...purchase, environment: 'test' as const };
    assert.equal(ledger.commit('a', test, 'encrypted', 'UTC', now), false);
    env.ALLOW_TEST_PURCHASES = '1';
    assert(ledger.commit('a', test, 'encrypted', 'UTC', now));
    assert.equal(ledger.floor('a', day, now).dailyFloor, 5);
    env.ALLOW_TEST_PURCHASES = '0';
    assert.equal(ledger.floor('a', day, now).dailyFloor, 3);
  });
  it('erases provider reference and account link, retains only bounded anti-refill tombstone', () => {
    const { ledger, db } = setup();
    ledger.commit('a', purchase, 'encrypted', 'UTC', now);
    ledger.floor('a', day, now);
    ledger.erase('a', now + 1);
    const erased = db.prepare('SELECT * FROM online_purchases').get()!;
    assert.equal(erased.account, null);
    assert.equal(erased.reference, '');
    assert.equal(erased.verified, 0);
    assert.equal(ledger.count('a'), 0);
    ledger.commit('b', purchase, 'encrypted', 'UTC', now + 2);
    assert.equal(ledger.floor('b', day, now + 3).promote, false);
    ledger.erase('b', now + 4);
    ledger.prepare('c', now + 4 + 2 * PURCHASE.freshMs, false);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM online_purchases').get()!.n, 0);
  });
  it('bounds attempts per account and globally without allocating purchase records', () => {
    const { ledger, db } = setup();
    for (let i = 0; i < 6; i++) assert.equal(ledger.prepare('a', now, true).cached, false);
    assert.equal(ledger.prepare('a', now, true).limited, true);
    assert.equal(ledger.prepare('a', now + PURCHASE.retryMs, true).cached, false);
    db.prepare('UPDATE online_purchase_budget SET attempts=3000').run();
    assert.equal(ledger.prepare('b', now, true).limited, true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM online_purchases').get()!.n, 0);
  });
});
