// Controlled transport-only check. Prints stages/counts, never rooms, tokens or frames.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import WebSocket from 'ws';

const origin = process.argv[2];
if (!origin || !/^https:\/\/simple-games-remote-beta\.snapmeal\.workers\.dev$|^http:\/\/localhost:\d+$/.test(origin)) {
  throw new Error('Pass the dedicated beta origin or localhost development origin');
}
const peers = new Set();
let stage = 'health';
let invite;
const headers = { Origin: 'https://localhost', 'Content-Type': 'application/json' };
const call = (path, options = {}) => fetch(`${origin}${path}`, { ...options, signal: AbortSignal.timeout(15_000), headers: { ...headers, ...options.headers } });
function socket(role) {
  const ws = new WebSocket(`${origin.replace(/^http/, 'ws')}/v1/rooms/${invite.id}`, ['sg-signal.v2', `sg-token.${invite[`${role}Token`]}`], { origin: headers.Origin, closeTimeout: 1_000 });
  peers.add(ws);
  const messages = [], waiting = [];
  const opened = new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const closed = new Promise((resolve) => ws.once('close', (code) => resolve(code)));
  ws.on('message', (raw) => { const value = JSON.parse(raw.toString()); const receive = waiting.shift(); if (receive) receive(value); else messages.push(value); });
  const next = () => messages.length ? Promise.resolve(messages.shift()) : new Promise((resolve) => waiting.push(resolve));
  return { ws, opened, closed, next, send: (value) => ws.send(JSON.stringify(value)) };
}
async function paired() {
  const host = socket('host'); await host.opened;
  const duplicate = socket('host'); await assert.rejects(duplicate.opened);
  const guest = socket('guest'); await guest.opened;
  const [a, b] = await Promise.all([host.next(), guest.next()]);
  assert.deepEqual(a, b); assert.equal(a.type, 'ready');
  return { host, guest };
}
async function exchange(host, guest) {
  for (const [from, to, role] of [[host, guest, 'host'], [guest, host, 'guest']]) {
    const payload = randomBytes(96).toString('base64url');
    from.send({ type: 'signal', payload });
    assert.deepEqual(await to.next(), { type: 'signal', from: role, payload });
  }
  host.send({ type: 'done' }); guest.send({ type: 'done' });
  assert.deepEqual(await Promise.all([host.closed, guest.closed]), [1000, 1000]);
}
const timeout = setTimeout(() => { process.exitCode = 1; for (const peer of peers) peer.terminate(); process.stderr.write(`smoke timeout at ${stage}\n`); }, 40_000);
try {
  assert.equal((await call('/health')).status, 200);
  stage = 'create';
  const created = await call('/v1/rooms', { method: 'POST', body: '{"v":2,"seat":1}' });
  assert.equal(created.status, 201); invite = await created.json();
  stage = 'role-credential';
  assert.equal((await call(`/v1/rooms/${invite.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${invite.guestToken}` } })).status, 403);
  stage = 'initial-setup';
  let { host, guest } = await paired(); await exchange(host, guest);
  stage = 'same-room-recovery';
  ({ host, guest } = await paired()); await exchange(host, guest);
  stage = 'reject-game-message';
  ({ host, guest } = await paired());
  host.send({ type: 'game', payload: 'forbidden' });
  assert.deepEqual(await Promise.all([host.closed, guest.closed]), [1008, 1008]);
  stage = 'revoke';
  assert.equal((await call(`/v1/rooms/${invite.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${invite.hostToken}` } })).status, 204);
  await assert.rejects(socket('guest').opened);
  console.log('PASS: create, role isolation, occupied-role refusal, 2-bundle setup, same-room recovery, game-message refusal, host revocation');
} catch {
  process.exitCode = 1;
  console.error(`FAIL: signaling smoke at ${stage}`);
} finally {
  clearTimeout(timeout);
  for (const peer of peers) if (peer.readyState !== WebSocket.CLOSED) peer.terminate();
  // Best-effort revocation after an interrupted smoke. No credentials are printed.
  if (invite) {
    try { await call(`/v1/rooms/${invite.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${invite.hostToken}` } }); } catch { /* room has its own finite expiry */ }
  }
}
