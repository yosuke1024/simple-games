import type { Locale } from '@/i18n';
import { record } from './gameTypes';
import type {
  OnlineLaunchContext,
  OnlineRefusal,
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
export interface OnlineRatingUpdate {
  matchId: string;
  round: number;
  state: 'pending' | 'settled' | 'unrated' | 'unavailable';
  change?: { before: number; after: number };
  checking: boolean;
  canCheck: boolean;
}
interface Settlement {
  source: OnlineRoundStatus;
  state: OnlineRatingUpdate['state'];
  change?: OnlineRatingUpdate['change'];
  submitted: boolean;
  attempts: number;
  deadline: number;
  timer?: ReturnType<typeof setTimeout>;
  abort?: AbortController;
}
const RESULT_CHECK_DELAYS = [1000, 2000, 4000, 8000, 8000];
/** Club's api keeps the server's error string as code (ui/clubOnlineBridge.ts OnlineRefusal). */
function refusalOf(cause: unknown): OnlineRefusal | null {
  return cause instanceof Error && (cause as Error & { code?: unknown }).code === 'club-stopped'
    ? 'club-stopped'
    : null;
}
/** A start/result boundary only; moves, board state, and chat never enter the ledger. */
export class OnlineRound {
  status: OnlineRoundStatus | null = null;
  busy = false;
  paused = false;
  error = false;
  /** Why error is set, when the server said so. Null whenever error is false. */
  refusal: OnlineRefusal | null = null;
  resultError = false;
  resultsBusy = false;
  private generation = 0;
  private signature = '';
  private preparing: Promise<void> | null = null;
  private expiryTimer?: ReturnType<typeof setTimeout>;
  private reported = new Set<string>();
  private unsentResults = new Map<string, OnlineRoundResult>();
  private settlements = new Map<string, Settlement>();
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

  get ratingUpdates(): OnlineRatingUpdate[] {
    return [...this.settlements.values()].map((held) => ({
      matchId: held.source.matchId,
      round: held.source.round,
      state: held.state,
      change: held.change,
      checking: !!held.timer || !!held.abort,
      canCheck: held.submitted && (held.state === 'pending' || held.state === 'unavailable'),
    }));
  }
  private visible() {
    return !this.stopped && (this.hooks.visible?.() ?? this.hooks.current()?.visible) === true;
  }
  private cancelCheck(held: Settlement) {
    clearTimeout(held.timer);
    held.timer = undefined;
    held.abort?.abort();
    held.abort = undefined;
  }
  /** A result receipt is retained independently from the next round's start proposal. */
  private settle(matchId: string, next: OnlineRoundStatus) {
    const held = this.settlements.get(matchId);
    if (!held || this.stopped) return;
    if (
      next.matchId !== matchId ||
      next.sessionId !== held.source.sessionId ||
      next.round !== held.source.round ||
      next.game !== held.source.game ||
      !next.roster.some((row) => row.memberId === this.context.memberId)
    )
      throw new Error('wrong-result');
    if (held.state === 'settled') return;
    held.submitted = true;
    if (held.state === 'unrated') {
      if (this.status?.matchId === matchId) this.status = next;
      return;
    }
    if (next.status === 'finished' && next.rated && next.ratingChange) {
      if (
        !Number.isSafeInteger(next.ratingChange.before) ||
        !Number.isSafeInteger(next.ratingChange.after)
      )
        throw new Error('invalid-rating');
      held.state = 'settled';
      held.change = { ...next.ratingChange };
    } else if (next.status === 'disputed' || (next.status === 'finished' && !next.rated)) {
      held.state = 'unrated';
    } else if (next.status === 'finished' || next.status === 'cancelled') {
      // Older settled rounds have no before/after receipt. Never invent a zero change.
      held.state = 'unavailable';
    }
    if (this.status?.matchId === matchId) this.status = next;
    if (held.state !== 'pending') this.cancelCheck(held);
  }
  private scheduleCheck(held: Settlement) {
    if (
      !this.visible() ||
      !held.submitted ||
      held.state !== 'pending' ||
      held.timer ||
      held.abort ||
      held.attempts >= RESULT_CHECK_DELAYS.length ||
      performance.now() >= held.deadline
    )
      return;
    const delay = RESULT_CHECK_DELAYS[held.attempts]!;
    if (performance.now() + delay >= held.deadline) return;
    held.timer = setTimeout(() => {
      held.timer = undefined;
      void this.checkRating(held);
    }, delay);
  }
  private async checkRating(held: Settlement) {
    if (!this.visible() || held.abort || performance.now() >= held.deadline) return;
    const abort = new AbortController();
    held.abort = abort;
    held.attempts++;
    const timer = setTimeout(() => abort.abort(), Math.max(1, held.deadline - performance.now()));
    this.hooks.changed();
    try {
      const next = await this.context.api.get(held.source.matchId, abort.signal);
      if (
        !abort.signal.aborted &&
        this.visible() &&
        this.settlements.get(held.source.matchId) === held
      )
        this.settle(held.source.matchId, next);
    } catch {
      // Keep a pending result pending: network failure is not a zero rating change.
    } finally {
      clearTimeout(timer);
      if (held.abort === abort) held.abort = undefined;
      this.scheduleCheck(held);
      if (!this.stopped) this.hooks.changed();
    }
  }
  /** No timer or request survives leaving this room or the application's foreground. */
  resultVisibilityChanged() {
    for (const held of this.settlements.values()) {
      if (!this.visible()) this.cancelCheck(held);
      else this.scheduleCheck(held);
    }
  }
  async retryRating(matchId: string) {
    const held = this.settlements.get(matchId);
    if (
      !held ||
      !held.submitted ||
      !this.visible() ||
      held.timer ||
      held.abort ||
      (held.state !== 'pending' && held.state !== 'unavailable')
    )
      return;
    held.attempts = 0;
    held.deadline = performance.now() + 30000;
    await this.checkRating(held);
  }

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
  private fail(cause?: unknown) {
    this.error = true;
    this.refusal = refusalOf(cause);
  }
  private clearError() {
    this.error = false;
    this.refusal = null;
  }
  /** Club's sentence when the last failure was the server's club-stopped refusal; else null. */
  refusalText(locale: Locale): string | null {
    return this.error && this.refusal === 'club-stopped'
      ? this.context.clubStoppedText(locale)
      : null;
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
    this.clearError();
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
      } catch (cause) {
        if (generation === this.generation) {
          this.fail(cause);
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
    this.clearError();
    this.hooks.changed();
    try {
      const next = await this.context.api.ready(status.matchId);
      if (generation !== this.generation || !this.hooks.current()?.visible || !this.matches(next))
        return false;
      this.accept(next);
      this.hooks.send({ type: 'online-ready', matchId: next.matchId });
      return next.status === 'pending' && next.ready.includes(this.context.memberId);
    } catch (cause) {
      this.fail(cause);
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
    this.clearError();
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
      if (!accepted) this.fail();
      return accepted && this.hooks.current()?.visible === true;
    } catch (cause) {
      this.fail(cause);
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
    } catch (cause) {
      this.fail(cause);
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
    this.clearError();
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
    const held: Settlement = {
      source: status,
      state: status.rated && ratedEligible ? 'pending' : 'unrated',
      submitted: false,
      attempts: 0,
      deadline: performance.now() + 30000,
    };
    this.settlements.set(status.matchId, held);
    if (this.settlements.size > 20) {
      const oldest = this.settlements.keys().next().value!;
      this.cancelCheck(this.settlements.get(oldest)!);
      this.settlements.delete(oldest);
    }
    this.hooks.changed();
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
      this.settle(status.matchId, next);
      this.scheduleCheck(held);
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
          this.settle(matchId, next);
          const held = this.settlements.get(matchId);
          if (held) {
            held.attempts = 0;
            held.deadline = performance.now() + 30000;
            this.scheduleCheck(held);
          }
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
    for (const held of this.settlements.values()) this.cancelCheck(held);
    this.confirmCommit?.();
    clearTimeout(this.expiryTimer);
    this.invalidate();
  }
}
