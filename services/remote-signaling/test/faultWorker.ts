// Test artifact only. Production entrypoint has no fault switches/routes.
import handler, {
  SignalingRoom as OriginalRoom,
  Admission,
  PublicDirectory as OriginalDirectory,
} from '../src/index';
import type { Env } from '../src/env';
export { Admission };
export class PublicDirectory extends OriginalDirectory {
  private failNotification = false;
  protected sendControl(ws: WebSocket, value: unknown): void {
    if (
      this.failNotification &&
      typeof value === 'object' &&
      value !== null &&
      'type' in value &&
      value.type === 'reserved'
    ) {
      this.failNotification = false;
      throw new Error('notification');
    }
    super.sendControl(ws, value);
  }
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/__test-notify-fault') {
      this.failNotification = true;
      return new Response(null, { status: 204 });
    }
    if (path === '/__test-state')
      return Response.json({
        alarm: await this.ctx.storage.getAlarm(),
        retryAt: await this.ctx.storage.get('retryAt'),
      });
    if (path === '/__test-reset-retry') {
      await this.ctx.storage.delete('retryAt');
      return new Response(null, { status: 204 });
    }
    return super.fetch(request);
  }
}
export class SignalingRoom extends OriginalRoom {
  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/__test-fault') {
      await this.ctx.storage.put('test-fault', true);
      return new Response(null, { status: 204 });
    }
    if (path === '/__test-fault-count')
      return Response.json({ count: (await this.ctx.storage.get('test-count')) ?? 0 });
    if (path === '/public-finalize' && (await this.ctx.storage.get('test-fault'))) {
      await this.ctx.storage.put(
        'test-count',
        Number((await this.ctx.storage.get('test-count')) ?? 0) + 1,
      );
      return new Response(null, { status: 503 });
    }
    return super.fetch(request);
  }
}
export default {
  async fetch(request: Request, env: Env) {
    const notification = /^\/__test-notify-fault\/([a-z-]+)$/.exec(new URL(request.url).pathname);
    if (notification)
      return env.DIRECTORY.get(env.DIRECTORY.idFromName(notification[1]!)).fetch(
        new Request('https://internal/__test-notify-fault'),
      );
    const match = /^\/__test-fault\/([a-f0-9]{32})$/.exec(new URL(request.url).pathname);
    if (match)
      return env.ROOMS.get(env.ROOMS.idFromName(match[1]!)).fetch(
        new Request('https://internal/__test-fault'),
      );
    return handler.fetch(request, env);
  },
};
