import { decodeBytes, encodeBytes, encodeLink, decodeLink, type Invitation } from './invitation';
import { createHostIdentity } from './signalCrypto';

export interface ExchangeIdentity {
  privateKey: CryptoKey;
  publicKey: string;
}
export interface GuestIdentity {
  signing: Awaited<ReturnType<typeof createHostIdentity>>;
  exchange: ExchangeIdentity;
}
export interface PublicBinding {
  lobbyId: string;
  reservationId: string;
  seat: number;
  guestKey: string;
  guestExchangeKey: string;
  hostKey: string;
}
const utf8 = (value: string) => new TextEncoder().encode(value);
export function validPublicKey(value: unknown): value is string {
  return (
    typeof value === 'string' && /^[A-Za-z0-9_-]{87}$/.test(value) && decodeBytes(value)[0] === 4
  );
}
export async function createExchangeIdentity(): Promise<ExchangeIdentity> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, [
    'deriveBits',
  ]);
  return {
    privateKey: pair.privateKey,
    publicKey: encodeBytes(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
  };
}
export async function createGuestIdentity(): Promise<GuestIdentity> {
  const [signing, exchange] = await Promise.all([createHostIdentity(), createExchangeIdentity()]);
  return { signing, exchange };
}
async function envelopeKey(privateKey: CryptoKey, publicKey: string, reservationId: string) {
  if (!validPublicKey(publicKey)) throw new Error('invalid-public-key');
  const peer = await crypto.subtle.importKey(
    'raw',
    decodeBytes(publicKey),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, privateKey, 256);
  const source = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: utf8(reservationId), info: utf8('sg-public-invite-v1') },
    source,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
const aad = (binding: PublicBinding) =>
  utf8(
    `sg-public-v1|${binding.lobbyId}|${binding.reservationId}|${binding.seat}|${binding.guestKey}|${binding.guestExchangeKey}|${binding.hostKey}`,
  );
export async function sealPublicInvitation(
  invite: Invitation,
  identity: ExchangeIdentity,
  binding: PublicBinding,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // Reuse the bounded canonical link codec; neither its secret nor guest token is public metadata.
  const plain = utf8(encodeLink(invite));
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: aad(binding) },
      await envelopeKey(identity.privateKey, binding.guestExchangeKey, binding.reservationId),
      plain,
    ),
  );
  const envelope = new Uint8Array(12 + encrypted.length);
  envelope.set(iv);
  envelope.set(encrypted, 12);
  const result = encodeBytes(envelope);
  if (result.length > 8192) throw new Error('invalid-public-invite');
  return result;
}
export async function openPublicInvitation(
  envelope: string,
  hostExchangeKey: string,
  identity: GuestIdentity,
  binding: PublicBinding,
  now = Date.now(),
): Promise<Invitation> {
  if (envelope.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(envelope))
    throw new Error('invalid-public-invite');
  const bytes = decodeBytes(envelope);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: aad(binding) },
    await envelopeKey(identity.exchange.privateKey, hostExchangeKey, binding.reservationId),
    bytes.slice(12),
  );
  const invite = decodeLink(new TextDecoder('utf-8', { fatal: true }).decode(plain), now);
  if (invite.seat !== binding.seat || invite.hostKey !== binding.hostKey)
    throw new Error('wrong-public-invite');
  return invite;
}
export async function publicChallengeProof(
  roomId: string,
  challenge: string,
  identity: GuestIdentity,
) {
  if (!/^[a-f0-9]{32}$/.test(roomId) || !/^[a-f0-9]{32}$/.test(challenge))
    throw new Error('invalid-challenge');
  const proof = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    identity.signing.privateKey,
    utf8(`sg-public-v1|${roomId}|guest|${challenge}`),
  );
  return encodeBytes(new Uint8Array(proof));
}
