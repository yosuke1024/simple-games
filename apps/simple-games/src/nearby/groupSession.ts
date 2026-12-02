import { integer, record, type NearbyGameId } from './gameTypes';
import { isPlayerName, isRoomName } from './session';

export type Control = 'open' | 'human' | 'cpu';
export interface GroupSeat {
  name: string;
  control: Control;
  connected: boolean;
  ready: boolean;
  epoch: number;
}
export interface GroupGame {
  id: NearbyGameId;
  capacity: number;
  create(previous?: unknown): unknown;
  project?(state: unknown, seat: number): unknown;
  result?(state: unknown): { scores: number[]; winner: number | null } | null;
  valid(state: unknown, seat?: number): boolean;
  turn(state: unknown): number;
  finished(state: unknown): boolean;
  apply(state: unknown, seat: number, action: unknown): unknown | null;
  automatic?(state: unknown): unknown | null;
  cpu(state: unknown): unknown | null;
}
export interface GroupSnapshot {
  group: 1;
  type: 'state';
  room: string;
  title: string;
  revision: number;
  round: number;
  you: number;
  seats: GroupSeat[];
  state: unknown | null;
  /** Missing in older hosts means chat is disabled. Fixed for the gathering. */
  chatEnabled?: boolean;
  /** The seats as this round finished; absent until it does (and from hosts before 1.6.2). */
  final?: GroupSeat[];
}
interface Options {
  name: string;
  title: string;
  room: string;
  game: GroupGame;
  chatEnabled?: boolean;
  send(peer: string, message: unknown): void;
  changed(): void;
}

/**
 * Host-owned seats survive peer departure. A controller change never resets a position.
 * An approved person holds their seat until they leave on purpose: a lost link only makes
 * them away, everyone waits, and the host alone decides whether a CPU plays meanwhile.
 */
export class GroupSession {
  readonly seats: GroupSeat[];
  readonly pending = new Map<string, string>();
  readonly members = new Map<string, number>();
  readonly acknowledgements = new Map<string, number>();
  /** The live peer of each seat; null while its person is away. */
  private owners: (string | null)[];
  /** Seats reserved for the person approved into them (seat 0 is the host). */
  private held: boolean[];
  /** Whether a seat's person has acknowledged a state since approval, so it can resume. */
  private seated: boolean[];
  state: unknown | null = null;
  /** The seats when the current round finished: its result keeps these names. */
  finalSeats: GroupSeat[] | null = null;
  revision = 0;
  round = 0;
  closed = false;

