/** AdMob's signed callback, verified before the ledger can grant any credit.
 * Contract: https://developers.google.com/admob/android/ssv
 * The signed query prefix is never reordered or re-serialized.
 */
import { unbase64 } from './auth';

export const GOOGLE_REWARD_KEYS = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const MAX_KEYS_AGE = 6 * 60 * 60 * 1000;
const MAX_CALLBACK_AGE = 24 * 60 * 60 * 1000;
type KeySet = Map<string, CryptoKey>;
let cached: { keys: KeySet; until: number; checkedAt: number } | null = null;
let loading: Promise<KeySet> | null = null;
let forcedAt = 0;
let forcedFailureUntil = 0;

export interface VerifiedReward {
  transactionId: string;
  userId: string;
  rewardId: string;
  adUnit: string;
  timestamp: number;
  amount: 5;
  item: 'matches';
}

/** The callback carries the final numeric component, not the SDK's full unit ID. */
export function unitComponent(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^(?:ca-app-pub-\d+\/)?(\d{6,30})$/.exec(value);
  return match?.[1] ?? null;
}

function rawSignature(der: Uint8Array): Uint8Array<ArrayBuffer> | null {
  // AdMob signs P-256 ECDSA in DER; WebCrypto expects fixed-width r || s.
  if (der.length < 8 || der.length > 72 || der[0] !== 0x30 || der[1] !== der.length - 2)
    return null;
  const result = new Uint8Array(64);
  let offset = 2;
  for (let part = 0; part < 2; part++) {
    if (der[offset++] !== 2) return null;
    const length = der[offset++];
    if (length === undefined || length < 1 || length > 33 || offset + length > der.length)
      return null;
    let integer = der.subarray(offset, offset + length);
    offset += length;
    if (integer[0]! & 0x80) return null;
    if (integer.length > 1 && integer[0] === 0) {
      if (!(integer[1]! & 0x80)) return null;
      integer = integer.subarray(1);
    }
    if (integer.length > 32) return null;
    result.set(integer, part * 32 + 32 - integer.length);
  }
  return offset === der.length ? result : null;
}

export async function importRewardKeys(value: unknown): Promise<KeySet> {
  const entries = value && typeof value === 'object' && 'keys' in value ? value.keys : null;
  if (!Array.isArray(entries) || !entries.length || entries.length > 20) throw new Error('keys');
  const keys: KeySet = new Map();
  for (const item of entries) {
    if (
      !item ||
      typeof item !== 'object' ||
      !Number.isSafeInteger(item.keyId) ||
      item.keyId < 0 ||
      typeof item.base64 !== 'string' ||
      item.base64.length > 1024 ||
      !/^[A-Za-z0-9+/=]+$/.test(item.base64)
    )
      throw new Error('keys');
    const key = await crypto.subtle.importKey(
      'spki',
      Uint8Array.from(atob(item.base64), (char) => char.charCodeAt(0)),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const id = String(item.keyId);
    if (keys.has(id)) throw new Error('keys');
    keys.set(id, key);
  }
  return keys;
}

async function trustedKeys(now: number, force = false): Promise<KeySet> {
  if (loading) return loading;
  if (force && cached && now < forcedAt + 60000) {
    if (now < forcedFailureUntil) throw new Error('keys-unavailable');
    return cached.keys;
  }
  if (!force && cached && now < cached.until) return cached.keys;
  if (force) forcedAt = now;
  loading = (async () => {
    const response = await fetch(GOOGLE_REWARD_KEYS, {
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok || Number(response.headers.get('content-length') ?? 0) > 32768)
      throw new Error('keys-unavailable');
    const text = await response.text();
    if (text.length > 32768) throw new Error('keys-unavailable');
    const keys = await importRewardKeys(JSON.parse(text));
    cached = { keys, until: now + MAX_KEYS_AGE, checkedAt: now };
    return keys;
  })();
  try {
    const keys = await loading;
    forcedFailureUntil = 0;
    return keys;
  } catch (error) {
    if (force) forcedFailureUntil = now + 60000;
    throw error;
  } finally {
    loading = null;
  }
}

export async function verifyRewardCallback(
  url: URL,
  allowedUnits: ReadonlySet<string>,
  now = Date.now(),
  keyProvider: (now: number, force?: boolean) => Promise<KeySet> = trustedKeys,
): Promise<VerifiedReward | null> {
  const query = url.search.slice(1);
  if (query.length > 8192) return null;
  const tail = /&signature=([A-Za-z0-9_-]{8,100}(?:(?:%3[Dd])|=){0,2})&key_id=(\d{1,20})$/.exec(
    query,
  );
  if (!tail || tail.index === 0) return null;
  const parameters = new URLSearchParams(query);
  const keys = [...parameters.keys()];
  if (new Set(keys).size !== keys.length) return null;
  const permitted = new Set([
    'ad_network',
    'ad_unit',
    'custom_data',
    'reward_amount',
    'reward_item',
    'timestamp',
    'transaction_id',
    'user_id',
    'signature',
    'key_id',
  ]);
  if (keys.some((key) => !permitted.has(key))) return null;
  const transactionId = parameters.get('transaction_id') ?? '';
  const userId = parameters.get('user_id') ?? '';
  const rewardId = parameters.get('custom_data') ?? '';
  const adUnit = parameters.get('ad_unit') ?? '';
  const timestampText = parameters.get('timestamp') ?? '';
  const timestamp = Number(timestampText);
  if (
    !/^[A-Za-z0-9_-]{8,256}$/.test(transactionId) ||
    !/^[a-f0-9]{32}$/.test(userId) ||
    !/^[a-f0-9]{32}$/.test(rewardId) ||
    !allowedUnits.has(adUnit) ||
    parameters.get('reward_amount') !== '5' ||
    parameters.get('reward_item') !== 'matches' ||
    !/^\d{13}$/.test(timestampText) ||
    timestamp > now + 5 * 60 * 1000 ||
    timestamp < now - MAX_CALLBACK_AGE
  )
    return null;
  const signature = rawSignature(unbase64(decodeURIComponent(tail[1]!)));
  if (!signature) return null;
  let key = (await keyProvider(now)).get(tail[2]!);
  // Follow Google's rotation before the ordinary cache expires, with bounded refreshes.
  if (!key) key = (await keyProvider(now, true)).get(tail[2]!);
  if (!key) return null;
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    signature,
    new TextEncoder().encode(query.slice(0, tail.index)),
  );
  return valid
    ? { transactionId, userId, rewardId, adUnit, timestamp, amount: 5, item: 'matches' }
    : null;
}
