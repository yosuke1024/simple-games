import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { admissionKey, signCredential, verifyCredential } from '../src/auth.ts';
import {
  frameAllowed,
  LIMITS,
  makeRoom,
  parseFrame,
  roomDeadline,
  type Credential,
  type Pair,
} from '../src/policy.ts';

const secret = 'test-only-signing-secret-with-32-bytes-minimum';
const now = 1_800_000_000_000;
const credential: Credential = {
  v: 2,
  room: 'a'.repeat(32),
  role: 'host',
  seat: 2,
  created: now,
  expires: now + LIMITS.roomMs,
};
describe('signed credentials are separate from the client E2E secret', () => {
  it('binds role, room, seat and exact lifetime and rejects tampering', async () => {
    const token = await signCredential(credential, secret);
    assert.deepEqual(await verifyCredential(token, secret, now), credential);
    const [body, signature] = token.split('.');
    for (const patch of [
      { role: 'guest' },
      { room: 'b'.repeat(32) },
      { seat: 3 },
      { expires: now + 9_000_000 },
    ]) {
      const changed = Buffer.from(JSON.stringify({ ...credential, ...patch })).toString(
        'base64url',
      );
      assert.equal(await verifyCredential(`${changed}.${signature}`, secret, now), null);
    }
    assert.equal(await verifyCredential(`${body}.${'A'.repeat(43)}`, secret, now), null);
    assert.equal(await verifyCredential(token, `${secret}wrong`, now), null);
  });
  it('rejects expired, future, overlong and invalid signed claims', async () => {
    const token = await signCredential(credential, secret);
    assert.equal(await verifyCredential(token, secret, credential.expires), null);
    assert.equal(await verifyCredential(token, secret, now - 5_001), null);
    assert.equal(await verifyCredential('x'.repeat(701), secret, now), null);
    for (const patch of [
      { seat: 0 },
      { seat: 4 },
      { expires: credential.expires + 1 },
      { extra: true },
    ]) {
      assert.equal(
        await verifyCredential(
          await signCredential({ ...credential, ...patch }, secret),
          secret,
          now,
        ),
        null,
      );
    }
  });
  it('rotates IP pseudonyms by hour and keeps them domain-separated from credentials', async () => {
    const current = await admissionKey('192.0.2.1', secret, 10);
    assert.match(current, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(current, await admissionKey('192.0.2.1', secret, 11));
    assert.notEqual(current, await admissionKey('192.0.2.2', secret, 10));
    assert.equal(await verifyCredential(current, secret, now), null);
  });
});
describe('signal-only protocol budgets', () => {
  const payload = 'A'.repeat(100);
  it('accepts only exact signal/done objects and bounded base64url text', () => {
    assert.deepEqual(parseFrame(JSON.stringify({ type: 'signal', payload })), {
      type: 'signal',
      payload,
    });
    assert.deepEqual(parseFrame('{"type":"done"}'), { type: 'done' });
    for (const value of [
      null,
      [],
      { type: 'chat', text: 'hi' },
      { type: 'done', text: 'hi' },
      { type: 'signal', payload, role: 'guest' },
      { type: 'signal', payload: '+' },
      { type: 'signal', payload: 'あ'.repeat(10000) },
      { type: 'signal', payload: 'A'.repeat(LIMITS.payloadChars + 1) },
    ]) {
      assert.equal(parseFrame(JSON.stringify(value)), null);
    }
    assert.equal(parseFrame(new ArrayBuffer(10)), null);
    assert.equal(parseFrame('invalid'), null);
  });
  it('allows only host offer, guest answer, and one done each', () => {
    const pair: Pair = {
      id: 'a'.repeat(32),
      deadline: now,
      sent: { host: false, guest: false },
      done: { host: false, guest: false },
    };
    const signal = { type: 'signal' as const, payload };
    assert.equal(frameAllowed(pair, 'guest', signal), false);
    assert.equal(frameAllowed(pair, 'host', { type: 'done' }), false);
    assert.equal(frameAllowed(pair, 'host', signal), true);
    pair.sent.host = true;
    assert.equal(frameAllowed(pair, 'host', signal), false);
    assert.equal(frameAllowed(pair, 'guest', signal), true);
    pair.sent.guest = true;
    assert.equal(frameAllowed(pair, 'host', { type: 'done' }), true);
    pair.done.host = true;
    assert.equal(frameAllowed(pair, 'host', { type: 'done' }), false);
    assert.equal(frameAllowed(pair, 'host', signal), false);
  });
  it('keeps initial invitation short and only completed pairs reconnectable', () => {
    const room = makeRoom('a'.repeat(32), 1, now);
    assert.equal(roomDeadline(room), now + 600_000);
    room.connected = true;
    assert.equal(roomDeadline(room), now + 7_200_000);
  });
});
