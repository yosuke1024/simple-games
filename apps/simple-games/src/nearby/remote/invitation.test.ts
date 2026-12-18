import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { metadataGameCode, serializeListing } from '../discovery';
import { REMOTE_APP_PREFIX, REMOTE_INVITE_PREFIX } from '../../app/remoteLinkFormat';
import { decodeLink, encodeLink, INVITATION_MS, RESUME_MS, type Invitation } from './invitation';
import { compactDescription } from './sdp';
import {
  createHostIdentity,
  signOffer,
  verifyOffer,
  createAnswer,
  verifyAnswer,
  sealSignal,
  openSignal,
} from './signalCrypto';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
const description = () =>
  compactDescription(
    [
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'a=mid:0',
      'a=ice-ufrag:abcd',
      'a=ice-pwd:abcdefghijklmnopqrstuv',
      `a=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}`,
      'a=setup:actpass',
      'a=sctp-port:5000',
      'a=candidate:1 1 udp 123 203.0.113.12 1234 typ srflx raddr 192.168.0.1 rport 1234',
      '',
    ].join('\r\n'),
  );
async function fixture() {
  const identity = await createHostIdentity();
  const label = `P-${metadataGameCode('yacht')}ABCD`;
  const invite: Invitation = {
    v: 2,
    kind: 'offer',
    id: 'a'.repeat(32),
    secret: 'b'.repeat(64),
    hostKey: identity.publicKey,
    guestToken: 'g'.repeat(80),
    expires: Date.now() + INVITATION_MS,
    resumeExpires: Date.now() + RESUME_MS,
    label,
    listing: serializeListing(label, 'Table', 'yacht')!,
    seat: 1,
  };
  return { invite, identity, attempt: 'c'.repeat(32) };
}
describe('remote signaling invitation and authentication', () => {
  it('shares one HTTPS invite with fragment secrets and accepts the app handoff only on known origins', async () => {
    const { invite } = await fixture();
    const link = encodeLink(invite);
    expect(link.startsWith(REMOTE_INVITE_PREFIX)).toBe(true);
    expect(new URL(link).search).toBe('');
    expect(decodeLink(link)).toEqual(invite);
    expect(decodeLink(link.replace(REMOTE_INVITE_PREFIX, REMOTE_APP_PREFIX))).toEqual(invite);
    expect(() => decodeLink(link.replace('snapmeal.workers.dev', 'evil.example'))).toThrow();
    expect(() => decodeLink(link.replace('/invite#', '/invite?secret#'))).toThrow();
  });
  it('explicitly rejects v1 and expired, oversized, wrong-seat or excessive-lifetime links', async () => {
    const { invite } = await fixture();
    expect(() => decodeLink(encodeLink({ ...invite, v: 1 } as unknown as Invitation))).toThrow(
      'legacy-link',
    );
    expect(() => decodeLink(encodeLink({ ...invite, expires: Date.now() }))).toThrow();
    expect(() =>
      decodeLink(encodeLink({ ...invite, expires: Date.now() + INVITATION_MS + 10000 })),
    ).toThrow();
    expect(() => decodeLink(encodeLink({ ...invite, seat: 4 }))).toThrow();
    expect(() => decodeLink('x'.repeat(18001))).toThrow();
  });
  it('pins the host signing key, room, seat and fresh attempt before using its DTLS fingerprint', async () => {
    const { invite, identity, attempt } = await fixture();
    const offer = await signOffer(invite, attempt, description(), identity.privateKey);
    expect(await verifyOffer(invite, attempt, offer)).toBe(true);
    expect(await verifyOffer({ ...invite, seat: 2 }, attempt, offer)).toBe(false);
    expect(await verifyOffer(invite, 'd'.repeat(32), offer)).toBe(false);
    const impostor = await createHostIdentity();
    expect(
      await verifyOffer(
        invite,
        attempt,
        await signOffer(invite, attempt, description(), impostor.privateKey),
      ),
    ).toBe(false);
    expect(
      await verifyOffer(invite, attempt, {
        ...offer,
        description: { ...offer.description, fingerprint: Array(32).fill('CD').join(':') },
      }),
    ).toBe(false);
  });
  it('binds the answer to the exact fresh offer and encrypts roles with separate authenticated context', async () => {
    const { invite, identity, attempt } = await fixture();
    const offer = await signOffer(invite, attempt, description(), identity.privateKey);
    const answer = await createAnswer(invite, attempt, offer, {
      ...description(),
      setup: 'active',
    });
    expect(await verifyAnswer(invite, attempt, offer, answer)).toBe(true);
    expect(await verifyAnswer({ ...invite, secret: 'e'.repeat(64) }, attempt, offer, answer)).toBe(
      false,
    );
    expect(await verifyAnswer(invite, 'd'.repeat(32), offer, answer)).toBe(false);
    const encrypted = await sealSignal(invite, attempt, 'guest', answer);
    expect(encrypted).not.toContain('203.0.113');
    expect(await openSignal(invite, attempt, 'guest', encrypted)).toEqual(answer);
    await expect(openSignal(invite, attempt, 'host', encrypted)).rejects.toThrow();
    await expect(openSignal(invite, 'd'.repeat(32), 'guest', encrypted)).rejects.toThrow();
    await expect(
      openSignal({ ...invite, id: 'f'.repeat(32) }, attempt, 'guest', encrypted),
    ).rejects.toThrow();
  });
});
