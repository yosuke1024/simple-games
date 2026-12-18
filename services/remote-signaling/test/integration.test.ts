import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildWorker as build } from './buildWorker.ts';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from 'ws';
import { LIMITS } from '../src/policy.ts';

interface Invitation {
  id: string;
  hostToken: string;
  guestToken: string;
  expires: number;
  inviteExpires: number;
}
type Message = {
  type: string;
  attempt?: string;
  expires?: number;
  from?: string;
  payload?: string;
};
const origin = 'https://localhost';
const signingSecret = 'integration-only-signing-secret-with-over-32-bytes';
let server: Miniflare;
let address: string;
let directory: string;
let script: string;
const sockets = new Set<WebSocket>();
function options() {
  return convertV4MiniflareOptions({
    workers: [
      {
        name: 'remote-beta-test',
        script,
        modules: true,
        compatibilityDate: '2026-11-01',
        bindings: { SERVICE_ENABLED: '1', SIGNING_SECRET: signingSecret },
        durableObjects: {
          ROOMS: { className: 'SignalingRoom', useSQLite: true },
          ADMISSION: { className: 'Admission', useSQLite: true },
        },
        ratelimits: {
          EDGE_RATE: { namespace_id: '2026120186', simple: { limit: 120, period: 60 } },
        },
      },
    ],
    resourcePersistencePath: directory,
  });
}
async function api(path: string, init: RequestInit = {}): Promise<globalThis.Response> {
  return fetch(`${address}${path}`, { ...init, headers: { Origin: origin, ...init.headers } });
}
async function create(): Promise<Invitation> {
  const response = await api('/v1/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"v":2,"seat":1}',
  });
  assert.equal(response.status, 201);
  return response.json() as Promise<Invitation>;
}
class Client {
  readonly socket: WebSocket;
  private messages: Message[] = [];
  private waiters: Array<(value: Message) => void> = [];
  readonly opened: Promise<void>;
  private readonly closeResult: Promise<{ code: number; reason: string }>;
  get closed(): Promise<{ code: number; reason: string }> {
    return this.closedWithin(3_000);
  }
  closedWithin(milliseconds: number): Promise<{ code: number; reason: string }> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error(`close deadline: ${this.socket.readyState}`)),
        milliseconds,
      );
      this.closeResult.then((value) => {
        clearTimeout(timeout);
        resolve(value);
      }, reject);
    });
  }
  constructor(invite: Invitation, role: 'host' | 'guest') {
    // Bound Node client's TCP teardown independently of the protocol. Assertions
    // still require the real server Close frame/code (no frame would yield 1006).
    const options: WebSocket.ClientOptions & { closeTimeout: number } = {
      origin,
      closeTimeout: 1_000,
    };
    this.socket = new WebSocket(
      `${address.replace('http:', 'ws:')}/v1/rooms/${invite.id}`,
      ['sg-signal.v2', `sg-token.${role === 'host' ? invite.hostToken : invite.guestToken}`],
      options,
    );
    sockets.add(this.socket);
    this.opened = new Promise((resolve, reject) => {
      this.socket.once('open', resolve);
      this.socket.once('error', reject);
    });
    this.closeResult = new Promise((resolve) =>
      this.socket.once('close', (code, reason) => resolve({ code, reason: reason.toString() })),
    );
    this.socket.on('message', (raw) => {
      const value = JSON.parse(raw.toString()) as Message;
      const waiter = this.waiters.shift();
      if (waiter) waiter(value);
      else this.messages.push(value);
    });
  }
  async next(): Promise<Message> {
    const value = this.messages.shift();
    if (value) return value;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('message deadline')), 2_000);
      this.waiters.push((message) => {
        clearTimeout(timeout);
        resolve(message);
      });
    });
  }
  send(frame: unknown) {
    this.socket.send(JSON.stringify(frame));
  }
}
async function pair(invite: Invitation) {
  const host = new Client(invite, 'host');
  await host.opened;
  const guest = new Client(invite, 'guest');
  await guest.opened;
  const [a, b] = await Promise.all([host.next(), guest.next()]);
  assert.equal(a.type, 'ready');
  assert.deepEqual(a, b);
  assert.match(a.attempt!, /^[a-f0-9]{32}$/);
  assert.ok(a.expires! <= Date.now() + LIMITS.attemptMs);
  return { host, guest, attempt: a.attempt };
}
async function exchange(host: Client, guest: Client) {
  const offer = 'A'.repeat(100),
    answer = 'B'.repeat(100);
  host.send({ type: 'signal', payload: offer });
  assert.deepEqual(await guest.next(), { type: 'signal', from: 'host', payload: offer });
  guest.send({ type: 'signal', payload: answer });
  assert.deepEqual(await host.next(), { type: 'signal', from: 'guest', payload: answer });
}
async function finish(host: Client, guest: Client) {
  host.send({ type: 'done' });
  guest.send({ type: 'done' });
  assert.equal((await host.closed).code, 1000);
  assert.equal((await guest.closed).code, 1000);
}
before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'sg-signaling-test-'));
  const output = await build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    external: ['cloudflare:workers'],
  });
  script = output.outputFiles![0]!.text;
  server = new Miniflare(options());
  address = (await server.ready).origin;
});
after(async () => {
  for (const socket of sockets) if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
  if (server) await server.dispose();
  if (directory) await rm(directory, { recursive: true, force: true });
});
describe('HTTP + actual localhost WebSocket transport', { timeout: 90_000 }, () => {
  it('rejects other origins, raw-secret bodies, query credentials and guest revocation', async () => {
    assert.equal(
      (
        await fetch(`${address}/v1/rooms`, {
          method: 'POST',
          headers: { Origin: 'https://evil.example' },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api('/v1/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{"v":2,"seat":1,"secret":"never"}',
        })
      ).status,
      400,
    );
    const invite = await create();
    assert.equal((await api(`/v1/rooms/${invite.id}?token=secret`)).status, 400);
    assert.equal(
      (
        await api(`/v1/rooms/${invite.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${invite.guestToken}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await api(`/v1/rooms/${'b'.repeat(32)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${invite.hostToken}` },
        })
      ).status,
      401,
    );
  });
  it('exchanges only two bundles, closes after both done, resumes the same room after service restart', async () => {
    const invite = await create();
    let { host, guest, attempt } = await pair(invite);
    await exchange(host, guest);
    await finish(host, guest);
    await server.dispose();
    server = new Miniflare(options());
    address = (await server.ready).origin;
    const resumed = await pair(invite);
    assert.notEqual(resumed.attempt, attempt);
    host = resumed.host;
    guest = resumed.guest;
    await exchange(host, guest);
    await finish(host, guest);
    const end = await api(`/v1/rooms/${invite.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${invite.hostToken}` },
    });
    assert.equal(end.status, 204);
    const denied = new Client(invite, 'guest');
    await assert.rejects(denied.opened, /410/);
  });
  it('allows one done side to close while the other side finishes', async () => {
    const { host, guest } = await pair(await create());
    await exchange(host, guest);
    host.send({ type: 'done' });
    host.socket.close(1000);
    await host.closed;
    assert.equal(guest.socket.readyState, WebSocket.OPEN);
    guest.send({ type: 'done' });
    assert.equal((await guest.closed).code, 1000);
  });
  it('does not replace an occupied role or accept early answer/game/repeated frames', async () => {
    const invite = await create();
    const host = new Client(invite, 'host');
    await host.opened;
    const duplicate = new Client(invite, 'host');
    await assert.rejects(duplicate.opened, /409/);
    const guest = new Client(invite, 'guest');
    await guest.opened;
    await Promise.all([host.next(), guest.next()]);
    guest.send({ type: 'signal', payload: 'A'.repeat(100) });
    assert.equal((await host.closed).code, 1008);
    await guest.closed;
    const retry = await pair(invite);
    retry.host.send({ type: 'game', payload: 'A'.repeat(100) });
    assert.equal((await retry.guest.closed).code, 1008);
    await retry.host.closed;
    const third = await pair(invite);
    third.host.send({ type: 'signal', payload: 'A'.repeat(100) });
    await third.guest.next();
    third.host.send({ type: 'signal', payload: 'A'.repeat(100) });
    assert.equal((await third.guest.closed).code, 1008);
    await third.host.closed;
  });
  it('caps binary/oversized traffic and six recovery attempts', async () => {
    const oversized = await pair(await create());
    oversized.host.socket.send('A'.repeat(LIMITS.frameBytes + 1));
    assert.equal((await oversized.guest.closed).code, 1009);
    await oversized.host.closed;
    const binary = await pair(await create());
    binary.host.socket.send(Buffer.alloc(20));
    assert.equal((await binary.guest.closed).code, 1008);
    await binary.host.closed;
    const invite = await create();
    for (let i = 0; i < LIMITS.attempts; i++) {
      const { host, guest } = await pair(invite);
      await exchange(host, guest);
      await finish(host, guest);
    }
    await assert.rejects(new Client(invite, 'host').opened, /429/);
  });
  it('serves an inert private invite page without starting signaling', async () => {
    const response = await fetch(`${address}/invite`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy')!, /connect-src 'none'/);
    const page = await response.text();
    assert.ok(page.includes('com.pixapps.simplegames://remote'));
    assert.ok(!page.includes('https://analytics'));
  });
  it('preserves waiting sockets across hibernation and enforces a real 60-second negotiation alarm', async () => {
    const invite = await create();
    const host = new Client(invite, 'host');
    await host.opened;
    await server.unsafeEvictDurableObject('remote-beta-test', 'SignalingRoom', {
      name: invite.id,
      webSockets: 'hibernate',
    });
    const guest = new Client(invite, 'guest');
    await guest.opened;
    const [a, b] = await Promise.all([host.next(), guest.next()]);
    assert.deepEqual(a, b);
    assert.equal(a.type, 'ready');
    const started = Date.now();
    const ended = await Promise.all([host.closedWithin(65_000), guest.closedWithin(65_000)]);
    assert.deepEqual(
      ended.map((close) => close.code),
      [4000, 4000],
    );
    assert.ok(Date.now() - started >= 58_000);
  });
  it('persists and enforces the source-hour room creation cap across a restart', async () => {
    // Use this case's own source instead of assuming the earlier 60-second
    // alarm test did not cross an hour boundary and reset that source's count.
    const createFromSource = () =>
      api('/v1/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.250' },
        body: '{"v":2,"seat":1}',
      });
    for (let i = 0; i < LIMITS.ipRoomsHour; i++) {
      if (i === Math.floor(LIMITS.ipRoomsHour / 2)) {
        await server.dispose();
        server = new Miniflare(options());
        address = (await server.ready).origin;
      }
      assert.equal((await createFromSource()).status, 201);
    }
    assert.equal((await createFromSource()).status, 429);
  });
});
