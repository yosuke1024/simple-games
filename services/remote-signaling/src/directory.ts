import { DurableObject } from 'cloudflare:workers';
import { randomId, signCredential, signValue } from './auth';
import { failure, json, type Env } from './env';
import { exactKeys, LIMITS, object, type Credential } from './policy';
import {
  GAME_CAPACITY,
  LEGACY_SEARCH_GAMES,
  PUBLIC,
  PUBLIC_GAME_PROTOCOL,
  seatsValid,
  type Ticket,
} from './publicPolicy';
import { actorValid, type OnlineActor } from './onlineIdentity';
import { onlineLedger } from './onlineLedger';
import { pushDeviceAvailable, pushRegistry } from './pushRegistry';

interface Lobby {
  id: string;
  game: string;
  protocol: typeof PUBLIC_GAME_PROTOCOL;
  capacity: number;
  seats: number[];
  humans: number;
  chat: boolean;
  hostKey: string;
  created: number;
  expires: number;
  presence: number;
  open: boolean;
  closed: boolean;
  serial?: string;
  controlVersion?: 2;
  reservations: number;
  confirmed: string[];
  kept?: string[];
  closing?: string[];
  messages: number;
  window: number;
  burst: number;
  online?: OnlineActor;
  notificationDeviceId?: string;
  parkedUntil?: number;
  hostReturnWaitMs?: number;
}
interface Reservation {
  id: string;
  lobby: string;
  seat: number;
  guestKey: string;
  exchangeKey: string;
  created: number;
  expires: number;
  confirmed: boolean;
  claimed?: boolean;
  room?: { id: string; created: number; expires: number; inviteExpires: number };
  envelope?: string;
  hostExchangeKey?: string;
  online?: OnlineActor;
  delivery?: { attempts: number; sentAt: number; acknowledged: boolean };
  hostReturnWaitMs?: number;
}
interface Control {
  lobby: string;
  serial: string;
  version?: 2;
}
interface Presence {
  seats: number[];
  humans: number;
  keepRooms: string[];
}
export class PublicDirectory extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS lobbies (id TEXT PRIMARY KEY, body TEXT NOT NULL, expires INTEGER NOT NULL, presence INTEGER NOT NULL, available INTEGER NOT NULL, occupied INTEGER NOT NULL, open INTEGER NOT NULL, protocol INTEGER NOT NULL, chat INTEGER NOT NULL, cleanup INTEGER NOT NULL)',
    );
    ctx.storage.sql.exec(
      'CREATE INDEX IF NOT EXISTS public_candidates ON lobbies(protocol,open,occupied DESC,presence,expires,available,chat)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY,lobby TEXT NOT NULL,seat INTEGER NOT NULL,expires INTEGER NOT NULL,confirmed INTEGER NOT NULL,body TEXT NOT NULL,UNIQUE(lobby,seat))',
    );
    ctx.storage.sql.exec(
      'CREATE INDEX IF NOT EXISTS reservation_expiry ON reservations(confirmed,expires)',
    );
  }
  private lobby(id: string): Lobby | undefined {
    const row = this.ctx.storage.sql
      .exec<{ body: string }>('SELECT body FROM lobbies WHERE id=?', id)
      .toArray()[0];
    return row ? JSON.parse(row.body) : undefined;
  }
  private reservation(id: string): Reservation | undefined {
    const row = this.ctx.storage.sql
      .exec<{ body: string }>('SELECT body FROM reservations WHERE id=?', id)
      .toArray()[0];
    return row ? JSON.parse(row.body) : undefined;
  }
  private reservations(id: string): Reservation[] {
    return this.ctx.storage.sql
      .exec<{ body: string }>('SELECT body FROM reservations WHERE lobby=?', id)
      .toArray()
      .map((row) => JSON.parse(row.body));
  }
  private claimedRooms(lobby: Lobby): string[] {
    return this.reservations(lobby.id)
      .filter((r) => (r.claimed || r.confirmed) && r.room)
      .map((r) => r.room!.id);
  }
  private save(lobby: Lobby): void {
    const reserved = new Set(this.reservations(lobby.id).map((r) => r.seat));
    const available = lobby.seats.filter((seat) => !reserved.has(seat)).length;
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO lobbies VALUES (?,?,?,?,?,?,?,?,?,?)',
      lobby.id,
      JSON.stringify(lobby),
      lobby.closed ? lobby.created + LIMITS.roomMs : lobby.expires,
      lobby.presence,
      available,
      lobby.humans,
      lobby.open && !lobby.closed ? 1 : 0,
      lobby.protocol,
      lobby.chat ? 1 : 0,
      lobby.closing ? 1 : 0,
    );
  }
  private saveReservation(r: Reservation): void {
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO reservations VALUES (?,?,?,?,?,?)',
      r.id,
      r.lobby,
      r.seat,
      r.expires,
      r.confirmed ? 1 : 0,
      JSON.stringify(r),
    );
  }
  private control(lobby: Lobby): WebSocket | undefined {
    return this.ctx
      .getWebSockets(lobby.id)
      .find(
        (ws) =>
          ws.readyState === WebSocket.OPEN &&
          (ws.deserializeAttachment() as Control).serial === lobby.serial,
      );
  }
  // Notification state is additive JSON metadata; existing v1 lobbies remain readable.
  protected sendControl(ws: WebSocket, value: unknown): void {
    ws.send(JSON.stringify(value));
  }
  private notifyReservation(lobby: Lobby, r: Reservation, initial = false): void {
    const ws = this.control(lobby);
    if (
      !ws ||
      r.confirmed ||
      r.envelope ||
      r.expires <= Date.now() ||
      !lobby.seats.includes(r.seat)
    )
      return;
    const version = (ws.deserializeAttachment() as Control).version;
    if (!initial && version !== 2) return;
    const delivery = r.delivery ?? { attempts: 0, sentAt: 0, acknowledged: false };
    if (
      delivery.acknowledged ||
      delivery.attempts >= PUBLIC.notificationAttempts ||
      (delivery.attempts > 0 && Date.now() - delivery.sentAt < PUBLIC.notificationInterval)
    )
      return;
    r.delivery = { ...delivery, attempts: delivery.attempts + 1, sentAt: Date.now() };
    this.saveReservation(r);
    try {
      this.sendControl(ws, {
        type: 'reserved',
        reservation: {
          id: r.id,
          seat: r.seat,
          guestKey: r.guestKey,
          exchangeKey: r.exchangeKey,
          expires: r.expires,
        },
      });
    } catch {
      // The reservation response must still reach the guest. Its bound key can retry,
      // while the close callback/expiry remains responsible for removing dead lobbies.
    }
  }
  private syncReservations(lobby: Lobby): void {
    for (const r of this.reservations(lobby.id)) this.notifyReservation(lobby, r);
  }
  private acknowledgePresence(ws: WebSocket, lobby: Lobby, type: 'ready' | 'presence'): void {
    if ((ws.deserializeAttachment() as Control).version === 2)
      this.sendControl(ws, { type, expires: lobby.expires, presenceExpires: lobby.presence });
  }
  private async reservedResponse(lobby: Lobby, r: Reservation): Promise<Response> {
    const reservationToken = await signValue(
      {
        v: 1,
        kind: 'reservation',
        game: lobby.game,
        id: r.id,
        lobby: lobby.id,
        created: r.created,
        expires: r.expires,
        ...(r.online ? { online: r.online } : {}),
      } satisfies Ticket,
      this.env.SIGNING_SECRET,
    );
    return json({ id: r.id, reservationToken, seat: r.seat, expires: r.expires }, 201);
  }
  private notifyParked(lobby: Lobby, r: Reservation): void {
    if (
      !lobby.online ||
      !lobby.notificationDeviceId ||
      !lobby.parkedUntil ||
      lobby.parkedUntil <= Date.now() ||
      r.confirmed
    )
      return;
    const wait =
      lobby.hostReturnWaitMs === PUBLIC.hostReturnWait &&
      r.hostReturnWaitMs === PUBLIC.hostReturnWait
        ? PUBLIC.hostReturnWait
        : 60000;
    const expires = Math.min(lobby.parkedUntil, r.expires, r.created + wait);
    if (expires <= Date.now()) return;
    this.ctx.waitUntil(
      pushRegistry(this.env, lobby.online.accountId, 'notify', {
        deviceId: lobby.notificationDeviceId,
        lobbyId: lobby.id,
        game: lobby.game,
        reservationId: r.id,
        expires,
      })
        .then(() => undefined)
        .catch(() => undefined),
    );
  }
  private async park(lobby: Lobby, since = Date.now()): Promise<boolean> {
    if (!lobby.open || lobby.closed || !lobby.online || lobby.expires <= Date.now()) return false;
    // Keeping an authenticated recruitment alive does not require notification permission.
    // Delivery still requires an opted-in, currently registered device in PushRegistry.
    lobby.parkedUntil ??= Math.min(lobby.expires, since + PUBLIC.parkMs);
    if (lobby.parkedUntil <= Date.now()) return false;
    lobby.presence = lobby.parkedUntil;
    this.save(lobby);
    await this.schedule();
    this.control(lobby)?.close(1000, 'parked');
    for (const r of this.reservations(lobby.id)) this.notifyParked(lobby, r);
    return true;
  }
  private validPresence(
    value: Record<string, unknown>,
    lobby: Lobby,
  ): value is Record<string, unknown> & Presence {
    return (
      seatsValid(value.seats, lobby.capacity) &&
      Number.isInteger(value.humans) &&
      Number(value.humans) >= 1 &&
      Number(value.humans) <= lobby.capacity - value.seats.length &&
      this.keepValid(value.keepRooms)
    );
  }
  private async applyPresence(lobby: Lobby, value: Presence): Promise<void> {
    for (const r of this.reservations(lobby.id)) {
      if (!value.seats.includes(r.seat)) {
        const keep = !!r.room && value.keepRooms.includes(r.room.id);
        r.claimed = keep;
        const result = await this.finalize(r, keep);
        if (result === null) {
          this.saveReservation(r);
          continue;
        }
        if (result) {
          r.confirmed = true;
          delete r.envelope;
          delete r.hostExchangeKey;
          this.saveReservation(r);
        } else this.ctx.storage.sql.exec('DELETE FROM reservations WHERE id=?', r.id);
      }
    }
    lobby.seats = value.seats;
    lobby.humans = value.humans;
    lobby.confirmed = this.reservations(lobby.id)
      .filter((r) => r.confirmed && r.room)
      .map((r) => r.room!.id);
  }
  private async schedule(): Promise<void> {
    const rows = this.ctx.storage.sql
      .exec<{ deadline: number | null }>(
        'SELECT min(deadline) AS deadline FROM (SELECT min(expires,presence) AS deadline FROM lobbies WHERE open=1 UNION ALL SELECT CASE WHEN cleanup=1 THEN 0 ELSE expires END AS deadline FROM lobbies WHERE open=0 UNION ALL SELECT expires AS deadline FROM reservations WHERE confirmed=0)',
      )
      .toArray();
    const retryAt = await this.ctx.storage.get<number>('retryAt');
    const deadline = rows[0]?.deadline === 0 ? Date.now() + 10_000 : rows[0]?.deadline;
    if (deadline !== null && deadline !== undefined)
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 100, retryAt ?? 0, deadline));
    else await this.ctx.storage.deleteAlarm();
  }
  private async finalize(r: Reservation, keep: boolean): Promise<boolean | null> {
    if (!r.room) return false;
    const response = await this.env.ROOMS.get(this.env.ROOMS.idFromName(r.room.id)).fetch(
      new Request('https://internal/public-finalize', { headers: { 'x-keep': keep ? '1' : '0' } }),
    );
    if (response.status === 409) return null;
    if (response.status === 410) return false;
    if (!response.ok) throw new Error('cleanup');
    return ((await response.json()) as { kept: boolean }).kept;
  }
  private async remove(r: Reservation): Promise<void> {
    await this.finalize(r, false);
    this.ctx.storage.sql.exec('DELETE FROM reservations WHERE id=?', r.id);
    const lobby = this.lobby(r.lobby);
    if (lobby) this.save(lobby);
  }
  private async close(lobby: Lobby, keep: string[]): Promise<string[]> {
    if (lobby.closed && !lobby.closing) return lobby.kept ?? [];
    lobby.open = false;
    lobby.closed = true;
    lobby.closing = keep;
    this.save(lobby);
    this.control(lobby)?.close(1000, 'closed');
    const kept: string[] = [];
    try {
      for (const r of this.reservations(lobby.id)) {
        const result = await this.finalize(r, !!r.room && keep.includes(r.room.id));
        if (result === null) throw new Error('pending');
        if (result) kept.push(r.room!.id);
      }
      this.ctx.storage.sql.exec('DELETE FROM reservations WHERE lobby=?', lobby.id);
      lobby.kept = kept;
      delete lobby.closing;
      this.save(lobby);
      await this.schedule();
      return kept;
    } catch {
      await this.ctx.storage.put('retryAt', Date.now() + 10_000);
      await this.ctx.storage.setAlarm(Date.now() + 10_000);
      throw new Error('cleanup');
    }
  }
  private async expire(): Promise<void> {
    const now = Date.now();
    const retryAt = await this.ctx.storage.get<number>('retryAt');
    if (retryAt && retryAt > now) {
      await this.schedule();
      return;
    }
    await this.ctx.storage.delete('retryAt');
    for (const row of this.ctx.storage.sql
      .exec<{ body: string }>(
        'SELECT body FROM lobbies WHERE (open=1 AND (expires<=? OR presence<=?)) OR (open=0 AND expires<=?) OR cleanup=1 LIMIT 8',
        now,
        now,
        now,
      )
      .toArray()) {
      const lobby = JSON.parse(row.body) as Lobby;
      try {
        // OS suspension may deliver neither the background request nor socket close.
        // A silent online v2 control gets the same finite hold, measured from the
        // last observed presence rather than extending it each time cleanup runs.
        if (
          !lobby.closed &&
          lobby.parkedUntil === undefined &&
          lobby.presence <= now &&
          lobby.expires > now &&
          (lobby.controlVersion === 2 ||
            (this.control(lobby)?.deserializeAttachment() as Control | undefined)?.version === 2) &&
          (await this.park(lobby, lobby.presence - PUBLIC.ttl))
        )
          continue;
        if (!lobby.closed || lobby.closing)
          await this.close(lobby, lobby.closing ?? this.claimedRooms(lobby));
      } catch {
        // A pending close must not block unrelated discovery or reservations.
        if (now < lobby.created + LIMITS.roomMs) {
          await this.ctx.storage.put('retryAt', now + 10_000);
          continue;
        }
        this.ctx.storage.sql.exec('DELETE FROM reservations WHERE lobby=?', lobby.id);
      }
      if (now >= lobby.created + LIMITS.roomMs)
        this.ctx.storage.sql.exec('DELETE FROM lobbies WHERE id=?', lobby.id);
    }
    for (const row of this.ctx.storage.sql
      .exec<{ body: string }>(
        'SELECT body FROM reservations WHERE confirmed=0 AND expires<=? LIMIT 24',
        now,
      )
      .toArray()) {
      const r = JSON.parse(row.body) as Reservation;
      try {
        if (r.claimed && (await this.finalize(r, true))) {
          r.confirmed = true;
          delete r.envelope;
          delete r.hostExchangeKey;
          this.saveReservation(r);
        } else await this.remove(r);
      } catch {
        delete r.envelope;
        delete r.hostExchangeKey;
        if (now >= r.created + LIMITS.roomMs)
          this.ctx.storage.sql.exec('DELETE FROM reservations WHERE id=?', r.id);
        else {
          this.saveReservation(r);
          await this.ctx.storage.put('retryAt', now + 10_000);
        }
      }
    }
    await this.schedule();
  }
  private async admit(ip: string): Promise<boolean> {
    return (
      await this.env.ADMISSION.get(this.env.ADMISSION.idFromName('remote-beta-budget-v1')).fetch(
        new Request('https://internal/admit', { headers: { 'x-admission-key': ip } }),
      )
    ).ok;
  }
  private keepValid(value: unknown): value is string[] {
    return (
      Array.isArray(value) &&
      value.length <= 3 &&
      new Set(value).size === value.length &&
      value.every((id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id))
    );
  }
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      await this.expire();
      const now = Date.now(),
        action = new URL(request.url).pathname.slice(1),
        game = request.headers.get('x-game')!,
        id = request.headers.get('x-lobby')!,
        rid = request.headers.get('x-reservation')!,
        ticket = JSON.parse(request.headers.get('x-ticket') ?? 'null') as Ticket | null,
        body = request.method === 'GET' ? {} : ((await request.json()) as Record<string, unknown>);
      const actorValue = JSON.parse(request.headers.get('x-online') ?? 'null');
      const online = actorValid(actorValue) ? actorValue : null;
      const allowedGames = JSON.parse(request.headers.get('x-allowed-games') ?? 'null') as
        string[] | null;
      if (action === 'create') {
        if (
          !exactKeys(body, [
            'v',
            'game',
            'protocol',
            'capacity',
            'seats',
            'humans',
            'chat',
            'hostKey',
            ...('notificationDeviceId' in body ? ['notificationDeviceId'] : []),
            ...('hostReturnWaitMs' in body ? ['hostReturnWaitMs'] : []),
          ]) ||
          body.v !== 1 ||
          body.game !== game ||
          body.protocol !== PUBLIC_GAME_PROTOCOL ||
          body.capacity !== GAME_CAPACITY[game] ||
          !seatsValid(body.seats, Number(body.capacity)) ||
          !body.seats.length ||
          !Number.isInteger(body.humans) ||
          Number(body.humans) < 1 ||
          Number(body.humans) > Number(body.capacity) - body.seats.length ||
          typeof body.chat !== 'boolean' ||
          ('hostReturnWaitMs' in body &&
            (!online || body.hostReturnWaitMs !== PUBLIC.hostReturnWait))
        )
          return failure('body', 400);
        if (
          'notificationDeviceId' in body &&
          (!online ||
            typeof body.notificationDeviceId !== 'string' ||
            !/^[a-f0-9]{32}$/.test(body.notificationDeviceId) ||
            !(await pushDeviceAvailable(this.env, online.accountId, body.notificationDeviceId)))
        )
          return failure('notification', 403);
        if (
          this.ctx.storage.sql
            .exec<{ count: number }>(
              'SELECT count(*) AS count FROM lobbies WHERE expires>? AND presence>?',
              now,
              now,
            )
            .toArray()[0]!.count >= PUBLIC.maxLobbies
        )
          return failure('capacity', 429);
        if (!(await this.admit(request.headers.get('x-ip')!))) return failure('capacity', 429);
        const lobby: Lobby = {
          id: randomId(),
          game,
          protocol: PUBLIC_GAME_PROTOCOL,
          capacity: Number(body.capacity),
          seats: body.seats,
          humans: Number(body.humans),
          chat: body.chat,
          hostKey: String(body.hostKey),
          created: now,
          expires: now + PUBLIC.lifetime,
          presence: now + PUBLIC.ttl,
          open: false,
          closed: false,
          reservations: 0,
          confirmed: [],
          messages: 0,
          window: now,
          burst: 0,
          ...(online ? { online } : {}),
          ...(body.hostReturnWaitMs === PUBLIC.hostReturnWait
            ? { hostReturnWaitMs: PUBLIC.hostReturnWait }
            : {}),
          ...(typeof body.notificationDeviceId === 'string'
            ? { notificationDeviceId: body.notificationDeviceId }
            : {}),
        };
        this.save(lobby);
        await this.schedule();
        const hostToken = await signValue(
          {
            v: 1,
            kind: 'lobby',
            game,
            id: lobby.id,
            lobby: lobby.id,
            created: now,
            expires: lobby.expires,
            ...(online ? { online } : {}),
          } satisfies Ticket,
          this.env.SIGNING_SECRET,
        );
        return json({ id: lobby.id, hostToken, expires: lobby.expires }, 201);
      }
      if (action === 'search') {
        const retainIds = 'retainIds' in body ? body.retainIds : [];
        // Only a scoped, all-game search can declare support. Keep clients that
        // predate the field on the old catalog, even when they retain a lobby ID.
        const allGames = online && body.game === null && game === '';
        const supportedGames = 'supportedGames' in body ? body.supportedGames : LEGACY_SEARCH_GAMES;
        if (
          !exactKeys(body, [
            'v',
            'game',
            'protocol',
            'chat',
            ...('retainIds' in body ? ['retainIds'] : []),
            ...(allGames && 'supportedGames' in body ? ['supportedGames'] : []),
          ]) ||
          body.v !== 1 ||
          (body.game !== game && !allGames) ||
          !Array.isArray(supportedGames) ||
          supportedGames.length > 96 ||
          new Set(supportedGames).size !== supportedGames.length ||
          supportedGames.some(
            (id) => typeof id !== 'string' || !/^[a-z][a-z0-9-]{1,40}$/.test(id),
          ) ||
          body.protocol !== PUBLIC_GAME_PROTOCOL ||
          (body.chat !== null && typeof body.chat !== 'boolean') ||
          !Array.isArray(retainIds) ||
          retainIds.length > 3 ||
          new Set(retainIds).size !== retainIds.length ||
          retainIds.some((id) => typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id))
        )
          return failure('body', 400);
        const visibleGames = allGames
          ? supportedGames.filter(
              (id: string) =>
                Object.hasOwn(GAME_CAPACITY, id) &&
                (allowedGames === null || allowedGames.includes(id)),
            )
          : allowedGames;
        const filter = visibleGames === null ? null : JSON.stringify(visibleGames);
        const rows = this.ctx.storage.sql
          .exec<{ body: string; available: number }>(
            "SELECT l.body,l.available FROM lobbies l LEFT JOIN json_each(?) retained ON retained.value=l.id WHERE l.protocol=? AND l.open=1 AND l.presence>? AND l.expires>? AND l.available>0 AND (? IS NULL OR l.chat=?) AND (? = '' OR json_extract(l.body,'$.game')=?) AND (? IS NULL OR json_extract(l.body,'$.game') IN (SELECT value FROM json_each(?))) AND (? IS NULL OR json_extract(l.body,'$.online.accountId') != ?) ORDER BY CASE WHEN retained.key IS NULL THEN 1 ELSE 0 END,retained.key,l.occupied DESC,random() LIMIT 3",
            JSON.stringify(retainIds),
            PUBLIC_GAME_PROTOCOL,
            now,
            now,
            body.chat === null ? null : body.chat ? 1 : 0,
            body.chat === null ? null : body.chat ? 1 : 0,
            game,
            game,
            filter,
            filter,
            online?.accountId ?? null,
            online?.accountId ?? null,
          )
          .toArray();
        return json({
          candidates: rows.map((row) => {
            const l = JSON.parse(row.body) as Lobby;
            return {
              id: l.id,
              game: l.game,
              protocol: PUBLIC_GAME_PROTOCOL,
              capacity: l.capacity,
              occupied: l.humans,
              available: row.available,
              chat: l.chat,
              hostKey: l.hostKey,
              expires: Math.min(l.expires, l.presence),
            };
          }),
        });
      }
      const lobby = this.lobby(id);
      if (!lobby) return failure('expired', 410);
      if (
        lobby.game !== game ||
        (online && lobby.online?.clubId !== online.clubId) ||
        (!online && lobby.online)
      )
        return failure('credential', 401);
      if (action === 'close') {
        if (!exactKeys(body, ['keepRooms']) || !this.keepValid(body.keepRooms))
          return failure('body', 400);
        return json({ closed: true, kept: await this.close(lobby, body.keepRooms) });
      }
      if (lobby.closed || now >= lobby.expires || now >= lobby.presence)
        return failure('expired', 410);
      if (action === 'park') {
        const snapshot = exactKeys(body, ['seats', 'humans', 'keepRooms']);
        if ((!snapshot && !exactKeys(body, [])) || (snapshot && !this.validPresence(body, lobby)))
          return failure('body', 400);
        if (!lobby.online) return failure('credential', 403);
        if (snapshot) await this.applyPresence(lobby, body as unknown as Presence);
        if (!(await this.park(lobby))) return failure('closed', 410);
        return json({ parked: true, expires: lobby.parkedUntil });
      }
      if (action === 'connect') {
        if (this.control(lobby)) return failure('occupied', 409);
        const pair = new WebSocketPair();
        const serial = randomId();
        lobby.serial = serial;
        lobby.open = true;
        delete lobby.parkedUntil;
        lobby.presence = Math.min(lobby.expires, now + PUBLIC.ttl);
        const version = request.headers.get('x-control-protocol') === PUBLIC.controlProtocolV2;
        // The OS can remove the socket before its close callback reaches the object.
        // Keep the latest control capability for the same finite presence fallback.
        if (version && lobby.online) lobby.controlVersion = 2;
        else delete lobby.controlVersion;
        this.ctx.acceptWebSocket(pair[1], [id]);
        pair[1].serializeAttachment({
          lobby: id,
          serial,
          ...(version ? { version: 2 as const } : {}),
        } satisfies Control);
        this.save(lobby);
        await this.schedule();
        this.acknowledgePresence(pair[1], lobby, 'ready');
        this.syncReservations(lobby);
        return new Response(null, {
          status: 101,
          webSocket: pair[0],
          headers: {
            'Sec-WebSocket-Protocol': version ? PUBLIC.controlProtocolV2 : PUBLIC.controlProtocol,
          },
        });
      }
      if (action === 'reserve') {
        if (
          !exactKeys(body, [
            'guestKey',
            'exchangeKey',
            ...('hostReturnWaitMs' in body ? ['hostReturnWaitMs'] : []),
          ]) ||
          ('hostReturnWaitMs' in body &&
            (!online || body.hostReturnWaitMs !== PUBLIC.hostReturnWait))
        )
          return failure('body', 400);
        if (
          !lobby.open ||
          (!this.control(lobby) && !(lobby.parkedUntil && lobby.parkedUntil > now))
        )
          return failure('closed', 410);
        const active = this.reservations(id);
        const repeated = active.find((r) => r.guestKey === body.guestKey);
        if (
          repeated &&
          !repeated.confirmed &&
          repeated.expires > now &&
          repeated.exchangeKey === body.exchangeKey &&
          repeated.hostReturnWaitMs === body.hostReturnWaitMs &&
          ((!online && !repeated.online) ||
            (online &&
              repeated.online &&
              online.accountId === repeated.online.accountId &&
              online.clubId === repeated.online.clubId &&
              online.memberId === repeated.online.memberId &&
              online.epoch === repeated.online.epoch))
        ) {
          this.notifyReservation(lobby, repeated);
          this.notifyParked(lobby, repeated);
          return this.reservedResponse(lobby, repeated);
        }
        if (
          online &&
          (lobby.online?.accountId === online.accountId ||
            active.some((r) => r.online?.accountId === online.accountId))
        )
          return failure('occupied', 409);
        if (active.some((r) => r.guestKey === body.guestKey)) return failure('occupied', 409);
        const seat = lobby.seats.find((s) => !active.some((r) => r.seat === s));
        if (seat === undefined) return failure('full', 409);
        if (lobby.reservations >= PUBLIC.maxReservations) return failure('attempts', 429);
        const r: Reservation = {
          id: randomId(),
          lobby: id,
          seat,
          guestKey: String(body.guestKey),
          exchangeKey: String(body.exchangeKey),
          created: now,
          expires: Math.min(
            lobby.expires,
            lobby.parkedUntil ?? lobby.expires,
            now +
              (online &&
              lobby.hostReturnWaitMs === PUBLIC.hostReturnWait &&
              body.hostReturnWaitMs === PUBLIC.hostReturnWait
                ? PUBLIC.onlineReservation
                : PUBLIC.reservation),
          ),
          confirmed: false,
          ...(online ? { online } : {}),
          ...(body.hostReturnWaitMs === PUBLIC.hostReturnWait
            ? { hostReturnWaitMs: PUBLIC.hostReturnWait }
            : {}),
        };
        this.saveReservation(r);
        lobby.reservations++;
        this.save(lobby);
        await this.schedule();
        this.notifyReservation(lobby, r, true);
        this.notifyParked(lobby, r);
        return this.reservedResponse(lobby, r);
      }
      const r = this.reservation(rid);
      if (!r || r.lobby !== id) return failure('reservation', 410);
      if (!r.confirmed && now >= r.expires) return failure('expired', 410);
      if (action === 'release') {
        await this.remove(r);
        await this.schedule();
        return new Response(null, { status: 204 });
      }
      if (r.confirmed) return failure('used', 410);
      if (action === 'poll') {
        this.notifyReservation(lobby, r);
        this.notifyParked(lobby, r);
        return json(
          r.envelope
            ? {
                state: 'ready',
                envelope: r.envelope,
                exchangeKey: r.hostExchangeKey,
                hostKey: lobby.hostKey,
                seat: r.seat,
                expires: r.expires,
              }
            : { state: 'pending', seat: r.seat, expires: r.expires },
        );
      }
      if (action === 'room') {
        if (!exactKeys(body, [])) return failure('body', 400);
        if (!r.room) {
          if (!(await this.admit(request.headers.get('x-ip')!))) return failure('capacity', 429);
          r.room = {
            id: randomId(),
            // All public seats share the lobby's absolute recovery horizon.
            created: lobby.created,
            expires: lobby.created + LIMITS.roomMs,
            inviteExpires: r.expires,
          };
          this.saveReservation(r);
        }
        const base = {
          room: r.room.id,
          seat: r.seat,
          created: r.room.created,
          expires: r.room.expires,
        };
        const host: Credential = {
            ...base,
            v: 2,
            role: 'host',
            ...(lobby.online ? { online: lobby.online } : {}),
          },
          guest: Credential = {
            ...base,
            v: 3,
            role: 'guest',
            guestKey: r.guestKey,
            ...(r.online ? { online: r.online } : {}),
          };
        const response = await this.env.ROOMS.get(this.env.ROOMS.idFromName(r.room.id)).fetch(
          new Request('https://internal/init', {
            headers: {
              'x-credential': JSON.stringify(host),
              'x-public-key': r.guestKey,
              'x-public-expires': String(r.expires),
            },
          }),
        );
        if (!response.ok && response.status !== 404) return failure('room', 503);
        if (lobby.online && r.online) {
          const registered = await onlineLedger(this.env, 'connection', {
            connection: {
              roomId: r.room.id,
              game,
              clubId: lobby.online.clubId,
              host: lobby.online,
              guest: r.online,
              seat: r.seat,
              expires: r.room.expires,
            },
          });
          if (!registered.ok) return failure('membership', 403);
        }
        return json(
          {
            v: 2,
            id: r.room.id,
            hostToken: await signCredential(host, this.env.SIGNING_SECRET),
            guestToken: await signCredential(guest, this.env.SIGNING_SECRET),
            expires: r.room.expires,
            inviteExpires: r.expires,
          },
          201,
        );
      }
      if (action === 'fulfill') {
        if (
          !exactKeys(body, ['envelope', 'exchangeKey']) ||
          !r.room ||
          typeof body.envelope !== 'string' ||
          body.envelope.length < 38 ||
          body.envelope.length > PUBLIC.envelope ||
          !/^[A-Za-z0-9_-]+$/.test(body.envelope)
        )
          return failure('body', 400);
        if (r.envelope)
          return r.envelope === body.envelope && r.hostExchangeKey === body.exchangeKey
            ? json({ ready: true })
            : failure('body', 400);
        r.envelope = body.envelope;
        r.hostExchangeKey = String(body.exchangeKey);
        this.saveReservation(r);
        return json({ ready: true });
      }
      void ticket;
      return failure('route', 404);
    });
  }
  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      await this.expire();
      const a = ws.deserializeAttachment() as Control,
        lobby = this.lobby(a.lobby);
      if (!lobby || lobby.closed || lobby.parkedUntil || lobby.serial !== a.serial) {
        ws.close(1008, 'closed');
        return;
      }
      let value: unknown;
      try {
        value = typeof data === 'string' && data.length <= 512 ? JSON.parse(data) : null;
      } catch {
        value = null;
      }
      const now = Date.now();
      if (now - lobby.window >= 10_000) {
        lobby.window = now;
        lobby.burst = 0;
      }
      lobby.burst++;
      lobby.messages++;
      if (
        !object(value) ||
        lobby.burst > (a.version === 2 ? PUBLIC.controlBurstV2 : 8) ||
        lobby.messages > 120
      ) {
        await this.close(lobby, this.claimedRooms(lobby));
        return;
      }
      if (
        a.version === 2 &&
        value.type === 'ack' &&
        exactKeys(value, ['type', 'reservationId']) &&
        typeof value.reservationId === 'string' &&
        /^[a-f0-9]{32}$/.test(value.reservationId)
      ) {
        const r = this.reservation(value.reservationId);
        if (r && r.lobby === lobby.id && r.delivery) {
          r.delivery.acknowledged = true;
          this.saveReservation(r);
        }
        this.save(lobby);
        return;
      }
      if (a.version === 2 && value.type === 'sync' && exactKeys(value, ['type'])) {
        this.syncReservations(lobby);
        this.save(lobby);
        return;
      }
      if (
        !exactKeys(value, ['type', 'seats', 'humans', 'keepRooms']) ||
        value.type !== 'presence' ||
        !this.validPresence(value, lobby)
      ) {
        await this.close(lobby, this.claimedRooms(lobby));
        return;
      }
      await this.applyPresence(lobby, value);
      lobby.presence = Math.min(lobby.expires, now + PUBLIC.ttl);
      this.save(lobby);
      await this.schedule();
      this.acknowledgePresence(ws, lobby, 'presence');
      this.syncReservations(lobby);
    });
  }
  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, reason);
    } catch {}
    await this.ctx.blockConcurrencyWhile(async () => {
      const a = ws.deserializeAttachment() as Control,
        lobby = this.lobby(a.lobby);
      if (lobby && !lobby.closed && lobby.serial === a.serial) {
        if (a.version === 2 && (await this.park(lobby))) return;
        await this.close(lobby, this.claimedRooms(lobby));
      }
    });
  }
  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, 'connection');
  }
  async alarm(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(() => this.expire());
  }
}