  constructor(readonly options: Options) {
    if (
      !isPlayerName(options.name) ||
      !isRoomName(options.title) ||
      !integer(options.game.capacity, 2, 4)
    )
      throw new Error('Invalid group');
    this.seats = Array.from({ length: options.game.capacity }, (_, i) => ({
      name: i === 0 ? options.name : '',
      control: i === 0 ? 'human' : 'cpu',
      connected: i === 0,
      ready: i !== 0,
      epoch: 0,
    }));
    this.owners = this.seats.map((_, i) => (i === 0 ? 'host' : null));
    this.held = this.seats.map((_, i) => i === 0);
    this.seated = this.seats.map((_, i) => i === 0);
  }
  /** Nobody new joins while a match is in progress. */
  get joinOpen(): boolean {
    return !this.closed && (this.state === null || this.options.game.finished(this.state));
  }
  /** Recruit only between matches and while some seat could still be approved. */
  get discoverable(): boolean {
    return this.joinOpen && this.seats.some((s, i) => i > 0 && s.control !== 'human');
  }
  isHeld(seat: number): boolean {
    return seat > 0 && this.held[seat] === true;
  }
  get synchronized(): boolean {
    return this.seats.every(
      (seat, i) =>
        seat.control !== 'human' ||
        (seat.connected &&
          (i === 0 || this.acknowledgements.get(this.owners[i]!) === this.revision)),
    );
  }
  get canStart(): boolean {
    return (
      !this.closed &&
      (this.state === null || this.options.game.finished(this.state)) &&
      this.seats.every(
        (s) => s.control === 'cpu' || (s.control === 'human' && s.connected && s.ready),
      )
    );
  }
  snapshot(peer = 'host'): GroupSnapshot {
    return {
      group: 1,
      type: 'state',
      room: this.options.room,
      title: this.options.title,
      revision: this.revision,
      round: this.round,
      you: peer === 'host' ? 0 : (this.members.get(peer) ?? -1),
      seats: this.seats.map((s) => ({ ...s })),
      chatEnabled: this.options.chatEnabled === true,
      state: JSON.parse(
        JSON.stringify(
          this.state === null
            ? null
            : this.options.game.project
              ? this.options.game.project(
                  this.state,
                  peer === 'host' ? 0 : (this.members.get(peer) ?? -1),
                )
              : this.state,
        ),
      ) as unknown,
      ...(this.finalSeats ? { final: this.finalSeats.map((s) => ({ ...s })) } : {}),
    };
  }
  private publish() {
    this.revision++;
    for (const peer of this.members.keys()) this.options.send(peer, this.snapshot(peer));
    this.options.changed();
  }
  request(peer: string, name: string) {
    if (!this.joinOpen || this.pending.size >= 3 || this.members.has(peer) || !isPlayerName(name))
      return false;
    this.pending.set(peer, name);
    this.options.changed();
    return true;
  }
  approve(peer: string, seat: number): boolean {
    const name = this.pending.get(peer);
    const target = this.seats[seat];
    // A human seat belongs to its person, even while they are away. Only a seat the host
    // has already given to a CPU can pass to someone new, and only between matches.
    if (!this.joinOpen || !name || seat === 0 || !target || target.control === 'human')
      return false;
    const previous = this.owners[seat];
    if (previous) {
      this.members.delete(previous);
      this.acknowledgements.delete(previous);
      if (previous !== peer) this.options.send(previous, { group: 1, type: 'replaced' });
    }
    this.pending.delete(peer);
    this.members.set(peer, seat);
    this.owners[seat] = peer;
    this.held[seat] = true;
    this.seated[seat] = false;
    Object.assign(target, {
      name,
      control: 'human',
      connected: true,
      ready: false,
      epoch: target.epoch + 1,
    });
    this.publish();
    return true;
  }
  reject(peer: string) {
    this.pending.delete(peer);
    this.options.send(peer, { group: 1, type: 'declined' });
    this.options.changed();
  }
  /**
   * The link is gone, not the person: the seat stays held and waits for their return. A person
   * who never acknowledged a state never saw their seat (nor what a return needs), so that seat
   * is released instead. An authenticated online reservation may explicitly retain
   * that unconfirmed seat during its bounded initial retry. Returns whether released.
   */
  disconnect(peer: string, preserveUnconfirmed = false): boolean {
    this.pending.delete(peer);
    const seat = this.members.get(peer);
    if (seat !== undefined && !this.seated[seat] && !preserveUnconfirmed) return this.release(seat);
    if (seat !== undefined) {
      this.seats[seat]!.connected = false;
      this.acknowledgements.delete(peer);
      this.members.delete(peer);
      this.owners[seat] = null;
      this.publish();
    } else this.options.changed();
    return false;
  }
  /** An intentional leave: the seat passes to a CPU at once and is no longer held. */
  leave(peer: string) {
    const seat = this.members.get(peer);
    if (seat !== undefined) this.release(seat);
    else if (this.pending.delete(peer)) this.options.changed();
  }
  /** Gives a guest seat to a CPU and forgets its person (a leave or a block). */
  release(seat: number): boolean {
    const target = this.seats[seat];
    if (this.closed || seat === 0 || !target) return false;
    const owner = this.owners[seat];
    if (owner) {
      this.members.delete(owner);
      this.acknowledgements.delete(owner);
    }
    this.owners[seat] = null;
    this.held[seat] = false;
    Object.assign(target, {
      name: '',
      control: 'cpu',
      connected: false,
      ready: true,
      epoch: target.epoch + 1,
    });
    this.publish();
    return true;
  }
  /**
   * The held seat's person is back on a new link. The controller has verified their
   * continuation proof. A CPU the host chose meanwhile keeps the seat until the host
   * hands control back.
   */
  resume(peer: string, seat: number): boolean {
    const target = this.seats[seat];
    if (this.closed || !this.isHeld(seat) || !target || this.members.has(peer)) return false;
    const previous = this.owners[seat];
    if (previous) {
      this.members.delete(previous);
      this.acknowledgements.delete(previous);
    }
    this.pending.delete(peer);
    this.members.set(peer, seat);
    this.owners[seat] = peer;
    target.connected = true;
    target.epoch++;
    this.publish();
    return true;
  }
  control(seat: number, control: Control): boolean {
    const target = this.seats[seat];
    if (
      this.closed ||
      !target ||
      (seat === 0 && control !== 'human') ||
      (!this.joinOpen && control === 'open') ||
      (control === 'human' && (!target.connected || !this.owners[seat]))
    )
      return false;
    target.control = control;
    target.epoch++;
    target.ready =
      control === 'cpu' ||
      (this.state !== null && !this.options.game.finished(this.state) && control === 'human');
    this.publish();
    return true;
  }
  unready(peer = 'host') {
    const seat = peer === 'host' ? 0 : this.members.get(peer);
    if (
      !this.joinOpen ||
      seat === undefined ||
      !this.seats[seat]?.ready ||
      this.seats[seat]?.control !== 'human'
    )
      return;
    this.seats[seat]!.ready = false;
    this.publish();
  }
  ready(peer = 'host') {
    const seat = peer === 'host' ? 0 : this.members.get(peer);
    if (
      this.closed ||
      seat === undefined ||
      (this.state !== null && !this.options.game.finished(this.state))
    )
      return;
    if (this.seats[seat]!.control !== 'human' || !this.seats[seat]!.connected) return;
    this.seats[seat]!.ready = true;
    this.publish();
  }
  start(): boolean {
    if (!this.canStart) return false;
    this.state = this.options.game.create(this.state);
    this.finalSeats = null;
    this.round++;
    this.settleFinishedSeats();
    this.publish();
    return true;
  }
  canAct(seat: number): boolean {
    return (
      !this.closed &&
      this.state !== null &&
      !this.options.game.finished(this.state) &&
      this.synchronized &&
      this.options.game.turn(this.state) === seat
    );
  }
  act(peer: string, revision: number, epoch: number, action: unknown): boolean {
    const seat = peer === 'host' ? 0 : this.members.get(peer);
    if (
      seat === undefined ||
      this.owners[seat] !== peer ||
      this.seats[seat]!.control !== 'human' ||
      revision !== this.revision ||
      epoch !== this.seats[seat]!.epoch ||
      !this.canAct(seat)
    )
      return false;
    return this.apply(seat, action);
  }
  private apply(seat: number, action: unknown): boolean {
    const next = this.options.game.apply(this.state, seat, action);
    if (next === null) return false;
    this.state = next;
    this.settleFinishedSeats();
    this.publish();
    return true;
  }
  private settleFinishedSeats() {
    if (this.state !== null && this.options.game.finished(this.state)) {
      this.finalSeats = this.seats.map((seat) => ({ ...seat }));
      for (const seat of this.seats) seat.ready = seat.control === 'cpu';
    }
  }
  automaticStep(): boolean {
    if (
      this.state === null ||
      this.closed ||
      !this.synchronized ||
      this.options.game.finished(this.state)
    )
      return false;
    const action = this.options.game.automatic?.(this.state);
    return action != null && this.apply(-1, action);
  }
  cpuStep(): boolean {
    if (this.state === null) return false;
    const seat = this.options.game.turn(this.state);
    if (!this.canAct(seat) || this.seats[seat]!.control !== 'cpu') return false;
    const action = this.options.game.cpu(this.state);
    return action !== null && this.apply(seat, action);
  }
  receive(peer: string, value: unknown) {
    if (this.closed || !record(value) || value.group !== 1) return;
    if (value.type === 'join') {
      if (isPlayerName(value.name)) this.request(peer, value.name);
      return;
    }
    if (!this.members.has(peer) || value.room !== this.options.room) return;
    if (value.type === 'ack') this.seated[this.members.get(peer)!] = true;
    if (value.type === 'ack' && value.revision === this.revision) {
      this.acknowledgements.set(peer, this.revision);
      if (this.synchronized)
        for (const member of this.members.keys())
          if (this.seats[this.members.get(member)!]?.connected)
            this.options.send(member, {
              group: 1,
              type: 'turnReady',
              room: this.options.room,
              revision: this.revision,
            });
      this.options.changed();
    } else if (value.type === 'ready') this.ready(peer);
    else if (value.type === 'unready') this.unready(peer);
    else if (
      value.type === 'action' &&
      integer(value.revision, 0, this.revision) &&
      integer(value.epoch, 0, 1000000)
    )
      this.act(peer, value.revision, value.epoch, value.action);
  }
  end() {
    if (this.closed) return;
    this.closed = true;
    for (const peer of new Set([...this.members.keys(), ...this.pending.keys()]))
      this.options.send(peer, { group: 1, type: 'ended' });
    this.options.changed();
  }
}

