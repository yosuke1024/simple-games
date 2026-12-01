import { DurableObject } from 'cloudflare:workers';
import { failure, json } from './env';
import { admit, type Counters } from './budget';

/** One globally serialized, bounded beta budget. Contains no room IDs or raw IPs. */
export class Admission extends DurableObject {
  async fetch(request: Request): Promise<Response> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const now = Date.now();
      const day = Math.floor(now / 86_400_000);
      const ip = request.headers.get('x-admission-key') ?? '';
      if (!/^[A-Za-z0-9_-]{43}$/.test(ip)) return failure('invalid', 400);
      const state = admit(await this.ctx.storage.get<Counters>('counters'), ip, now);
      if (!state) return failure('capacity', 429);
      await this.ctx.storage.put('counters', state);
      await this.ctx.storage.setAlarm((day + 1) * 86_400_000);
      return json({ allowed: true });
    });
  }
  async alarm(): Promise<void> {
    // Counters expire at UTC day end. No room or game state lives here.
    const state = await this.ctx.storage.get<Counters>('counters');
    if (!state || state.day < Math.floor(Date.now() / 86_400_000))
      await this.ctx.storage.deleteAll();
  }
}
