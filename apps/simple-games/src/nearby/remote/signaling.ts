import { REMOTE_SIGNAL_ORIGIN } from '../../app/remoteLinkFormat';
import { hex, INVITATION_MS, RESUME_MS, validToken } from './invitation';
import type { SignalRole } from './signalCrypto';

// Fixed service origin, never supplied by a link. No game/chat data enters this API.
export const SIGNAL_ORIGIN = REMOTE_SIGNAL_ORIGIN;
export interface SignalRoom {
  v: 2;
  id: string;
  hostToken: string;
  guestToken: string;
  expires: number;
  inviteExpires: number;
}
export interface SignalExchange {
  send(payload: string): void;
  done(): void;
  close(): void;
}
export interface SignalCallbacks {
  ready(attempt: string): void;
  signal(payload: string): void;
  failed(): void;
}
export interface Signaling {
  createRoom(seat: number, signal: AbortSignal): Promise<SignalRoom>;
  open(
    id: string,
    token: string,
    role: SignalRole,
    waitMs: number,
    callbacks: SignalCallbacks,
  ): SignalExchange;
  revoke(id: string, token: string): Promise<void>;
}
const roomPath = (id: string) => {
  if (!hex(id, 32)) throw new Error('invalid-room');
  return `/v1/rooms/${id}`;
};
export const signaling: Signaling = {
  async createRoom(seat, signal) {
    const response = await fetch(`${SIGNAL_ORIGIN}/v1/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ v: 2, seat }),
      signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('signal-unavailable');
    const raw = await response.text();
    if (raw.length > 6000) throw new Error('invalid-room');
    const room = JSON.parse(raw) as SignalRoom;
    const now = Date.now();
    if (
      room.v !== 2 ||
      !hex(room.id, 32) ||
      !validToken(room.hostToken) ||
      !validToken(room.guestToken) ||
      room.hostToken === room.guestToken ||
      !Number.isSafeInteger(room.expires) ||
      !Number.isSafeInteger(room.inviteExpires) ||
      room.inviteExpires <= now ||
      room.inviteExpires > now + INVITATION_MS + 10000 ||
      room.expires < room.inviteExpires ||
      room.expires > now + RESUME_MS + 10000
    )
      throw new Error('invalid-room');
    return room;
  },
  open(id, token, role, waitMs, callbacks) {
    if (!validToken(token)) throw new Error('invalid-token');
    const socket = new WebSocket(SIGNAL_ORIGIN.replace('https:', 'wss:') + roomPath(id), [
      'sg-signal.v2',
      `sg-token.${token}`,
    ]);
    let ended = false;
    let ready = false;
    let sent = false;
    let received = false;
    const deadline = Date.now() + Math.min(Math.max(waitMs, 1), INVITATION_MS);
    const close = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close(1000);
    };
    const fail = () => {
      if (!ended) {
        close();
        callbacks.failed();
      }
    };
    let timer = setTimeout(fail, deadline - Date.now());
    socket.onmessage = (event) => {
      if (ended) return;
      try {
        if (typeof event.data !== 'string' || event.data.length > 9000)
          throw new Error('invalid-signal');
        const value = JSON.parse(event.data) as Record<string, unknown>;
        if (
          value.type === 'ready' &&
          !ready &&
          hex(value.attempt, 32) &&
          typeof value.expires === 'number' &&
          value.expires > Date.now() &&
          value.expires <= Date.now() + 65000
        ) {
          ready = true;
          clearTimeout(timer);
          timer = setTimeout(
            fail,
            Math.max(0, Math.min(60000, value.expires - Date.now(), deadline - Date.now())),
          );
          callbacks.ready(value.attempt);
        } else if (
          value.type === 'signal' &&
          ready &&
          !received &&
          value.from === (role === 'host' ? 'guest' : 'host') &&
          typeof value.payload === 'string' &&
          /^[A-Za-z0-9_-]{1,8192}$/.test(value.payload)
        ) {
          received = true;
          callbacks.signal(value.payload);
        } else throw new Error('invalid-signal');
      } catch {
        fail();
      }
    };
    socket.onerror = socket.onclose = fail;
    return {
      send(payload) {
        if (
          ended ||
          !ready ||
          sent ||
          socket.readyState !== WebSocket.OPEN ||
          !/^[A-Za-z0-9_-]{1,8192}$/.test(payload)
        )
          throw new Error('invalid-signal');
        sent = true;
        socket.send(JSON.stringify({ type: 'signal', payload }));
      },
      done() {
        if (!ended && socket.readyState === WebSocket.OPEN)
          socket.send(JSON.stringify({ type: 'done' }));
        close();
      },
      close,
    };
  },
  async revoke(id, token) {
    if (!validToken(token)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(SIGNAL_ORIGIN + roomPath(id), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timer);
    }
  },
};
