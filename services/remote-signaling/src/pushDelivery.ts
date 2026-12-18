import type { Env } from './env';
import { object } from './policy';
import { JOIN_NOTIFICATION_COPY, pushLocale } from './pushCopy';

export interface PushDevice {
  id: string;
  platform: 'ios' | 'android';
  token: string;
  environment?: 'sandbox' | 'production';
  locale?: string;
  expires: number;
}
export interface JoinNotification {
  kind: 'sg-match';
  lobbyId: string;
  game: string;
  expires: number;
}
interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}
function serviceAccount(env: Env): ServiceAccount | null {
  try {
    const value: unknown = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON ?? 'null');
    return object(value) &&
      typeof value.project_id === 'string' &&
      /^[a-z][a-z0-9-]{4,62}$/.test(value.project_id) &&
      typeof value.client_email === 'string' &&
      /^[A-Za-z0-9._-]+@[a-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(value.client_email) &&
      typeof value.private_key === 'string' &&
      value.private_key.includes('BEGIN PRIVATE KEY')
      ? (value as unknown as ServiceAccount)
      : null;
  } catch {
    return null;
  }
}
export function pushPlatforms(env: Env) {
  const enabled = env.PUSH_ENABLED === '1' && !!env.PUSH;
  return {
    ios:
      enabled &&
      /^[A-Z0-9]{10}$/.test(env.APNS_KEY_ID ?? '') &&
      /^[A-Z0-9]{10}$/.test(env.APNS_TEAM_ID ?? '') &&
      !!env.APNS_PRIVATE_KEY?.includes('BEGIN PRIVATE KEY') &&
      env.APNS_TOPIC === 'com.pixapps.simplegames',
    android: enabled && !!serviceAccount(env),
  };
}
export function deviceBody(
  value: unknown,
): value is Pick<PushDevice, 'platform' | 'token' | 'environment' | 'locale'> {
  if (!object(value) || typeof value.token !== 'string') return false;
  if (
    'locale' in value &&
    (typeof value.locale !== 'string' || !/^[A-Za-z0-9-]{2,32}$/.test(value.locale))
  )
    return false;
  const extra = 'locale' in value ? 1 : 0;
  if (value.platform === 'ios')
    return (
      /^[a-fA-F0-9]{64,200}$/.test(value.token) &&
      (value.environment === 'sandbox' || value.environment === 'production') &&
      Object.keys(value).length === 3 + extra
    );
  return (
    value.platform === 'android' &&
    /^[A-Za-z0-9_:\-]{20,4096}$/.test(value.token) &&
    Object.keys(value).length === 2 + extra
  );
}
const base64url = (value: Uint8Array) =>
  btoa(String.fromCharCode(...value))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
const encoded = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));
function pem(value: string) {
  const binary = atob(value.replace(/-----[^-]+-----/g, '').replace(/\s/g, ''));
  return Uint8Array.from(binary, (x) => x.charCodeAt(0));
}
async function signPushToken(header: unknown, claims: unknown, key: string, apple: boolean) {
  const algorithm = apple
    ? { name: 'ECDSA', namedCurve: 'P-256' }
    : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const privateKey = await crypto.subtle.importKey('pkcs8', pem(key), algorithm, false, ['sign']);
  const input = encoded(header) + '.' + encoded(claims);
  const signature = await crypto.subtle.sign(
    apple ? { name: 'ECDSA', hash: 'SHA-256' } : algorithm,
    privateKey,
    new TextEncoder().encode(input),
  );
  return input + '.' + base64url(new Uint8Array(signature));
}
let appleCache: { config: string; token: string; expires: number } | undefined;
let googleCache: { config: string; token: string; expires: number } | undefined;
async function appleToken(env: Env, now: number) {
  const config = [env.APNS_KEY_ID, env.APNS_TEAM_ID, env.APNS_PRIVATE_KEY].join('|');
  if (appleCache?.config === config && appleCache.expires > now) return appleCache.token;
  const token = await signPushToken(
    { alg: 'ES256', kid: env.APNS_KEY_ID },
    { iss: env.APNS_TEAM_ID, iat: Math.floor(now / 1000) },
    env.APNS_PRIVATE_KEY!,
    true,
  );
  appleCache = { config, token, expires: now + 45 * 60000 };
  return token;
}
async function googleToken(env: Env, account: ServiceAccount, now: number) {
  const config = env.FCM_SERVICE_ACCOUNT_JSON!;
  if (googleCache?.config === config && googleCache.expires > now) return googleCache.token;
  const iat = Math.floor(now / 1000);
  const assertion = await signPushToken(
    { alg: 'RS256', typ: 'JWT' },
    {
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat,
      exp: iat + 3600,
    },
    account.private_key,
    false,
  );
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  const value: unknown = await response.json();
  if (
    !response.ok ||
    !object(value) ||
    typeof value.access_token !== 'string' ||
    typeof value.expires_in !== 'number' ||
    value.expires_in < 60
  )
    throw new Error('push-auth');
  googleCache = {
    config,
    token: value.access_token,
    expires: now + Math.min(value.expires_in - 60, 3000) * 1000,
  };
  return googleCache.token;
}
/** Returns only delivery classification. Provider bodies/tokens are never logged. */
export async function sendJoinNotification(
  env: Env,
  device: PushDevice,
  notice: JoinNotification,
): Promise<'sent' | 'invalid' | 'retry'> {
  const now = Date.now();
  if (!pushPlatforms(env)[device.platform] || notice.expires <= now) return 'retry';
  try {
    if (device.platform === 'ios') {
      const host =
        device.environment === 'sandbox' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
      const response = await fetch(`https://${host}/3/device/${device.token}`, {
        method: 'POST',
        headers: {
          authorization: `bearer ${await appleToken(env, now)}`,
          'apns-topic': env.APNS_TOPIC!,
          'apns-push-type': 'alert',
          'apns-priority': '10',
          'apns-expiration': String(Math.floor(notice.expires / 1000)),
          'apns-collapse-id': `sg-match-${notice.lobbyId}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          aps: {
            alert: {
              title: 'Simple Games',
              body: JOIN_NOTIFICATION_COPY[pushLocale(device.locale)],
            },
            sound: 'default',
          },
          ...notice,
        }),
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) return 'sent';
      const value: unknown = await response.json().catch(() => null);
      return response.status === 410 ||
        (object(value) &&
          ['BadDeviceToken', 'DeviceTokenNotForTopic', 'Unregistered'].includes(
            String(value.reason),
          ))
        ? 'invalid'
        : 'retry';
    }
    const account = serviceAccount(env)!;
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${await googleToken(env, account, now)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: device.token,
            data: { ...notice, expires: String(notice.expires) },
            android: {
              priority: 'HIGH',
              ttl: `${Math.max(0, Math.floor((notice.expires - Date.now()) / 1000))}s`,
              collapse_key: `sg-match-${notice.lobbyId}`,
            },
          },
        }),
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      },
    );
    if (response.ok) return 'sent';
    const value: unknown = await response.json().catch(() => null);
    const details =
      object(value) && object(value.error) && Array.isArray(value.error.details)
        ? value.error.details
        : [];
    return details.some(
      (x) =>
        object(x) &&
        x['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError' &&
        x.errorCode === 'UNREGISTERED',
    )
      ? 'invalid'
      : 'retry';
  } catch {
    return 'retry';
  }
}
