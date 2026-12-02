import { it } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { canonicalTimeZone, calendarDay, eloChanges, resultValid } from '../src/onlinePolicy.ts';
import {
  importRewardKeys,
  unitComponent,
  verifyRewardCallback,
} from '../src/rewardVerification.ts';

it('uses server time in a fixed valid IANA zone', () => {
  assert.equal(canonicalTimeZone('made/up'), 'UTC');
  assert.equal(calendarDay('Asia/Tokyo', Date.parse('2026-12-01T15:00:00Z')), '2026-12-02');
  assert.equal(
    calendarDay('America/Los_Angeles', Date.parse('2026-12-01T15:00:00Z')),
    '2026-12-01',
  );
});
it('normalizes pairwise Elo across two to four humans and ties', () => {
  assert.deepEqual(
    [
      ...eloChanges([
        { id: 'a', rating: 1000, rank: 1 },
        { id: 'b', rating: 1000, rank: 2 },
      ]),
    ],
    [
      ['a', 1016],
      ['b', 984],
    ],
  );
  const ratings = eloChanges(
    ['a', 'b', 'c', 'd'].map((id, i) => ({ id, rating: 1000, rank: i ? 2 : 1 })),
  );
  assert.equal(ratings.get('a'), 1016);
  assert.ok(Math.abs([...ratings.values()].reduce((a, b) => a + b) - 4000) < 0.00001);
  assert.equal(ratings.get('b'), ratings.get('d'));
  assert.equal(
    resultValid(
      {
        outcomeDigest: 'a'.repeat(64),
        ratedEligible: true,
        placements: [
          { memberId: 'a', rank: 1 },
          { memberId: 'a', rank: 2 },
        ],
      },
      ['a', 'b'],
    ),
    false,
  );
});
it('verifies AdMob DER signatures and binds reward, user, unit and timestamp', async () => {
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const keys = await importRewardKeys({
    keys: [
      {
        keyId: 123,
        base64: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
      },
    ],
  });
  const now = Date.now(),
    units = new Set(['1234567890']);
  const params = {
    ad_network: '5450213213286189855',
    ad_unit: '1234567890',
    custom_data: 'a'.repeat(32),
    reward_amount: '5',
    reward_item: 'matches',
    timestamp: String(now),
    transaction_id: 'transaction_123',
    user_id: 'b'.repeat(32),
  };
  const callback = (changes: Record<string, string> = {}, suffix = '') => {
    const prefix = new URLSearchParams({ ...params, ...changes }).toString() + suffix;
    const signature = sign('sha256', Buffer.from(prefix), pair.privateKey).toString('base64url');
    return new URL(
      `https://remote.test/v2/online/rewards/admob/ssv?${prefix}&signature=${signature}&key_id=123`,
    );
  };
  assert.equal((await verifyRewardCallback(callback(), units, now, async () => keys))?.amount, 5);
  const refreshes: boolean[] = [];
  assert.equal(
    (
      await verifyRewardCallback(callback(), units, now, async (_now, force) => {
        refreshes.push(!!force);
        return force ? keys : new Map();
      })
    )?.amount,
    5,
  );
  assert.deepEqual(refreshes, [false, true]);
  await assert.rejects(
    verifyRewardCallback(callback(), units, now, async () => {
      throw new Error('keys-unavailable');
    }),
    /keys-unavailable/,
  );
  for (const change of [
    { reward_amount: '10' },
    { reward_item: 'coins' },
    { ad_unit: '9999999999' },
    { custom_data: 'invalid' },
    { user_id: 'invalid' },
    { timestamp: String(now + 600001) },
    { timestamp: String(now - 86400001) },
  ] as Array<Record<string, string>>)
    assert.equal(await verifyRewardCallback(callback(change), units, now, async () => keys), null);
  assert.equal(
    await verifyRewardCallback(callback({}, '&reward_amount=5'), units, now, async () => keys),
    null,
  );
  const tampered = callback();
  tampered.search = tampered.search.replace('transaction_123', 'transaction_124');
  assert.equal(await verifyRewardCallback(tampered, units, now, async () => keys), null);
  const unknownKey = callback();
  unknownKey.search = unknownKey.search.replace('key_id=123', 'key_id=456');
  assert.equal(await verifyRewardCallback(unknownKey, units, now, async () => keys), null);
  assert.equal(unitComponent('ca-app-pub-123456789/1234567890'), '1234567890');
});
