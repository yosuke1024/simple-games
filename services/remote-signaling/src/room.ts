import { DurableObject } from 'cloudflare:workers';
import { randomId, verifyGuestProof } from './auth';
import { failure, json, type Env } from './env';
import {
  frameAllowed,
  LIMITS,
  makeRoom,
  parseFrame,
  PROTOCOL,
  roomDeadline,
  exactKeys,
  object,
  type Credential,
  type Role,
  type Room,
} from './policy';

interface Attachment {
  role: Role;
  serial: number;
  attempt?: string;
  challenge?: { value: string; expires: number };
}
/** Hibernating sockets. Durable data is lifecycle metadata only, never frames. */
export class SignalingRoom extends DurableObject<Env> {
  private room?: Room;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get<Room>('room');
    });
  }
  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }
  private attachment(socket: WebSocket): Attachment {
    return socket.deserializeAttachment() as Attachment;
  }
  private closeAll(code: number, reason: string): void {
    for (const socket of this.sockets()) {
      try {
        socket.close(code, reason);
      } catch {
        /* already gone */
      }
    }
  }
  private async save(): Promise<void> {
    const room = this.room;
    if (!room) return;
    await this.ctx.storage.put('room', room);
    await this.ctx.storage.setAlarm(
      Math.min(room.expires, room.pair?.deadline ?? room.waitDeadline ?? room.expires),
    );
    const challenges = this.sockets()
      .map((socket) => this.attachment(socket))
      .filter((a) => room.live[a.role] === a.serial && a.challenge)
      .map((a) => a.challenge!.expires);
    if (challenges.length)
      await this.ctx.storage.setAlarm(
        Math.min(
          room.expires,
          room.pair?.deadline ?? room.waitDeadline ?? room.expires,
          ...challenges,
        ),
      );
  }
  private async expire(now: number): Promise<void> {
    const room = this.room;
    if (!room) return;
    if (now >= room.expires) {
      this.closeAll(4000, 'expired');
      this.room = undefined;
      await this.ctx.storage.deleteAll();
      return;
    }
    for (const socket of this.sockets()) {
      const a = this.attachment(socket);
      if (a.challenge && a.challenge.expires <= now && room.live[a.role] === a.serial) {
        delete room.live[a.role];
        socket.close(1008, 'authentication');
        await this.save();
      }
    }
    if (
      (room.pair && now >= room.pair.deadline) ||
      (room.waitDeadline && now >= room.waitDeadline)
    ) {
      room.live = {};
      this.closeAll(4000, 'deadline');
      delete room.pair;
      delete room.waitDeadline;
      await this.save();
    }
  }
  async fetch(request: Request): Promise<Response> {
    const now = Date.now();
    await this.expire(now);
    // Only the Worker can address this object. It validates signed credentials
    // before forwarding this freshly constructed internal header.
    const credential = JSON.parse(
      request.headers.get('x-credential') ?? 'null',
    ) as Credential | null;
    const path = new URL(request.url).pathname;
    if (path === '/init' && credential && !this.room) {
      this.room = makeRoom(credential.room, credential.seat, credential.created);
      const publicKey = request.headers.get('x-public-key');
      if (publicKey) {
        this.room.publicKey = publicKey;
        this.room.inviteExpires = Math.min(
          this.room.inviteExpires,
          Number(request.headers.get('x-public-expires')),
        );
      }
      await this.save();
      return json({ created: true }, 201);
    }
    const room = this.room;
    if (path === '/public-finalize' && room?.publicKey) {
      if (
        request.headers.get('x-keep') === '1' &&
        !room.connected &&
        !room.revoked &&
        now < roomDeadline(room)
      )
        return failure('pending', 409);
      const kept =
        request.headers.get('x-keep') === '1' &&
        room.connected &&
        !room.revoked &&
        now < room.expires;
      if (!kept) {
        room.revoked = true;
        room.live = {};
        delete room.pair;
        delete room.waitDeadline;
        await this.save();
        this.closeAll(1008, 'ended');
      }
      return json({ kept });
    }
    if (!room || room.revoked || now >= roomDeadline(room)) return failure('expired', 410);
    if (
      !credential ||
      room.id !== credential.room ||
      room.seat !== credential.seat ||
      room.created !== credential.created ||
      room.expires !== credential.expires
    )
      return failure('credential', 401);
    if (path === '/end') {
      if (credential.role !== 'host') return failure('role', 403);
      room.revoked = true;
      room.live = {};
      delete room.pair;
      delete room.waitDeadline;
      this.closeAll(1008, 'ended');
      await this.save();
      return new Response(null, { status: 204 });
    }
    if (path !== '/connect') return failure('route', 404);
    if (
      credential.role === 'guest' &&
      room.publicKey &&
      (credential.v !== 3 || credential.guestKey !== room.publicKey)
    )
      return failure('credential', 401);
    if (room.attempts >= LIMITS.attempts || room.sockets >= LIMITS.sockets)
      return failure('attempts', 429);
    const existing = this.sockets().filter((socket) => {
      const attachment = this.attachment(socket);
      return (
        socket.readyState === WebSocket.OPEN && room.live[attachment.role] === attachment.serial
      );
    });
    if (
      room.pair ||
      existing.some((socket) => this.attachment(socket).role === credential.role) ||
      existing.length >= 2
    )
      return failure('occupied', 409);

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    room.sockets++;
    room.live[credential.role] = room.sockets;
    const challenge =
      credential.role === 'guest' && room.publicKey
        ? { value: randomId(), expires: now + 10_000 }
        : undefined;
    server.serializeAttachment({
      role: credential.role,
      serial: room.sockets,
      ...(challenge ? { challenge } : {}),
    } satisfies Attachment);
    room.waitDeadline ??= Math.min(
      roomDeadline(room),
      room.connected ? now + LIMITS.recoveryWaitMs : room.inviteExpires,
    );
    await this.save();
    if (challenge) server.send(JSON.stringify({ type: 'challenge', challenge: challenge.value }));
    await this.startPair(now);
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': PROTOCOL },
    });
  }
  private async startPair(now: number): Promise<void> {
    const room = this.room;
    if (!room || room.revoked || room.pair || room.attempts >= LIMITS.attempts) return;
    const sockets = this.sockets().filter((socket) => {
      const a = this.attachment(socket);
      return socket.readyState === WebSocket.OPEN && room.live[a.role] === a.serial && !a.challenge;
    });
    if (sockets.length !== 2) return;
    const attempt = randomId();
    room.attempts++;
    room.pair = {
      id: attempt,
      deadline: Math.min(now + LIMITS.attemptMs, roomDeadline(room)),
      sent: { host: false, guest: false },
      done: { host: false, guest: false },
    };
    delete room.waitDeadline;
    for (const socket of sockets)
      socket.serializeAttachment({ ...this.attachment(socket), attempt });
    await this.save();
    for (const socket of sockets)
      socket.send(JSON.stringify({ type: 'ready', attempt, expires: room.pair.deadline }));
  }
  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const now = Date.now();
    await this.expire(now);
    const room = this.room;
    const attachment = this.attachment(socket);
    const pair = room?.pair;
    if (
      !room ||
      room.live[attachment.role] !== attachment.serial ||
      (pair && attachment.attempt !== pair.id)
    ) {
      try {
        socket.close(1008, 'stale');
      } catch {
        /* already closed */
      }
      return;
    }
    if (attachment.challenge) {
      let frame: unknown;
      try {
        frame = typeof data === 'string' && data.length <= 256 ? JSON.parse(data) : null;
      } catch {
        frame = null;
      }
      const accepted =
        object(frame) &&
        exactKeys(frame, ['type', 'proof']) &&
        frame.type === 'auth' &&
        attachment.challenge.expires > now &&
        room.publicKey &&
        (await verifyGuestProof(room.publicKey, room.id, attachment.challenge.value, frame.proof));
      if (this.room !== room || room.revoked || room.live[attachment.role] !== attachment.serial)
        return;
      if (!accepted) {
        delete room.live[attachment.role];
        socket.close(1008, 'authentication');
        await this.save();
        return;
      }
      delete attachment.challenge;
      socket.serializeAttachment(attachment);
      await this.startPair(Date.now());
      await this.save();
      return;
    }
    const frame = parseFrame(data);
    if (
      !room ||
      room.revoked ||
      !pair ||
      pair.id !== attachment.attempt ||
      !frame ||
      !frameAllowed(pair, attachment.role, frame)
    ) {
      const oversized =
        typeof data === 'string'
          ? new TextEncoder().encode(data).byteLength > LIMITS.frameBytes
          : data.byteLength > LIMITS.frameBytes;
      if (room) {
        room.live = {};
        delete room.pair;
        delete room.waitDeadline;
        await this.save();
      }
      this.closeAll(oversized ? 1009 : 1008, oversized ? 'size' : 'protocol');
      return;
    }
    if (frame.type === 'done') {
      pair.done[attachment.role] = true;
      if (pair.done.host && pair.done.guest) {
        room.connected = true;
        room.live = {};
        delete room.pair;
        await this.save();
        this.closeAll(1000, 'connected');
      } else await this.save();
      return;
    }
    const target = this.sockets().find((other) => {
      const a = this.attachment(other);
      return (
        other.readyState === WebSocket.OPEN && a.role !== attachment.role && a.attempt === pair.id
      );
    });
    if (!target) {
      room.live = {};
      this.closeAll(1011, 'peer');
      delete room.pair;
      await this.save();
      return;
    }
    pair.sent[attachment.role] = true;
    await this.save();
    // No durable payload, no queue, no echo; one bundle in each direction.
    target.send(JSON.stringify({ type: 'signal', from: attachment.role, payload: frame.payload }));
  }
  private async disconnected(socket: WebSocket): Promise<void> {
    const room = this.room;
    if (!room) return;
    const attachment = this.attachment(socket);
    if (room.live[attachment.role] !== attachment.serial) return;
    delete room.live[attachment.role];
    if (room.pair && room.pair.id === attachment.attempt) {
      if (room.pair.done[attachment.role]) {
        await this.save();
        return;
      }
      room.live = {};
      delete room.pair;
      delete room.waitDeadline;
      this.closeAll(1011, 'peer');
      await this.save();
    } else if (
      !room.pair &&
      !this.sockets().some((other) => other !== socket && other.readyState === WebSocket.OPEN)
    ) {
      delete room.waitDeadline;
      await this.save();
    }
  }
  async webSocketClose(
    socket: WebSocket,
    code: number,
    reason: string,
    wasClean: boolean,
  ): Promise<void> {
    void wasClean;
    // Complete the peer's close handshake, including non-1000 policy closures.
    // The reason returns only to that same connection; it is never logged/stored.
    try {
      socket.close(code === 1005 ? 1000 : code, reason);
    } catch {
      /* already closed */
    }
    await this.disconnected(socket);
  }
  async webSocketError(socket: WebSocket): Promise<void> {
    await this.disconnected(socket);
  }
  async alarm(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(() => this.expire(Date.now()));
  }
}
