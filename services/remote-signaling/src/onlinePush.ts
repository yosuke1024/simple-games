import { failure, json, type Env } from './env';
import { limitedBody } from './http';
import { onlineContext, onlineEnabled } from './onlineRoutes';
import { exactKeys, object } from './policy';
import { deviceBody, pushPlatforms } from './pushDelivery';
import { pushRegistry } from './pushRegistry';

export async function onlinePushRoute(request: Request, env: Env): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (!path.startsWith('/v2/online/push/')) return null;
  if (!onlineEnabled(env)) return failure('disabled', 503);
  const { actor } = await onlineContext(request, env);
  if (path === '/v2/online/push/config' && request.method === 'GET') {
    const platforms = pushPlatforms(env);
    return json({ enabled: platforms.ios || platforms.android, ...platforms });
  }
  if (path !== '/v2/online/push/device' || !['POST', 'DELETE'].includes(request.method))
    return failure('route', 404);
  let body: unknown;
  try {
    body = await limitedBody(request, 5000);
  } catch {
    return failure('body', 400);
  }
  if (request.method === 'POST') {
    if (!deviceBody(body)) return failure('body', 400);
    if (!pushPlatforms(env)[body.platform]) return failure('disabled', 503);
    return pushRegistry(env, actor.accountId, 'register', body);
  }
  if (
    !object(body) ||
    !exactKeys(body, ['deviceId']) ||
    typeof body.deviceId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(body.deviceId)
  )
    return failure('body', 400);
  return pushRegistry(env, actor.accountId, 'remove', body);
}
