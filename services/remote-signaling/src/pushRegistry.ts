import { DurableObject } from 'cloudflare:workers';
import { randomId } from './auth';
import { failure, json, type Env } from './env';
import { object } from './policy';
import { PUBLIC } from './publicPolicy';
import { pushLocale } from './pushCopy';
import {
  deviceBody,
  pushPlatforms,
  sendJoinNotification,
  type PushDevice,
  type JoinNotification,
} from './pushDelivery';

export const PUSH_LIMITS = {
  deviceMs: 7 * 86400000,
  devices: 4,
  registrationsPerHour: 10,
  sendsPerHour: 10,
  sendsPerDay: 40,
  retryMs: 10000,
  attempts: 2,
} as const;
interface Attempt {
  expires: number;
  sentAt: number;
  attempts: number;
  done: boolean;
}
interface State {
  devices: PushDevice[];
  events: Record<string, Attempt>;
  day: number;
  daySends: number;
  hour: number;
  hourSends: number;
  registrations: number;
  lastSent: number;
}
export function pushRegistry(env: Env, account: string, action: string, body: unknown = {}) {
  if (!env.PUSH) return Promise.resolve(failure('disabled', 503));
  return env.PUSH.get(env.PUSH.idFromName(`account:${account}`)).fetch(
    new Request(`https://internal/${action}`, { method: 'POST', body: JSON.stringify(body) }),
  );
}
export async function pushDeviceAvailable(
  env: Env,
  account: string,
  deviceId: string,
): Promise<boolean> {
  try {
    return (await pushRegistry(env, account, 'available', { deviceId })).ok;
  } catch {
    return false;
  }
}
/** One small object per online account; tokens never enter the club directory. */
export class PushRegistry extends DurableObject<Env> {
  private async state(now: number): Promise<State> {
    const day = Math.floor(now / 86400000),
      hour = Math.floor(now / 3600000);
    const state = (await this.ctx.storage.get<State>('state')) ?? {
      devices: [],
      events: {},
      day,
      daySends: 0,
      hour,
      hourSends: 0,
      registrations: 0,
      lastSent: 0,
    };
    state.devices = state.devices.filter((x) => x.expires > now);
    for (const [id, event] of Object.entries(state.events))
      if (event.expires <= now) delete state.events[id];
    if (state.day !== day) {
      state.day = day;
      state.daySends = 0;
    }
    if (state.hour !== hour) {
      state.hour = hour;
      state.hourSends = 0;
      state.registrations = 0;
    }
    return state;
  }
  private async save(state: State) {
    await this.ctx.storage.put('state', state);
    const expiry = Math.min(
      ...state.devices.map((x) => x.expires),
      ...Object.values(state.events).map((x) => x.expires),
      (state.day + 1) * 86400000,
    );
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 100, expiry));
  }
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const action = new URL(request.url).pathname;
      if (action === '/erase') {
        await this.ctx.storage.deleteAll();
        await this.ctx.storage.deleteAlarm();
        return new Response(null, { status: 204 });
      }
      const now = Date.now(),
        state = await this.state(now),
        body: unknown = await request.json();
      if (!object(body)) return failure('body', 400);
      if (action === '/register') {
        if (!deviceBody(body)) return failure('body', 400);
        if (!pushPlatforms(this.env)[body.platform]) return failure('disabled', 503);
        const token = body.platform === 'ios' ? body.token.toLowerCase() : body.token;
        let device = state.devices.find(
          (x) =>
            x.platform === body.platform && x.token === token && x.environment === body.environment,
        );
        if (!device && state.registrations >= PUSH_LIMITS.registrationsPerHour)
          return failure('rate', 429);
        if (!device) {
          device = { id: randomId(), ...body, token, expires: now + PUSH_LIMITS.deviceMs };
          if (state.devices.length >= PUSH_LIMITS.devices)
            state.devices.sort((a, b) => a.expires - b.expires).shift();
          state.devices.push(device);
          state.registrations++;
        }
        device.expires = now + PUSH_LIMITS.deviceMs;
        device.locale = pushLocale(body.locale);
        await this.save(state);
        return json({ deviceId: device.id, expires: device.expires }, 201);
      }
      if (typeof body.deviceId !== 'string' || !/^[a-f0-9]{32}$/.test(body.deviceId))
        return failure('body', 400);
      if (action === '/remove') {
        state.devices = state.devices.filter((x) => x.id !== body.deviceId);
        await this.save(state);
        return new Response(null, { status: 204 });
      }
      const device = state.devices.find((x) => x.id === body.deviceId);
      if (!device || !pushPlatforms(this.env)[device.platform]) return failure('device', 410);
      if (action === '/available') {
        if (
          state.hourSends >= PUSH_LIMITS.sendsPerHour ||
          state.daySends >= PUSH_LIMITS.sendsPerDay
        )
          return failure('rate', 429);
        return json({ available: true, expires: device.expires });
      }
      if (
        action !== '/notify' ||
        typeof body.reservationId !== 'string' ||
        !/^[a-f0-9]{32}$/.test(body.reservationId) ||
        typeof body.lobbyId !== 'string' ||
        !/^[a-f0-9]{32}$/.test(body.lobbyId) ||
        typeof body.game !== 'string' ||
        !/^[a-z0-9-]{1,64}$/.test(body.game) ||
        !Number.isSafeInteger(body.expires) ||
        Number(body.expires) <= now ||
        Number(body.expires) > now + PUBLIC.hostReturnWait
      )
        return failure('body', 400);
      const eventId = `${body.lobbyId}:${body.reservationId}`,
        previous = state.events[eventId];
      if (
        previous?.done ||
        (previous &&
          (previous.attempts >= PUSH_LIMITS.attempts ||
            now - previous.sentAt < PUSH_LIMITS.retryMs))
      )
        return json({ sent: previous?.done ?? false });
      if (
        !previous &&
        (state.hourSends >= PUSH_LIMITS.sendsPerHour ||
          state.daySends >= PUSH_LIMITS.sendsPerDay ||
          now - state.lastSent < 15000)
      )
        return failure('rate', 429);
      if (!previous) {
        state.hourSends++;
        state.daySends++;
      }
      const event = {
        expires: Math.min(previous?.expires ?? Number(body.expires), Number(body.expires)),
        sentAt: now,
        attempts: (previous?.attempts ?? 0) + 1,
        done: false,
      };
      state.events[eventId] = event;
      state.lastSent = now;
      await this.save(state); // Persist the attempt before the external side effect.
      const notice: JoinNotification = {
        kind: 'sg-match',
        lobbyId: body.lobbyId,
        game: body.game,
        expires: event.expires,
      };
      const result = await sendJoinNotification(this.env, device, notice);
      if (result === 'invalid') state.devices = state.devices.filter((x) => x.id !== device.id);
      event.done = result !== 'retry';
      await this.save(state);
      return json({ sent: result === 'sent' });
    });
  }
  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const state = await this.state(Date.now());
      if (
        !state.devices.length &&
        !Object.keys(state.events).length &&
        !state.daySends &&
        !state.registrations
      ) {
        await this.ctx.storage.deleteAll();
        await this.ctx.storage.deleteAlarm();
      } else await this.save(state);
    });
  }
}
