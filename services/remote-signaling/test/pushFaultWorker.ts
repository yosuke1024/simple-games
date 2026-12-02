// Test-only storage inspection/fault controls. Never a production entrypoint.
import handler, { PushRegistry as OriginalRegistry } from '../src/index';
import type { Env } from '../src/env';
export { Admission, SignalingRoom, PublicDirectory, OnlineLedger } from '../src/index';
export class PushRegistry extends OriginalRegistry {
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/__state') return Response.json((await this.ctx.storage.get('state')) ?? null);
    if (path === '/__age' || path === '/__expire') {
      const state = await this.ctx.storage.get<any>('state');
      if (state) {
        if (path === '/__age')
          for (const event of Object.values(state.events) as any[]) event.sentAt = 0;
        else for (const device of state.devices) device.expires = 0;
        await this.ctx.storage.put('state', state);
      }
      return new Response(null, { status: 204 });
    }
    return super.fetch(request);
  }
}
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/__disabled/')) {
      url.pathname = url.pathname.replace('/__disabled', '');
      return handler.fetch(new Request(url, request), { ...env, PUSH_ENABLED: '0' });
    }
    return handler.fetch(request, env);
  },
};
