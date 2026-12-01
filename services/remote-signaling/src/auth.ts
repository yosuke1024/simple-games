import { validCredential, type Credential } from './policy';

const encoder = new TextEncoder();
function base64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
function unbase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (char) =>
    char.charCodeAt(0),
  );
}
function key(secret: string): Promise<CryptoKey> {
  if (secret.length < 32 || secret.length > 4096) throw new Error('configuration');
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}
export function randomId(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
export async function signCredential(value: Credential, secret: string): Promise<string> {
  const body = base64(encoder.encode(JSON.stringify(value)));
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(body));
  return `${body}.${base64(new Uint8Array(signature))}`;
}
export async function verifyCredential(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<Credential | null> {
  if (token.length > 700 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  try {
    const [body, signature] = token.split('.') as [string, string];
    if (
      !(await crypto.subtle.verify(
        'HMAC',
        await key(secret),
        unbase64(signature),
        encoder.encode(body),
      ))
    )
      return null;
    const value: unknown = JSON.parse(new TextDecoder().decode(unbase64(body)));
    return validCredential(value, now) ? value : null;
  } catch {
    return null;
  }
}
/** Hourly pseudonym; raw IP and the key are never stored or logged. */
export async function admissionKey(ip: string, secret: string, hour: number): Promise<string> {
  return base64(
    new Uint8Array(
      await crypto.subtle.sign(
        'HMAC',
        await key(secret),
        encoder.encode(`admission:${hour}:${ip}`),
      ),
    ),
  );
}