export function validGroupSnapshot(value: unknown, game: GroupGame): value is GroupSnapshot {
  if (
    !record(value) ||
    value.group !== 1 ||
    value.type !== 'state' ||
    typeof value.room !== 'string' ||
    !/^[a-f0-9]{32}$/.test(value.room) ||
    !isRoomName(value.title) ||
    !integer(value.revision, 0, 1000000) ||
    !integer(value.round, 0, 10000) ||
    !integer(value.you, 0, game.capacity - 1) ||
    (value.chatEnabled !== undefined && typeof value.chatEnabled !== 'boolean') ||
    !Array.isArray(value.seats) ||
    value.seats.length !== game.capacity ||
    (value.state !== null && !game.valid(value.state, value.you as number)) ||
    (value.final !== undefined &&
      (!Array.isArray(value.final) ||
        value.final.length !== game.capacity ||
        value.state === null ||
        !game.finished(value.state) ||
        !value.final.every(validSeat)))
  )
    return false;
  return value.seats.every(validSeat);
}
function validSeat(s: unknown): s is GroupSeat {
  return (
    record(s) &&
    ['open', 'human', 'cpu'].includes(String(s.control)) &&
    (s.name === '' || isPlayerName(s.name)) &&
    typeof s.connected === 'boolean' &&
    typeof s.ready === 'boolean' &&
    integer(s.epoch, 0, 1000000)
  );
}
