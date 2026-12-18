/** The invitation carries public reflexive candidates only, never LAN addresses. */
export interface ConnectionDescription {
  ufrag: string;
  pwd: string;
  fingerprint: string;
  setup: 'actpass' | 'active' | 'passive';
  mid: string;
  port: number;
  candidates: string[];
}

function publicAddress(address: string): boolean {
  if (/^[0-9.]+$/.test(address)) {
    const octets = address.split('.').map(Number);
    if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
      return false;
    const [a, b] = octets as [number, number, number, number];
    return (
      a !== 0 &&
      a !== 10 &&
      a !== 127 &&
      a < 224 &&
      !(a === 169 && b === 254) &&
      !(a === 172 && b >= 16 && b <= 31) &&
      !(a === 192 && b === 168) &&
      !(a === 100 && b >= 64 && b <= 127)
    );
  }
  // Global IPv6 unicast. Reject mapped/private/link-local addresses and names.
  return /^[23][a-f0-9]{0,3}:[a-f0-9:]+$/i.test(address) && address.length <= 39;
}

export function publicCandidate(line: string): string | null {
  const parts = line.replace(/^a=/, '').trim().split(/\s+/);
  if (
    parts.length < 8 ||
    !/^candidate:[A-Za-z0-9+/]{1,64}$/.test(parts[0]!) ||
    parts[1] !== '1' ||
    parts[2]?.toLowerCase() !== 'udp' ||
    !/^\d{1,10}$/.test(parts[3]!) ||
    Number(parts[3]) > 0xffffffff ||
    !publicAddress(parts[4]!) ||
    !/^\d{1,5}$/.test(parts[5]!) ||
    Number(parts[5]) < 1 ||
    Number(parts[5]) > 65535 ||
    parts[6] !== 'typ' ||
    parts[7] !== 'srflx'
  )
    return null;
  // The related address is the LAN address on Chromium. Do not export it.
  return `${parts.slice(0, 8).join(' ')} raddr 0.0.0.0 rport 0`;
}

export function validDescription(value: unknown): value is ConnectionDescription {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.ufrag === 'string' &&
    /^[A-Za-z0-9+/]{4,256}$/.test(v.ufrag) &&
    typeof v.pwd === 'string' &&
    /^[A-Za-z0-9+/]{22,256}$/.test(v.pwd) &&
    typeof v.fingerprint === 'string' &&
    /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(v.fingerprint) &&
    ['actpass', 'active', 'passive'].includes(v.setup as string) &&
    typeof v.mid === 'string' &&
    /^[A-Za-z0-9_-]{1,32}$/.test(v.mid) &&
    Number.isInteger(v.port) &&
    Number(v.port) > 0 &&
    Number(v.port) <= 65535 &&
    Array.isArray(v.candidates) &&
    v.candidates.length > 0 &&
    v.candidates.length <= 8 &&
    v.candidates.every(
      (candidate) =>
        typeof candidate === 'string' &&
        candidate.length <= 256 &&
        publicCandidate(candidate) === candidate,
    )
  );
}

export function compactDescription(sdp: string): ConnectionDescription {
  const lines = sdp.split(/\r?\n/);
  if (
    lines.filter((line) => line.startsWith('m=')).length !== 1 ||
    !lines.some((line) => line.startsWith('m=application '))
  )
    throw new Error('unsupported-description');
  const attribute = (name: string) =>
    lines.find((line) => line.startsWith(`a=${name}:`))?.slice(name.length + 3) ?? '';
  const value = {
    ufrag: attribute('ice-ufrag'),
    pwd: attribute('ice-pwd'),
    fingerprint: attribute('fingerprint')
      .replace(/^sha-256 /, '')
      .toUpperCase(),
    setup: attribute('setup'),
    mid: attribute('mid'),
    port: Number(attribute('sctp-port')),
    candidates: [
      ...new Set(
        lines
          .filter((line) => line.startsWith('a=candidate:'))
          .map(publicCandidate)
          .filter((candidate): candidate is string => !!candidate),
      ),
    ].slice(0, 8),
  };
  if (!validDescription(value)) throw new Error('no-public-route');
  return value;
}

export function expandDescription(value: ConnectionDescription): string {
  if (!validDescription(value)) throw new Error('invalid-description');
  return [
    'v=0',
    'o=- 0 0 IN IP4 0.0.0.0',
    's=-',
    't=0 0',
    `a=group:BUNDLE ${value.mid}`,
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=mid:${value.mid}`,
    `a=ice-ufrag:${value.ufrag}`,
    `a=ice-pwd:${value.pwd}`,
    `a=fingerprint:sha-256 ${value.fingerprint}`,
    `a=setup:${value.setup}`,
    `a=sctp-port:${value.port}`,
    'a=max-message-size:4096',
    ...value.candidates.map((candidate) => `a=${candidate}`),
    'a=end-of-candidates',
    '',
  ].join('\r\n');
}
