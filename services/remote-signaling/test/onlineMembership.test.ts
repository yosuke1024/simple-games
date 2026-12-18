import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Env } from '../src/env.ts';
import { checkMemberships, verifyMembership } from '../src/onlineMembership.ts';

const endpoint = 'https://club.test/clubs/c_fake';
const env = {
  ONLINE_ENVIRONMENT: 'test',
  ONLINE_CLUB_ORIGINS: 'https://club.test',
  CLUB_VERIFICATION_SECRET: 'membership-unit-test-secret-at-least-32-chars',
} as unknown as Env;
const original = globalThis.fetch;
let answer: unknown;
const requests: string[] = [];
function serve(value: unknown) {
  answer = value;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requests.push(String(input));
    return new Response(JSON.stringify(answer), {
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}
afterEach(() => {
  globalThis.fetch = original;
  requests.length = 0;
});
const status = (club: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  v: 1,
  club: { id: 'c_fake', ...club },
  allowedGameIds: null,
  members: [{ id: 'm_fake1', nickname: 'Fake One' }],
  ...extra,
});

describe('club stopped mark in the membership answer', () => {
  it('only the literal boolean true means stopped', async () => {
    for (const [club, stopped] of [
      [{}, false],
      [{ stopped: true }, true],
      [{ stopped: false }, false],
      [{ stopped: 'true' }, false],
      [{ stopped: 1 }, false],
      [{ stopped: {} }, false],
      [{ stopped: null }, false],
    ] as const) {
      serve(status(club));
      const checked = await checkMemberships(endpoint, ['m_fake1'], env);
      assert.equal(checked.stopped, stopped, JSON.stringify(club));
      assert.equal(checked.nativeClubId, 'c_fake');
      assert.deepEqual(checked.members, [{ id: 'm_fake1', nickname: 'Fake One' }]);
    }
    assert.equal(requests.length, 7);
    assert(requests.every((url) => url === `${endpoint}/api/v1/online-membership/status`));
  });
  it('still ignores unknown keys at the top level, in club and in members', async () => {
    serve({
      ...status({ stopped: true, future: 'x' }, { future: [1, 2] }),
      members: [{ id: 'm_fake1', nickname: 'Fake One', future: true }],
    });
    const checked = await checkMemberships(endpoint, ['m_fake1'], env);
    assert.deepEqual(checked, {
      nativeClubId: 'c_fake',
      allowedGameIds: null,
      members: [{ id: 'm_fake1', nickname: 'Fake One' }],
      stopped: true,
    });
  });
  it('an answer that is otherwise invalid is still refused whatever the mark says', async () => {
    serve(status({ stopped: true }, { v: 2 }));
    await assert.rejects(checkMemberships(endpoint, ['m_fake1'], env), /club-unavailable/);
  });
  it('the member check never carries the mark into the membership it returns', async () => {
    serve({
      v: 1,
      club: { id: 'c_fake', stopped: true },
      allowedGameIds: ['ludo'],
      member: { id: 'm_fake1', nickname: 'Fake One' },
    });
    const membership = await verifyMembership(endpoint, 'fake-member-token-000000', env);
    assert.equal('stopped' in membership, false);
    assert.equal(JSON.stringify(membership).includes('stopped'), false);
    assert.deepEqual(Object.keys(membership).sort(), [
      'allowedGameIds',
      'clubId',
      'endpoint',
      'memberId',
      'nativeClubId',
      'nickname',
    ]);
  });
});
