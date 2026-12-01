import { describe, expect, it } from 'vitest';
import { GroupChatGuest, GroupChatHost } from './groupChat';

function room() {
  const frames: { peer: string; value: Record<string, unknown> }[] = [];
  const host = new GroupChatHost((peer, value) => frames.push({ peer, value }));
  const guests = new Map<string, GroupChatGuest>();
  const add = (peer: string, seat: number) => {
    const guest = new GroupChatGuest();
    guests.set(peer, guest);
    host.attach(peer, peer, seat, peer);
    return guest;
  };
  const drain = () => {
    while (frames.length) {
      const { peer, value } = frames.shift()!;
      const ack = guests.get(peer)!.receive(value);
      if (ack) host.receive(peer, ack);
    }
  };
  return { host, guests, frames, add, drain };
}

describe('group chat delivery', () => {
  it('relays a participant message to all three guests with the approved name and seat', () => {
    const r = room();
    const a = r.add('A', 1),
      b = r.add('B', 2),
      c = r.add('C', 3);
    r.host.receive('A', { ...a.send('こんにちは 🦊')!, name: 'forged', seat: 0 });
    r.drain();
    expect(a.pending).toBeNull();
    for (const guest of [a, b, c]) {
      expect(guest.messages).toEqual(r.host.messages);
      expect(guest.messages[0]).toMatchObject({ name: 'A', seat: 1, text: 'こんにちは 🦊' });
    }
  });
  it('keeps only one delivery in flight per guest without blocking the other players', () => {
    const r = room();
    r.add('A', 1);
    r.add('B', 2);
    r.host.sendHost('Host', 'first');
    r.host.sendHost('Host', 'second');
    expect(r.frames.filter((f) => f.peer === 'A')).toHaveLength(1);
    const b = r.frames.find((f) => f.peer === 'B')!;
    r.host.receive('B', r.guests.get('B')!.receive(b.value)!);
    expect(r.frames.filter((f) => f.peer === 'B')).toHaveLength(2);
    expect(r.frames.filter((f) => f.peer === 'A')).toHaveLength(1);
  });
  it('recovers a lost receipt and delivery acknowledgement without duplicate messages', () => {
    const r = room();
    const a = r.add('A', 1);
    const request = a.send('once')!;
    r.host.receive('A', request);
    const delivery = r.frames.find((f) => f.value.type === 'chat-message')!;
    a.receive(delivery.value); // ACK and receipt lost in transit.
    r.frames.length = 0;
    r.host.detach('A');
    r.host.sendHost('Host', 'while away');
    r.host.attach('new-A', 'A', 1, 'A', true);
    r.guests.set('new-A', a);
    r.host.receive('new-A', a.retry()!);
    r.drain();
    expect(a.pending).toBeNull();
    expect(a.messages.map((m) => m.text)).toEqual(['once', 'while away']);
    expect(r.host.messages).toHaveLength(2);
  });
  it('does not reveal messages from before a new person joined the gathering', () => {
    const r = room();
    r.host.sendHost('Host', 'earlier');
    const a = r.add('A', 1);
    r.host.sendHost('Host', 'welcome');
    r.drain();
    expect(a.messages.map((m) => m.text)).toEqual(['welcome']);
  });
  it('rejects strangers, skipped sequences, conflicting replays and forged acknowledgements', () => {
    const r = room();
    r.add('A', 1);
    expect(() => r.host.receive('stranger', { type: 'chat-send', seq: 1, text: 'no' })).toThrow();
    expect(() => r.host.receive('A', { type: 'chat-send', seq: 2, text: 'skip' })).toThrow();
    r.host.receive('A', { type: 'chat-send', seq: 1, text: 'ok' });
    expect(() => r.host.receive('A', { type: 'chat-send', seq: 1, text: 'changed' })).toThrow();
    expect(() => r.host.receive('A', { type: 'chat-ack', id: 2 })).toThrow();
    expect(() => r.host.receive('A', { type: 'chat-send', seq: 2, text: '\u202e' })).toThrow();
  });
  it('limits unicode length and room messages without losing the final accepted message', () => {
    const r = room();
    const a = r.add('A', 1);
    expect(a.send('🦊'.repeat(161))).toBeNull();
    expect(a.send('🦊'.repeat(160))).not.toBeNull();
    r.host.receive('A', a.retry()!);
    r.drain();
    for (let i = 1; i < 1000; i++) {
      r.host.sendHost('Host', `${i}`);
      r.drain();
    }
    expect(r.host.sendHost('Host', 'over limit')).toBe(false);
    expect(a.messages).toHaveLength(1000);
    expect(a.send('over limit')).toBeNull();
  });
});
