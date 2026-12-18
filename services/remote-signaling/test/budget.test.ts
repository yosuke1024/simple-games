import { it } from 'node:test';
import assert from 'node:assert/strict';
import { admit, type Counters } from '../src/budget.ts';
import { LIMITS } from '../src/policy.ts';

it('enforces per-IP, global-hour and global-day budgets and expires pseudonyms', () => {
  const now = 24 * 3_600_000;
  let state: Counters | undefined;
  for (let i = 0; i < LIMITS.ipRoomsHour; i++) state = admit(state, 'one-ip', now)!;
  assert.equal(admit(state, 'one-ip', now), null);
  for (let i = LIMITS.ipRoomsHour; i < LIMITS.roomsHour; i++) state = admit(state, `ip-${i}`, now)!;
  assert.equal(admit(state, 'new-ip', now), null);
  const reset = admit(state, 'one-ip', now + 3_600_000)!;
  assert.equal(reset.daily, LIMITS.roomsHour + 1);
  assert.deepEqual(reset.ips, { 'one-ip': 1 });
  const fullDay = { ...reset, daily: LIMITS.roomsDay };
  assert.equal(admit(fullDay, 'new-ip', now + 7_200_000), null);
  const nextDay = admit(fullDay, 'new-ip', now + 86_400_000)!;
  assert.equal(nextDay.daily, 1);
  assert.equal(nextDay.hourly, 1);
  assert.deepEqual(nextDay.ips, { 'new-ip': 1 });
  assert.equal(state!.daily, LIMITS.roomsHour); // Pure transition never mutates prior state.
});
