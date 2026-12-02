import { describe, expect, it } from 'vitest';
import { compactDescription, expandDescription, publicCandidate, validDescription } from './sdp';

export const SDP = [
  'v=0',
  'o=- 123 1 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=mid:0',
  'a=ice-ufrag:abcd',
  'a=ice-pwd:abcdefghijklmnopqrstuv',
  `a=fingerprint:sha-256 ${Array(32).fill('AB').join(':')}`,
  'a=setup:actpass',
  'a=sctp-port:5000',
  'a=candidate:1 1 udp 2122260223 192.168.1.12 1234 typ host',
  'a=candidate:2 1 udp 2122260223 203.0.113.12 4567 typ srflx raddr 192.168.1.12 rport 1234',
  'a=candidate:3 1 udp 2122260223 203.0.113.13 4567 typ relay raddr 192.168.1.12 rport 1234',
  '',
].join('\r\n');

describe('remote connection descriptions', () => {
  it('removes LAN host candidates and related addresses while retaining mandatory negotiation fields', () => {
    const compact = compactDescription(SDP);
    expect(compact.candidates).toEqual([
      'candidate:2 1 udp 2122260223 203.0.113.12 4567 typ srflx raddr 0.0.0.0 rport 0',
    ]);
    const expanded = expandDescription(compact);
    expect(expanded).not.toContain('192.168.1.12');
    expect(expanded).not.toContain('typ relay');
    expect(expanded).toContain('a=ice-ufrag:abcd\r\n');
    expect(expanded).toContain('a=ice-pwd:abcdefghijklmnopqrstuv\r\n');
    expect(expanded).toContain('a=sctp-port:5000\r\n');
    expect(compactDescription(expanded)).toEqual(compact);
  });
  it.each([
    '10.1.2.3',
    '192.168.0.1',
    '127.0.0.1',
    '172.20.1.2',
    '169.254.1.2',
    '100.64.0.1',
    'device.local',
    'fd00::1',
    'fe80::1',
  ])('rejects private/reflexive address %s', (address) => {
    expect(publicCandidate(`candidate:1 1 udp 123 ${address} 1234 typ srflx`)).toBeNull();
  });
  it('rejects injected attributes, missing credentials and media sessions', () => {
    const compact = compactDescription(SDP);
    expect(validDescription({ ...compact, ufrag: 'abcd\r\na=setup:passive' })).toBe(false);
    expect(validDescription({ ...compact, candidates: [] })).toBe(false);
    expect(() => compactDescription(SDP.replace('a=ice-pwd:', 'a=unknown:'))).toThrow();
    expect(() => compactDescription(`${SDP}m=audio 9 UDP/TLS/RTP/SAVPF 0\r\n`)).toThrow();
  });
});
