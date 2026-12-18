import { validCredential, type Credential } from './policy';

const encoder = new TextEncoder();
function base64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
export function unbase64(value: string): Uint8Array<ArrayBuffer> {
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
  return signValue(value, secret);
}
export async function signValue(value: unknown, secret: string): Promise<string> {
  const body = base64(encoder.encode(JSON.stringify(value)));
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(body));
  return `${body}.${base64(new Uint8Array(signature))}`;
}
export async function verifyCredential(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<Credential | null> {
  const value = await verifyValue(token, secret, 2048);
  return validCredential(value, now) ? value : null;
}
export async function verifyValue(token: string, secret: string, maximum = 700): Promise<unknown> {
  if (token.length > maximum || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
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
    return value;
  } catch {
    return null;
  }
}
export async function publicKeyValid(value: unknown): Promise<boolean> {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(value)) return false;
  try {
    const raw = unbase64(value);
    if (raw[0] !== 4) return false;
    await crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
      'verify',
    ]);
    return true;
  } catch {
    return false;
  }
}
export async function verifyGuestProof(
  publicKey: string,
  room: string,
  challenge: string,
  proof: unknown,
): Promise<boolean> {
  if (typeof proof !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(proof)) return false;
  try {
    const verificationKey = await crypto.subtle.importKey(
      'raw',
      unbase64(publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verificationKey,
      unbase64(proof),
      encoder.encode(`sg-public-v1|${room}|guest|${challenge}`),
    );
  } catch {
    return false;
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
/** Constant-time comparison: crypto.subtle.verify checks an HMAC keyed by the supplied value. */
export async function secretMatches(
  supplied: string,
  expected: string,
  purpose: string,
): Promise<boolean> {
  if (
    supplied.length < 32 ||
    supplied.length > 2048 ||
    expected.length < 32 ||
    expected.length > 2048
  )
    return false;
  return (await verifyValue(await signValue({ purpose }, supplied), expected)) !== null;
}
