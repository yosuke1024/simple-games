import { record } from './gameTypes';
import type {
  OnlineLaunchContext,
  OnlineRoundProposal,
  OnlineRoundStatus,
  OnlineRoundResult,
} from './online';

interface Hooks {
  current(): (OnlineRoundProposal & { seat: number; visible: boolean }) | null;
  send(value: Record<string, unknown>): void;
  changed(): void;
  unready(): void;
  pause?(): void;
  visible?(): boolean;
}
/** A start/result boundary only; moves, board state, and chat never enter the ledger. */
export class OnlineRound {
  status: OnlineRoundStatus | null = null;
  busy = false;
  paused = false;
  error = false;
  resultError = false;
  resultsBusy = false;
  private generation = 0;
  private signature = '';
  private preparing: Promise<void> | null = null;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private reported = new Set<string>();
  private unsentResults = new Map<string, OnlineRoundResult>();
  private stopped = false;
  private cancelling: Promise<unknown> | null = null;
  private ineligible = false;
  private acknowledged = new Set<number>();
  private confirmedMatchId = '';
  private confirmCommit: (() => void) | null = null;
  constructor(
    readonly context: OnlineLaunchContext,
    readonly host: boolean,
    private hooks: Hooks,
  ) {}

  private accept(status: OnlineRoundStatus) {
    this.status = status;
    clearTimeout(this.expiryTimer);
    if (status.status === 'pending')
      this.expiryTimer = setTimeout(
        () => {
          if (this.status?.matchId !== status.matchId || this.status.status !== 'pending') return;
          this.paused = true;
          this.invalidate();
          this.hooks.pause?.();
        },
        Math.max(1, status.expires - (this.context.now?.() ?? Date.now())),
      );
  }
  private matches(status: OnlineRoundStatus, current = this.hooks.current()) {
    return (
      !!current &&
      status.sessionId === current.sessionId &&
      status.game === current.game &&
      status.round === current.round &&
      status.roster.some((p) => p.seat === current.seat && p.memberId === this.context.memberId)
    );
  }
  prepare() {
    const current = this.hooks.current();
    if (!this.host || !current || !current.visible || this.stopped || this.paused) return;
    const { sessionId, round, game, participants, cpuSeats } = current;
    const proposal = { sessionId, round, game, participants, cpuSeats };
    const signature = JSON.stringify(proposal);
    if (signature === this.signature) return;
    this.signature = signature;
    const old = this.status;
    const generation = ++this.generation;
    this.status = null;
    this.error = false;
    this.ineligible = false;
    this.hooks.unready();
    this.preparing = (async () => {
      try {
        await this.cancelling;
        if (old?.status === 'pending') await this.context.api.cancel(old.matchId);
        if (this.stopped || generation !== this.generation || !this.hooks.current()?.visible)
          return;
        const status = await this.context.api.propose(proposal);
        if (this.stopped || generation !== this.generation) {
          if (status.status === 'pending')
            void this.context.api.cancel(status.matchId).catch(() => undefined);
          return;
        }
        if (!this.matches(status)) throw new Error('wrong-round');
        this.accept(status);
        this.hooks.send({ type: 'online-proposal', matchId: status.matchId, round: status.round });
      } catch {
        if (generation === this.generation) {
          this.error = true;
        }
      } finally {
        if (generation === this.generation) {
          this.preparing = null;
          this.hooks.changed();
        }
      }
    })();
  }
  async ready(): Promise<boolean> {
    if (this.busy || this.stopped || !this.hooks.current()?.visible) return false;
    if (this.error || this.paused) this.signature = '';
    this.paused = false;
    this.prepare();
    await this.preparing;
    if (this.stopped || !this.hooks.current()?.visible) return false;
    const status = this.status;
    if (!status || !this.matches(status)) return false;
    if (status.status === 'committed') {
      if (!this.host) this.hooks.send({ type: 'online-commit-ack', matchId: status.matchId });
      return true;
    }
    if (status.status !== 'pending') return false;
    const generation = this.generation;
    this.busy = true;
    this.error = false;
    this.hooks.changed();
    try {
      const next = await this.context.api.ready(status.matchId);
      if (generation !== this.generation || !this.hooks.current()?.visible || !this.matches(next))
        return false;
      this.accept(next);
      this.hooks.send({ type: 'online-ready', matchId: next.matchId });
      return next.status === 'pending' && next.ready.includes(this.context.memberId);
    } catch {
      this.error = true;
      return false;
    } finally {
      this.busy = false;
      this.hooks.changed();
    }
  }
  async commit(): Promise<boolean> {
    const status = this.status;
    if (
      !this.host ||
      this.busy ||
      !status ||
      !this.hooks.current()?.visible ||
      !this.matches(status)
    )
      return false;
    if (status.status === 'committed' && this.confirmedMatchId === status.matchId) return true;
    if (!['pending', 'committed'].includes(status.status)) return false;
    const generation = this.generation;
    this.busy = true;
    this.error = false;
    this.hooks.changed();
    try {
      const next =
        status.status === 'committed' ? status : await this.context.api.commit(status.matchId);
      if (generation !== this.generation || !this.matches(next)) return false;
      if (next.status !== 'committed' || !next.receipt) throw new Error('not-committed');
      this.accept(next);
      this.acknowledged.clear();
      const confirmed = this.waitForConfirmation(next);
      this.hooks.send({ type: 'online-commit', matchId: next.matchId });
      const accepted = await confirmed;
      if (!accepted) this.error = true;
      return accepted && this.hooks.current()?.visible === true;
    } catch {
      this.error = true;
      return false;
    } finally {
      this.busy = false;
      this.hooks.changed();
    }
  }
  private waitForConfirmation(status: OnlineRoundStatus): Promise<boolean> {
    const peers = status.roster.filter((p) => p.seat !== 0);
    if (!peers.length) return Promise.resolve(true);
    return new Promise((resolve) => {
      const finish = (ok: boolean) => {
        if (ok) this.confirmedMatchId = status.matchId;
        clearTimeout(timer);
        this.confirmCommit = null;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 15000);
      this.confirmCommit = () => {
        if (this.stopped || this.status?.matchId !== status.matchId) finish(false);
        else if (peers.every((peer) => this.acknowledged.has(peer.seat))) finish(true);
      };
    });
  }
  async receive(value: unknown, senderSeat?: number): Promise<boolean> {
    if (!record(value) || typeof value.type !== 'string' || !value.type.startsWith('online-'))
      return false;
    if (typeof value.matchId !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(value.matchId))
      throw new Error('invalid-round');
    if (value.type === 'online-cancel') {
      if (this.status?.matchId === value.matchId && this.status.status === 'pending')
        this.invalidate(false);
      return true;
    }
    if (value.type === 'online-commit-ack') {
      if (
        !this.host ||
        senderSeat === undefined ||
        senderSeat === 0 ||
        this.status?.matchId !== value.matchId ||
        !this.status.roster.some((p) => p.seat === senderSeat)
      )
        throw new Error('invalid-round');
      this.acknowledged.add(senderSeat);
      this.confirmCommit?.();
      return true;
    }
    if (value.type === 'online-ready') return true; // commit independently verifies every member's approval.
    if (this.host || (value.type !== 'online-proposal' && value.type !== 'online-commit'))
      throw new Error('invalid-round');
    const generation = this.generation;
    let status: OnlineRoundStatus;
    try {
      status = await this.context.api.get(value.matchId);
    } catch {
      this.error = true;
      this.hooks.changed();
      return true;
    }
    if (generation !== this.generation || this.stopped) return true;
    if (!this.matches(status)) throw new Error('wrong-round');
    if (value.type === 'online-commit' && (status.status !== 'committed' || !status.receipt))
      throw new Error('not-committed');
    if (this.status?.matchId !== status.matchId) {
      this.hooks.unready();
      this.ineligible = false;
    }
    this.accept(status);
    if (value.type === 'online-commit' && this.hooks.current()?.visible)
      this.hooks.send({ type: 'online-commit-ack', matchId: status.matchId });
    this.error = false;
    this.hooks.changed();
    return true;
  }
  permitted(round: number) {
    return (
      this.status?.round === round &&
      ['committed', 'finished', 'disputed'].includes(this.status.status) &&
      (!this.host || this.confirmedMatchId === this.status.matchId)
    );
  }
  invalidate(notify = true) {
    const old = this.status;
    if (old && old.status !== 'pending') return;
    ++this.generation;
    clearTimeout(this.expiryTimer);
    this.signature = '';
    this.status = null;
    this.preparing = null;
    if (old) this.cancelling = this.context.api.cancel(old.matchId).catch(() => undefined);
    this.hooks.unready();
    if (old) {
      if (notify) this.hooks.send({ type: 'online-cancel', matchId: old.matchId });
    }
    this.hooks.changed();
  }
  unrated() {
    this.ineligible = true;
  }
  async result(round: number, ranks: readonly number[], eligible: boolean) {
    const status = this.status;
    if (!status || !this.permitted(round) || this.reported.has(status.matchId)) return;
    const positions = status.roster.map((p) => ranks[p.seat]!);
    if (positions.some((rank) => !Number.isInteger(rank) || rank < 1 || rank > 4)) return;
    // The ledger compares humans. Removing CPU seats must preserve ties and relative order.
    const placements = status.roster.map((p, index) => ({
      memberId: p.memberId,
      rank: 1 + positions.filter((rank) => rank < positions[index]!).length,
    }));
    this.reported.add(status.matchId);
    const ratedEligible = eligible && !this.ineligible && status.cpuSeats.length === 0;
    const bytes = new TextEncoder().encode(
      JSON.stringify({ matchId: status.matchId, placements, ratedEligible }),
    );
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const outcomeDigest = [...new Uint8Array(digest)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('');
    const payload = { outcomeDigest, placements, ratedEligible };
    try {
      const next = await this.context.api.result(status.matchId, payload);
      if (this.status?.matchId === next.matchId) this.status = next;
    } catch {
      this.unsentResults.set(status.matchId, payload);
      this.resultError = true;
    }
    this.hooks.changed();
  }
  /** Explicit finite retry, only while this room is visible; no background result queue. */
  async retryResults() {
    if (
      this.stopped ||
      this.resultsBusy ||
      !(this.hooks.visible?.() ?? this.hooks.current()?.visible)
    )
      return;
    this.resultsBusy = true;
    this.hooks.changed();
    try {
      for (const [matchId, payload] of [...this.unsentResults]) {
        if (this.stopped || !(this.hooks.visible?.() ?? this.hooks.current()?.visible)) break;
        try {
          const next = await this.context.api.result(matchId, payload);
          if (this.status?.matchId === next.matchId) this.status = next;
          this.unsentResults.delete(matchId);
        } catch {
          break;
        }
      }
      this.resultError = this.unsentResults.size > 0;
    } finally {
      this.resultsBusy = false;
      this.hooks.changed();
    }
  }
  stop() {
    this.stopped = true;
    this.confirmCommit?.();
    clearTimeout(this.expiryTimer);
    this.invalidate();
  }
}
