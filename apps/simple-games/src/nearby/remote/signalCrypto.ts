import { decodeBytes, encodeBytes, hex, type Invitation } from './invitation';
import { validDescription, type ConnectionDescription } from './sdp';

export type SignalRole = 'host' | 'guest';
export interface Offer {
  kind: 'offer';
  description: ConnectionDescription;
  signature: string;
}
export interface Answer {
  kind: 'answer';
  description: ConnectionDescription;
  proof: string;
}
const utf8 = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const context = (invite: Invitation, attempt: string) => [
  'SimpleGames/remote/2',
  invite.id,
  invite.hostKey,
  invite.expires,
  invite.resumeExpires,
  invite.label,
  invite.listing,
  invite.seat,
  attempt,
];
const secretBytes = (secret: string) => {
  if (!hex(secret, 64)) throw new Error('invalid-secret');
  return Uint8Array.from(secret.match(/../g)!, (pair) => parseInt(pair, 16));
};
async function key(invite: Invitation, name: 'AES-GCM' | 'HMAC') {
  const source = await crypto.subtle.importKey('raw', secretBytes(invite.secret), 'HKDF', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: utf8(invite.id),
      info: utf8(['SimpleGames/remote/2', name]),
    },
    source,
    name === 'AES-GCM' ? { name, length: 256 } : { name, hash: 'SHA-256', length: 256 },
    false,
    name === 'AES-GCM' ? ['encrypt', 'decrypt'] : ['sign', 'verify'],
  );
}
export async function createHostIdentity() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
  return {
    privateKey: pair.privateKey,
    publicKey: encodeBytes(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
  };
}
export async function signOffer(
  invite: Invitation,
  attempt: string,
  description: ConnectionDescription,
  privateKey: CryptoKey,
): Promise<Offer> {
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    utf8([...context(invite, attempt), description]),
  );
  return { kind: 'offer', description, signature: encodeBytes(new Uint8Array(signature)) };
}
export async function verifyOffer(invite: Invitation, attempt: string, offer: Offer) {
  if (
    offer.kind !== 'offer' ||
    !validDescription(offer.description) ||
    offer.description.setup !== 'actpass' ||
    typeof offer.signature !== 'string' ||
    offer.signature.length !== 86
  )
    return false;
  const publicKey = await crypto.subtle.importKey(
    'raw',
    decodeBytes(invite.hostKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    publicKey,
    decodeBytes(offer.signature),
    utf8([...context(invite, attempt), offer.description]),
  );
}
export async function createAnswer(
  invite: Invitation,
  attempt: string,
  offer: Offer,
  description: ConnectionDescription,
): Promise<Answer> {
  const proof = await crypto.subtle.sign(
    'HMAC',
    await key(invite, 'HMAC'),
    utf8([...context(invite, attempt), offer, description]),
  );
  return { kind: 'answer', description, proof: encodeBytes(new Uint8Array(proof)) };
}
export async function verifyAnswer(
  invite: Invitation,
  attempt: string,
  offer: Offer,
  answer: Answer,
) {
  if (
    answer.kind !== 'answer' ||
    !validDescription(answer.description) ||
    answer.description.setup === 'actpass' ||
    typeof answer.proof !== 'string' ||
    answer.proof.length !== 43
  )
    return false;
  return crypto.subtle.verify(
    'HMAC',
    await key(invite, 'HMAC'),
    decodeBytes(answer.proof),
    utf8([...context(invite, attempt), offer, answer.description]),
  );
}
const aad = (invite: Invitation, attempt: string, role: SignalRole) =>
  utf8([...context(invite, attempt), role]);
export async function sealSignal(
  invite: Invitation,
  attempt: string,
  role: SignalRole,
  value: Offer | Answer,
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = utf8(value);
  if (plain.length > 6000 || !hex(attempt, 32)) throw new Error('invalid-signal');
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(invite, attempt, role) },
      await key(invite, 'AES-GCM'),
      plain,
    ),
  );
  const envelope = new Uint8Array(iv.length + ciphertext.length);
  envelope.set(iv);
  envelope.set(ciphertext, iv.length);
  return encodeBytes(envelope);
}
export async function openSignal(
  invite: Invitation,
  attempt: string,
  role: SignalRole,
  payload: string,
): Promise<Offer | Answer> {
  if (payload.length > 8192 || !hex(attempt, 32)) throw new Error('invalid-signal');
  const envelope = decodeBytes(payload);
  if (envelope.length < 29) throw new Error('invalid-signal');
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: envelope.slice(0, 12), additionalData: aad(invite, attempt, role) },
    await key(invite, 'AES-GCM'),
    envelope.slice(12),
  );
  const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('invalid-signal');
  const frame = value as Offer | Answer;
  if (frame.kind !== (role === 'host' ? 'offer' : 'answer')) throw new Error('invalid-signal');
  return frame;
}
