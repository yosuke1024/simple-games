import { integer, record } from './gameTypes';
import { isAllowedNearbyText } from './contentFilter';
import { isChatText, isPlayerName, MAX_CHAT_MESSAGES } from './session';

export interface GroupChatMessage {
  id: number;
  seat: number;
  name: string;
  text: string;
  at: number;
}
export function validGroupChatMessage(value: unknown): value is GroupChatMessage {
  return (
    record(value) &&
    integer(value.id, 1, MAX_CHAT_MESSAGES) &&
    integer(value.seat, 0, 3) &&
    isPlayerName(value.name) &&
    isChatText(value.text) &&
    integer(value.at, 0, Number.MAX_SAFE_INTEGER)
  );
}
interface Reader {
  peer: string | null;
  seat: number;
  name: string;
  next: number;
  inflight: number | null;
  request?: { seq: number; text: string };
}

/** A room log with one unacknowledged delivery per participant, independent of game revision. */
export class GroupChatHost {
  readonly messages: GroupChatMessage[] = [];
  private readonly readers = new Map<string, Reader>();
  constructor(private readonly send: (peer: string, value: Record<string, unknown>) => void) {}
  attach(peer: string, identity: string, seat: number, name: string, resume = false) {
    const previous = resume ? this.readers.get(identity) : undefined;
    const reader: Reader = previous ?? {
      peer,
      seat,
      name,
      next: this.messages.length + 1,
      inflight: null,
    };
    reader.peer = peer;
    reader.inflight = null;
    this.readers.set(identity, reader);
    this.pump(reader);
  }
  detach(peer: string) {
    for (const reader of this.readers.values())
      if (reader.peer === peer) {
        reader.peer = null;
        reader.inflight = null;
      }
  }
  forget(identity: string) {
    this.readers.delete(identity);
  }
  pendingId(peer: string): number | null {
    return this.reader(peer).inflight;
  }
  private reader(peer: string): Reader {
    const reader = [...this.readers.values()].find((r) => r.peer === peer);
    if (!reader) throw new Error('Unapproved chat sender');
    return reader;
  }
  sendHost(name: string, text: string): boolean {
    if (
      !isChatText(text) ||
      !isAllowedNearbyText(text) ||
      this.messages.length >= MAX_CHAT_MESSAGES
    )
      return false;
    this.append(0, name, text);
    return true;
  }
  receive(peer: string, value: Record<string, unknown>) {
    const reader = this.reader(peer);
    if (value.type === 'chat-ack') {
      if (!integer(value.id, 1, this.messages.length))
        throw new Error('Invalid chat acknowledgement');
      if (value.id < reader.next) return;
      if (value.id !== reader.inflight) throw new Error('Unsent chat acknowledgement');
      reader.next = value.id + 1;
      reader.inflight = null;
      this.pump(reader);
      return;
    }
    if (
      value.type !== 'chat-send' ||
      !integer(value.seq, 1, MAX_CHAT_MESSAGES) ||
      !isChatText(value.text) ||
      !isAllowedNearbyText(value.text)
    )
      throw new Error('Invalid group chat');
    if (value.seq === reader.request?.seq) {
      if (value.text !== reader.request.text) throw new Error('Conflicting group chat');
    } else {
      if (value.seq !== (reader.request?.seq ?? 0) + 1) throw new Error('Skipped group chat');
      if (this.messages.length >= MAX_CHAT_MESSAGES) {
        this.send(peer, { type: 'chat-full', seq: value.seq });
        return;
      }
      reader.request = { seq: value.seq, text: value.text };
      this.append(reader.seat, reader.name, value.text);
    }
    // This confirms receipt by the host, never that every participant has read it.
    this.send(peer, { type: 'chat-receipt', seq: value.seq });
  }
  private append(seat: number, name: string, text: string) {
    this.messages.push({ id: this.messages.length + 1, seat, name, text, at: Date.now() });
    for (const reader of this.readers.values()) this.pump(reader);
  }
  private pump(reader: Reader) {
    if (!reader.peer || reader.inflight !== null) return;
    const message = this.messages[reader.next - 1];
    if (!message) return;
    reader.inflight = message.id;
    this.send(reader.peer, { type: 'chat-message', message });
  }
}

export class GroupChatGuest {
  readonly messages: GroupChatMessage[] = [];
  pending: { seq: number; text: string } | null = null;
  full = false;
  private sequence = 0;
  send(text: string): Record<string, unknown> | null {
    if (
      this.pending ||
      this.full ||
      !isChatText(text) ||
      !isAllowedNearbyText(text) ||
      this.messages.length >= MAX_CHAT_MESSAGES
    )
      return null;
    this.pending = { seq: ++this.sequence, text };
    return this.retry();
  }
  retry(): Record<string, unknown> | null {
    return this.pending ? { type: 'chat-send', ...this.pending } : null;
  }
  receive(value: Record<string, unknown>): Record<string, unknown> | null {
    if (value.type === 'chat-receipt' || value.type === 'chat-full') {
      if (!integer(value.seq, 1, this.sequence)) throw new Error('Unsent group chat receipt');
      if (value.seq === this.pending?.seq) this.pending = null;
      if (value.type === 'chat-full') this.full = true;
      return null;
    }
    if (value.type !== 'chat-message' || !validGroupChatMessage(value.message))
      throw new Error('Invalid group chat delivery');
    const message = value.message;
    const old = this.messages.find((m) => m.id === message.id);
    if (old) {
      if (JSON.stringify(old) !== JSON.stringify(message))
        throw new Error('Conflicting group chat delivery');
    } else {
      const last = this.messages.at(-1);
      if ((last && message.id !== last.id + 1) || this.messages.length >= MAX_CHAT_MESSAGES)
        throw new Error('Skipped group chat delivery');
      this.messages.push({ ...message });
    }
    return { type: 'chat-ack', id: message.id };
  }
}
