// Authorized, bounded rollout check. Never log credentials, keys, rooms or frames.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, rm, stat } from 'node:fs/promises';
import WebSocket from 'ws';

const [mode, file] = process.argv.slice(2);
if (!['prepare', 'verify'].includes(mode) || !file?.startsWith('/tmp/')) {
  throw new Error('Use prepare|verify and a new /tmp/ credential file');
}
const origin = 'https://simple-games-remote-beta.snapmeal.workers.dev';
const sockets = new Set();
const rooms = [];
const utf8 = (value) => new TextEncoder().encode(value);
let stage = 'health',
  legacy,
  lobby,
  prepared = false,
  cleaned = true;
const call = (path, method = 'GET', body, token) =>
  fetch(origin + path, {
    method,
    signal: AbortSignal.timeout(12_000),
    headers: {
      Origin: 'https://localhost',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function json(path, method, body, token, status = 200) {
  const response = await call(path, method, body, token);
  assert.equal(response.status, status);
  return response.json();
}
class Peer {
  constructor(path, protocol, token) {
    this.ws = new WebSocket(
      origin.replace('https:', 'wss:') + path,
      [protocol, 'sg-token.' + token],
      { origin: 'https://localhost', closeTimeout: 1000 },
    );
    sockets.add(this.ws);
    this.queue = [];
    this.waiting = [];
    this.opened = new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.closed = new Promise((resolve) => this.ws.once('close', resolve));
    this.ws.on('message', (raw) => {
      const value = JSON.parse(raw.toString()),
        take = this.waiting.shift();
      if (take) take(value);
      else this.queue.push(value);
    });
  }
  next() {
    if (this.queue.length) return Promise.resolve(this.queue.shift());
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('message timeout')), 8000);
      this.waiting.push((value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });
  }
  send(value) {
    this.ws.send(JSON.stringify(value));
  }
}
async function key(name) {
  const pair = await crypto.subtle.generateKey(
    { name, namedCurve: 'P-256' },
    true,
    name === 'ECDSA' ? ['sign', 'verify'] : ['deriveBits'],
  );
  return {
    pair,
    public: Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url'),
  };
}
async function envelopeKey(privateKey, publicKey, reservationId) {
  const peer = await crypto.subtle.importKey(
    'raw',
    Buffer.from(publicKey, 'base64url'),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, privateKey, 256);
  const source = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: utf8(reservationId), info: utf8('sg-public-invite-v1') },
    source,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
async function pair(room, signing) {
  const host = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.hostToken);
  await host.opened;
  const guest = new Peer(`/v1/rooms/${room.id}`, 'sg-signal.v2', room.guestToken);
  await guest.opened;
  if (signing) {
    const challenge = await guest.next();
    assert.equal(challenge.type, 'challenge');
    const proof = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      signing.pair.privateKey,
      utf8(`sg-public-v1|${room.id}|guest|${challenge.challenge}`),
    );
    guest.send({ type: 'auth', proof: Buffer.from(proof).toString('base64url') });
  }
  const [a, b] = await Promise.all([host.next(), guest.next()]);
  assert.equal(a.type, 'ready');
  assert.deepEqual(a, b);
  for (const [from, to, role] of [
    [host, guest, 'host'],
    [guest, host, 'guest'],
  ]) {
    const payload = randomBytes(96).toString('base64url');
    from.send({ type: 'signal', payload });
    assert.deepEqual(await to.next(), { type: 'signal', from: role, payload });
  }
  host.send({ type: 'done' });
  guest.send({ type: 'done' });
  assert.deepEqual(await Promise.all([host.closed, guest.closed]), [1000, 1000]);
}
const lobbyPath = () => `/v1/lobbies/ludo/${lobby.id}`;
const deadline = setTimeout(() => {
  process.exitCode = 1;
  for (const socket of sockets) socket.terminate();
  console.error('FAIL: bounded rollout timeout');
}, 90_000);
try {
  assert.equal((await call('/health')).status, 200);
  if (mode === 'prepare') {
    stage = 'old-v2-predeploy';
    legacy = await json('/v1/rooms', 'POST', { v: 2, seat: 1 }, undefined, 201);
    await writeFile(file, JSON.stringify(legacy), { flag: 'wx', mode: 0o600 });
    await pair(legacy);
    prepared = true;
    console.log('PASS: old-v2 setup; private credentials stored mode 0600');
  } else {
    stage = 'old-v2-postdeploy';
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    legacy = JSON.parse(await readFile(file, 'utf8'));
    await pair(legacy);
    assert.equal(
      (await call(`/v1/rooms/${legacy.id}`, 'DELETE', undefined, legacy.guestToken)).status,
      403,
    );
    const invitePage = await call('/invite');
    assert.equal(invitePage.status, 200);
    assert.equal(invitePage.headers.get('cache-control'), 'no-store');
    assert.equal(invitePage.headers.get('referrer-policy'), 'no-referrer');
    console.log('PASS: old-v2 recovery and role isolation');
    stage = 'public-create-search';
    const host = await key('ECDSA');
    lobby = await json(
      '/v1/lobbies',
      'POST',
      {
        v: 1,
        game: 'ludo',
        protocol: 7,
        capacity: 4,
        seats: [1, 2, 3],
        humans: 1,
        chat: true,
        hostKey: host.public,
      },
      undefined,
      201,
    );
    const control = new Peer(lobbyPath(), 'sg-lobby.v1', lobby.hostToken);
    await control.opened;
    const candidates = (
      await json('/v1/lobbies/search', 'POST', { v: 1, game: 'ludo', protocol: 7, chat: true })
    ).candidates;
    assert.ok(candidates.length <= 3);
    for (const candidate of candidates) {
      assert.deepEqual(
        Object.keys(candidate).sort(),
        [
          'id',
          'game',
          'protocol',
          'capacity',
          'occupied',
          'available',
          'chat',
          'hostKey',
          'expires',
        ].sort(),
      );
    }
    // Never select or contact another person's candidate during a rollout check.
    const own = candidates.find((candidate) => candidate.id === lobby.id);
    if (own) {
      assert.equal(own.available, 3);
      assert.equal(own.occupied, 1);
    }
    const joined = [];
    for (let i = 0; i < 3; i++) {
      stage = 'public-reserve-encrypted-invite';
      const signing = await key('ECDSA'),
        exchange = await key('ECDH'),
        hostExchange = await key('ECDH');
      const reservation = await json(
        lobbyPath() + '/reservations',
        'POST',
        { guestKey: signing.public, exchangeKey: exchange.public },
        undefined,
        201,
      );
      const notice = await control.next();
      assert.equal(notice.type, 'reserved');
      assert.equal(notice.reservation.id, reservation.id);
      const rpath = lobbyPath() + '/reservations/' + reservation.id;
      const room = await json(rpath + '/room', 'POST', {}, lobby.hostToken, 201);
      rooms.push(room);
      const invitation = {
        v: 2,
        kind: 'offer',
        id: room.id,
        secret: randomBytes(32).toString('hex'),
        hostKey: host.public,
        guestToken: room.guestToken,
        expires: room.inviteExpires,
        resumeExpires: room.expires,
        label: 'P-8EABCD',
        listing: JSON.stringify({
          v: 2,
          label: 'P-8EABCD',
          roomName: 'Ludo test',
          gameId: 'ludo',
          protocol: 7,
          available: true,
        }),
        seat: reservation.seat,
      };
      const plain =
        origin + '/invite#' + Buffer.from(JSON.stringify(invitation)).toString('base64url');
      const additionalData = utf8(
        `sg-public-v1|${lobby.id}|${reservation.id}|${reservation.seat}|${signing.public}|${exchange.public}|${host.public}`,
      );
      const iv = randomBytes(12);
      const encrypted = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData },
        await envelopeKey(hostExchange.pair.privateKey, exchange.public, reservation.id),
        utf8(plain),
      );
      const envelope = Buffer.concat([iv, Buffer.from(encrypted)]).toString('base64url');
      await json(
        rpath + '/fulfill',
        'POST',
        { envelope, exchangeKey: hostExchange.public },
        lobby.hostToken,
      );
      const ready = await json(rpath, 'GET', undefined, reservation.reservationToken);
      assert.equal(ready.state, 'ready');
      assert.equal(ready.hostKey, host.public);
      const bytes = Buffer.from(ready.envelope, 'base64url');
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData },
        await envelopeKey(exchange.pair.privateKey, ready.exchangeKey, reservation.id),
        bytes.subarray(12),
      );
      assert.equal(new TextDecoder().decode(decrypted), plain);
      stage = 'public-proof-bound-setup';
      await pair(room, signing);
      joined.push({ room, signing });
    }
    console.log(
      'PASS: three atomic reservations, encrypted invitation exchange, guest proofs and setup',
    );
    stage = 'public-close-cancel-one-keep-two';
    const keepRooms = joined.slice(0, 2).map((entry) => entry.room.id);
    control.send({ type: 'presence', seats: [3], humans: 3, keepRooms });
    const closed = await json(lobbyPath() + '/close', 'POST', { keepRooms }, lobby.hostToken);
    assert.equal(closed.closed, true);
    assert.deepEqual(closed.kept.sort(), keepRooms.sort());
    assert.equal(await control.closed, 1000);
    const after = (
      await json('/v1/lobbies/search', 'POST', { v: 1, game: 'ludo', protocol: 7, chat: true })
    ).candidates;
    assert.ok(after.every((candidate) => candidate.id !== lobby.id));
    const revoked = new Peer(
      `/v1/rooms/${joined[2].room.id}`,
      'sg-signal.v2',
      joined[2].room.guestToken,
    );
    await assert.rejects(revoked.opened, /410/);
    stage = 'public-retained-recovery';
    for (const entry of joined.slice(0, 2)) await pair(entry.room, entry.signing);
    console.log('PASS: close cancels unjoined room, hides recruiting and preserves two recoveries');
  }
} catch {
  process.exitCode = 1;
  console.error('FAIL: public rollout check at ' + stage);
} finally {
  clearTimeout(deadline);
  for (const socket of sockets) if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
  const cleanupStatuses = [];
  if (lobby) {
    try {
      const response = await call(
        lobbyPath() + '/close',
        'POST',
        { keepRooms: [] },
        lobby.hostToken,
      );
      cleanupStatuses.push(response.status);
      cleaned = response.status === 200 && cleaned;
    } catch {
      cleanupStatuses.push(0);
      cleaned = false;
    }
  }
  for (const room of [...rooms, ...(legacy && !prepared ? [legacy] : [])]) {
    try {
      const response = await call(`/v1/rooms/${room.id}`, 'DELETE', undefined, room.hostToken);
      cleanupStatuses.push(response.status);
      // A room cancelled by close is already revoked; DELETE correctly returns 410.
      cleaned = [204, 410].includes(response.status) && cleaned;
    } catch {
      cleanupStatuses.push(0);
      cleaned = false;
    }
  }
  if (!prepared && cleaned) await rm(file, { force: true });
  if (!prepared) console.log('Cleanup HTTP statuses: ' + cleanupStatuses.join(','));
  if (!cleaned) {
    await writeFile(file, JSON.stringify({ legacy, lobby, rooms }), { mode: 0o600 });
    process.exitCode = 1;
    console.error('FAIL: cleanup incomplete; private cleanup ledger retained');
  } else if (!prepared)
    console.log('PASS: recruiting closed, fixture rooms revoked and private file removed');
}
