import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineRound } from './onlineRound';
import type { OnlineLaunchContext, OnlineRoundStatus, OnlineRoundResult } from './online';

const status = (): OnlineRoundStatus => ({
  matchId: 'a'.repeat(32),
  sessionId: 'b'.repeat(32),
  round: 1,
  game: 'gomoku',
  roster: [
    { seat: 0, memberId: 'host' },
    { seat: 1, memberId: 'guest' },
  ],
  cpuSeats: [],
  status: 'pending',
  ready: [],
  expires: Date.now() + 120000,
  rated: true,
});
/** Club's api rejects with the server's error string as code; Nearby tests may not import Club. */
const stopped = () => Object.assign(new Error('club-stopped'), { code: 'club-stopped' });
function device(host = true) {
  let current = status();
  const value = {
    sessionId: current.sessionId,
    round: 1,
    game: 'gomoku' as const,
    participants: [{ seat: 0 }, { seat: 1, roomId: 'c'.repeat(32) }],
    cpuSeats: [] as number[],
    seat: host ? 0 : 1,
    visible: true,
  };
  const api = {
    propose: vi.fn(async () => structuredClone(current)),
    ready: vi.fn(async () => {
      current.ready.push(host ? 'host' : 'guest');
      return structuredClone(current);
    }),
    commit: vi.fn(async () => {
      current = { ...current, status: 'committed', receipt: 'proof' };
      return structuredClone(current);
    }),
    get: vi.fn(async () => structuredClone(current)),
    cancel: vi.fn(async () => ({ ...current, status: 'cancelled' as const })),
    result: vi.fn(
      async (_matchId: string, _value: OnlineRoundResult): Promise<OnlineRoundStatus> => ({
        ...current,
        status: 'finished' as const,
      }),
    ),
  };
  const context: OnlineLaunchContext = {
    id: 'launch',
    clubId: 'club',
    onlineDisclosureAccepted: true,
    clubName: 'Club',
    memberId: host ? 'host' : 'guest',
    displayName: 'Player',
    gameId: 'gomoku',
    accessToken: 'token',
    expires: Date.now() + 300000,
    api,
    clubStoppedText: vi.fn((l: string) => `S:${l}`),
  };
  const hooks = {
    current: () => value,
    send: vi.fn((message: Record<string, unknown>) => {
      if (host && message.type === 'online-commit')
        queueMicrotask(() => {
          void round.receive({ type: 'online-commit-ack', matchId: message.matchId }, 1);
        });
    }),
    changed: vi.fn(),
    unready: vi.fn(),
  };
  const round = new OnlineRound(context, host, hooks);
  return {
    round,
    value,
    api,
    hooks,
    context,
    setStatus: (next: OnlineRoundStatus) => {
      current = next;
    },
  };
}
beforeEach(() => vi.stubGlobal('crypto', webcrypto));
describe('Club online start and result boundary', () => {
  it('confirms an earlier result through the server and retains its delta exactly once across rematches', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    const committed = structuredClone(d.round.status!);
    d.api.result.mockResolvedValue({ ...committed, status: 'committed' });
    vi.useFakeTimers();
    try {
      await d.round.result(1, [1, 2], true);
      expect(d.round.ratingUpdates[0]?.state).toBe('pending');
      d.round.status = { ...committed, matchId: 'e'.repeat(32), round: 2, status: 'pending' };
      d.api.get.mockResolvedValue({
        ...committed,
        status: 'finished',
        ratingChange: { before: 1000, after: 1016 },
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(d.round.ratingUpdates).toEqual([
        expect.objectContaining({
          matchId: committed.matchId,
          state: 'settled',
          change: { before: 1000, after: 1016 },
        }),
      ]);
      expect(d.round.status.matchId).toBe('e'.repeat(32));
      await d.round.retryRating(committed.matchId);
      await vi.advanceTimersByTimeAsync(60000);
      expect(d.api.get).toHaveBeenCalledOnce();
      expect(d.round.ratingUpdates).toHaveLength(1);
    } finally {
      d.round.stop();
      vi.useRealTimers();
    }
  });
  it('bounds pending result confirmation and permits an explicit later check without inventing a delta', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    const committed = structuredClone(d.round.status!);
    d.api.result.mockResolvedValue({ ...committed, status: 'committed' });
    d.api.get.mockResolvedValue(committed);
    vi.useFakeTimers();
    try {
      await d.round.result(1, [1, 2], true);
      await vi.advanceTimersByTimeAsync(120000);
      expect(d.api.get).toHaveBeenCalledTimes(5);
      expect(d.round.ratingUpdates[0]).toMatchObject({
        state: 'pending',
        checking: false,
        canCheck: true,
      });
      expect(d.round.ratingUpdates[0]?.change).toBeUndefined();
      d.api.get.mockResolvedValue({
        ...committed,
        status: 'finished',
        ratingChange: { before: 1000, after: 984 },
      });
      await d.round.retryRating(committed.matchId);
      expect(d.round.ratingUpdates[0]).toMatchObject({
        state: 'settled',
        change: { before: 1000, after: 984 },
      });
    } finally {
      d.round.stop();
      vi.useRealTimers();
    }
  });
  it('aborts a result check on background and ignores its late response', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    const committed = structuredClone(d.round.status!);
    d.api.result.mockResolvedValue({ ...committed, status: 'committed' });
    let finish!: (value: OnlineRoundStatus) => void;
    d.api.get.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    vi.useFakeTimers();
    try {
      await d.round.result(1, [1, 2], true);
      await vi.advanceTimersByTimeAsync(1000);
      const signal = (d.api.get.mock.calls as unknown as [string, AbortSignal][])[0]![1];
      d.value.visible = false;
      d.round.resultVisibilityChanged();
      expect(signal.aborted).toBe(true);
      finish({ ...committed, status: 'finished', ratingChange: { before: 1000, after: 1016 } });
      await vi.advanceTimersByTimeAsync(60000);
      expect(d.api.get).toHaveBeenCalledOnce();
      expect(d.round.ratingUpdates[0]?.state).toBe('pending');
    } finally {
      d.round.stop();
      vi.useRealTimers();
    }
  });
  it('does not accept a peer-supplied rating change or fabricate one for an old receipt', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    await expect(
      d.round.receive(
        {
          type: 'online-rating-change',
          matchId: d.round.status!.matchId,
          ratingChange: { before: 1000, after: 9000 },
        },
        1,
      ),
    ).rejects.toThrow('invalid-round');
    expect(d.round.ratingUpdates).toHaveLength(0);
    await d.round.result(1, [1, 2], true);
    expect(d.round.ratingUpdates[0]?.state).toBe('unavailable');
    expect(d.round.ratingUpdates[0]?.change).toBeUndefined();
    d.round.stop();
  });
  it('requires a verified commit, consumes once and reports only a summary once', async () => {
    const d = device();
    expect(await d.round.ready()).toBe(true);
    expect(d.api.commit).not.toHaveBeenCalled();
    expect(d.round.permitted(1)).toBe(false);
    expect(await d.round.commit()).toBe(true);
    expect(await d.round.commit()).toBe(true);
    expect(d.api.commit).toHaveBeenCalledTimes(1);
    await d.round.result(1, [1, 2], true);
    await d.round.result(1, [1, 2], true);
    expect(d.api.result).toHaveBeenCalledTimes(1);
    expect(d.api.result.mock.calls[0]?.[1]).toEqual({
      outcomeDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
      placements: [
        { memberId: 'host', rank: 1 },
        { memberId: 'guest', rank: 2 },
      ],
      ratedEligible: true,
    });
  });
  it('cannot ready or commit while another app screen is shown', async () => {
    const d = device();
    await d.round.ready();
    d.value.visible = false;
    d.round.invalidate();
    expect(await d.round.ready()).toBe(false);
    expect(await d.round.commit()).toBe(false);
    expect(d.api.cancel).toHaveBeenCalledOnce();
    expect(d.api.commit).not.toHaveBeenCalled();
    expect(d.hooks.unready).toHaveBeenCalled();
  });
  it('ignores delayed Ready completion after leaving the screen', async () => {
    const d = device();
    let resolve!: (s: OnlineRoundStatus) => void;
    d.api.ready.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const pending = d.round.ready();
    await vi.waitFor(() => expect(d.api.ready).toHaveBeenCalledOnce());
    d.value.visible = false;
    d.round.invalidate();
    resolve({ ...status(), ready: ['host'] });
    expect(await pending).toBe(false);
    expect(d.round.permitted(1)).toBe(false);
  });
  it('does not retry a failed proposal from render or observer notifications', async () => {
    const d = device();
    d.api.propose.mockRejectedValue(new Error('offline'));
    await d.round.ready();
    d.round.prepare();
    d.round.prepare();
    expect(d.api.propose).toHaveBeenCalledTimes(1);
    expect(d.round.error).toBe(true);
    await d.round.ready();
    expect(d.api.propose).toHaveBeenCalledTimes(2);
  });
  it('rejects another member, seat, game or session in a received proposal', async () => {
    for (const change of [
      { roster: [{ seat: 0, memberId: 'guest' }] },
      { game: 'chess' as const },
      { sessionId: 'x'.repeat(32) },
    ]) {
      const d = device(false);
      d.setStatus({ ...status(), ...change });
      await expect(
        d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) }),
      ).rejects.toThrow('wrong-round');
      expect(d.round.permitted(1)).toBe(false);
    }
  });
  it('checks the server rather than accepting a peer claimed commit', async () => {
    const d = device(false);
    await d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) });
    await expect(
      d.round.receive({ type: 'online-commit', matchId: 'a'.repeat(32) }),
    ).rejects.toThrow('not-committed');
    expect(d.round.permitted(1)).toBe(false);
    d.setStatus({ ...status(), status: 'committed', receipt: 'proof' });
    await d.round.receive({ type: 'online-commit', matchId: 'a'.repeat(32) });
    expect(d.round.permitted(1)).toBe(true);
  });
  it('keeps a failed result separate from start errors and retries only on a visible explicit action', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    d.api.result.mockRejectedValueOnce(new Error('network'));
    await d.round.result(1, [1, 2], true);
    expect(d.round.resultError).toBe(true);
    expect(d.round.error).toBe(false);
    d.round.prepare();
    await d.round.result(1, [1, 2], true);
    expect(d.api.result).toHaveBeenCalledTimes(1);
    d.value.visible = false;
    await d.round.retryResults();
    expect(d.api.result).toHaveBeenCalledTimes(1);
    d.value.visible = true;
    await d.round.retryResults();
    expect(d.api.result).toHaveBeenCalledTimes(2);
    expect(d.api.result.mock.calls[1]).toEqual(d.api.result.mock.calls[0]);
    expect(d.round.resultError).toBe(false);
  });
  it('compresses human positions when CPUs finish ahead without changing their relative order', async () => {
    const d = device();
    d.setStatus({ ...status(), cpuSeats: [2, 3], rated: false });
    await d.round.ready();
    await d.round.commit();
    await d.round.result(1, [3, 4, 1, 2], false);
    expect(d.api.result.mock.calls[0]?.[1]).toMatchObject({
      ratedEligible: false,
      placements: [
        { memberId: 'host', rank: 1 },
        { memberId: 'guest', rank: 2 },
      ],
    });
    expect(d.round.ratingUpdates[0]).toMatchObject({ state: 'unrated', checking: false });
    expect(d.round.ratingUpdates[0]?.change).toBeUndefined();
    expect(d.api.get).not.toHaveBeenCalled();
  });
  it('keeps a CPU substitution non-rated after the human returns', async () => {
    const d = device();
    await d.round.ready();
    await d.round.commit();
    d.round.unrated();
    await d.round.result(1, [1, 2], true);
    expect(d.api.result.mock.calls[0]?.[1]).toMatchObject({ ratedEligible: false });
    expect(d.round.ratingUpdates[0]).toMatchObject({ state: 'unrated', checking: false });
    expect(d.round.ratingUpdates[0]?.change).toBeUndefined();
    expect(d.api.get).not.toHaveBeenCalled();
  });
  it('stopping during a proposal cancels it and never sends it to a peer', async () => {
    const d = device();
    let resolve!: (s: OnlineRoundStatus) => void;
    d.api.propose.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    d.round.prepare();
    await vi.waitFor(() => expect(d.api.propose).toHaveBeenCalledOnce());
    d.round.stop();
    resolve(status());
    await vi.waitFor(() => expect(d.api.cancel).toHaveBeenCalledOnce());
    expect(d.hooks.send).not.toHaveBeenCalled();
  });
  it('uses the server clock for pending expiry when the device clock is ahead', async () => {
    vi.useFakeTimers();
    try {
      const serverNow = Date.UTC(2026, 11, 1);
      vi.setSystemTime(serverNow + 86400000);
      const d = device();
      d.round.context.now = () => serverNow;
      d.setStatus({ ...status(), expires: serverNow + 120000 });
      await d.round.ready();
      await vi.advanceTimersByTimeAsync(1000);
      expect(d.round.paused).toBe(false);
      await vi.advanceTimersByTimeAsync(119001);
      expect(d.round.paused).toBe(true);
      d.round.stop();
    } finally {
      vi.useRealTimers();
    }
  });
  it('expires unanswered readiness without automatically opening another proposal', async () => {
    vi.useFakeTimers();
    try {
      const d = device();
      await d.round.ready();
      await vi.advanceTimersByTimeAsync(120001);
      expect(d.round.paused).toBe(true);
      expect(d.round.status).toBeNull();
      d.round.prepare();
      expect(d.api.propose).toHaveBeenCalledTimes(1);
      expect(d.api.cancel).toHaveBeenCalledTimes(1);
      d.setStatus({ ...status(), matchId: 'd'.repeat(32) });
      expect(await d.round.ready()).toBe(true);
      expect(d.api.propose).toHaveBeenCalledTimes(2);
      d.round.stop();
    } finally {
      vi.useRealTimers();
    }
  });
  it('requires each peer confirmation and does not spend again when confirmation is retried', async () => {
    vi.useFakeTimers();
    try {
      const d = device();
      d.hooks.send.mockImplementation(() => {});
      await d.round.ready();
      const first = d.round.commit();
      await Promise.resolve();
      await Promise.resolve();
      expect(d.round.permitted(1)).toBe(false);
      await vi.advanceTimersByTimeAsync(15001);
      expect(await first).toBe(false);
      const retry = d.round.commit();
      await Promise.resolve();
      await Promise.resolve();
      await d.round.receive({ type: 'online-commit-ack', matchId: 'a'.repeat(32) }, 1);
      expect(await retry).toBe(true);
      expect(d.api.commit).toHaveBeenCalledTimes(1);
      expect(d.round.permitted(1)).toBe(true);
      d.round.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
describe('Club online refusal reason', () => {
  it("keeps the server's club-stopped answer for a refused proposal and drops it on the next attempt", async () => {
    const d = device();
    d.api.propose.mockRejectedValueOnce(stopped());
    expect(await d.round.ready()).toBe(false);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBe('club-stopped');
    expect(d.round.refusalText('ja')).toBe('S:ja');
    // A refused host tells the other devices nothing: no proposal, no cancel, no ready.
    expect(d.hooks.send).not.toHaveBeenCalled();
    expect(d.api.ready).not.toHaveBeenCalled();
    expect(d.context.clubStoppedText).toHaveBeenCalledTimes(1);
    d.api.propose.mockRejectedValueOnce(new Error('offline'));
    await d.round.ready();
    expect(d.api.propose).toHaveBeenCalledTimes(2);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
    expect(d.context.clubStoppedText).toHaveBeenCalledTimes(1);
  });
  it('a successful retry clears the reason', async () => {
    const d = device();
    d.api.propose.mockRejectedValueOnce(stopped());
    await d.round.ready();
    expect(d.round.refusal).toBe('club-stopped');
    await d.round.ready();
    expect(d.api.propose).toHaveBeenCalledTimes(2);
    expect(d.round.error).toBe(false);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a refused commit of a pending round keeps the reason and returns false', async () => {
    const d = device();
    await d.round.ready();
    // The successful proposal and Ready were sent; the refused commit must add nothing.
    const sent = d.hooks.send.mock.calls.length;
    expect(sent).toBe(2);
    d.api.commit.mockRejectedValueOnce(stopped());
    expect(await d.round.commit()).toBe(false);
    expect(d.hooks.send).toHaveBeenCalledTimes(sent);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBe('club-stopped');
    expect(d.round.refusalText('en')).toBe('S:en');
    expect(d.round.status?.status).toBe('pending');
    await d.round.ready();
    expect(d.api.cancel).toHaveBeenCalledWith('a'.repeat(32));
    expect(d.api.propose).toHaveBeenCalledTimes(2);
    expect(d.api.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      d.api.propose.mock.invocationCallOrder[1]!,
    );
  });
  it('the reason survives the prepare() that the controllers run on every change', async () => {
    const d = device();
    await d.round.ready();
    d.api.commit.mockRejectedValueOnce(stopped());
    expect(await d.round.commit()).toBe(false);
    d.round.prepare();
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBe('club-stopped');
    expect(d.round.refusalText('en')).toBe('S:en');
    expect(d.api.propose).toHaveBeenCalledTimes(1);
  });
  it('an Error without code is not a refusal', async () => {
    const d = device();
    d.api.propose.mockRejectedValueOnce(new Error('club-stopped'));
    await d.round.ready();
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    d.api.propose.mockRejectedValueOnce(
      Object.assign(new Error('membership'), { code: 'membership' }),
    );
    await d.round.ready();
    expect(d.api.propose).toHaveBeenCalledTimes(2);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it("an unconfirmed commit after a refused one keeps Nearby's line", async () => {
    vi.useFakeTimers();
    try {
      const d = device();
      await d.round.ready();
      d.api.commit.mockRejectedValueOnce(stopped());
      expect(await d.round.commit()).toBe(false);
      expect(d.round.refusal).toBe('club-stopped');
      d.hooks.send.mockImplementation(() => {});
      const pending = d.round.commit();
      await vi.advanceTimersByTimeAsync(15001);
      expect(await pending).toBe(false);
      expect(d.api.commit).toHaveBeenCalledTimes(2);
      expect(d.round.error).toBe(true);
      expect(d.round.refusal).toBeNull();
      expect(d.round.refusalText('en')).toBeNull();
      d.round.stop();
    } finally {
      vi.useRealTimers();
    }
  });
  it('a guest device never proposes', async () => {
    const d = device(false);
    d.round.prepare();
    await d.round.ready();
    expect(d.api.propose).not.toHaveBeenCalled();
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a rejection that is not an Error is not a refusal', async () => {
    const d = device();
    d.api.propose.mockRejectedValueOnce({ code: 'club-stopped' });
    await d.round.ready();
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a commit the server left pending is a local failure without the reason', async () => {
    const d = device();
    await d.round.ready();
    d.api.commit.mockResolvedValueOnce(structuredClone(d.round.status!));
    expect(await d.round.commit()).toBe(false);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a proposal answered for another round is a local failure without the reason', async () => {
    const d = device();
    d.api.propose.mockResolvedValueOnce({ ...status(), round: 2 });
    expect(await d.round.ready()).toBe(false);
    expect(d.round.error).toBe(true);
    expect(d.round.refusal).toBeNull();
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a new round clears a refused proposal without Ready', async () => {
    const d = device();
    d.api.propose.mockRejectedValueOnce(stopped());
    d.round.prepare();
    await vi.waitFor(() => expect(d.round.refusal).toBe('club-stopped'));
    d.value.round = 2;
    d.setStatus({ ...status(), matchId: 'd'.repeat(32), round: 2 });
    d.round.prepare();
    await vi.waitFor(() => expect(d.round.status?.round).toBe(2));
    expect(d.api.propose).toHaveBeenCalledTimes(2);
    expect(d.api.ready).not.toHaveBeenCalled();
    expect(d.round.error).toBe(false);
    expect(d.round.refusalText('en')).toBeNull();
  });
  it('a refused commit is cleared by the next commit that is acknowledged', async () => {
    const d = device();
    await d.round.ready();
    d.api.commit.mockRejectedValueOnce(stopped());
    expect(await d.round.commit()).toBe(false);
    expect(d.round.refusal).toBe('club-stopped');
    expect(await d.round.commit()).toBe(true);
    expect(d.api.commit).toHaveBeenCalledTimes(2);
    expect(d.round.error).toBe(false);
    expect(d.round.refusalText('en')).toBeNull();
  });
  it("a guest's failed read is cleared by the next received proposal", async () => {
    const d = device(false);
    d.api.get.mockRejectedValueOnce(new Error('offline'));
    expect(await d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) })).toBe(true);
    expect(d.round.error).toBe(true);
    expect(d.round.status).toBeNull();
    await d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) });
    expect(d.round.status?.status).toBe('pending');
    expect(d.round.error).toBe(false);
  });
  it("a guest's failed read is cleared by its own Ready", async () => {
    const d = device(false);
    await d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) });
    d.api.get.mockRejectedValueOnce(new Error('offline'));
    await d.round.receive({ type: 'online-proposal', matchId: 'a'.repeat(32) });
    expect(d.round.error).toBe(true);
    expect(d.round.status?.status).toBe('pending');
    expect(await d.round.ready()).toBe(true);
    expect(d.api.ready).toHaveBeenCalledOnce();
    expect(d.round.error).toBe(false);
    expect(d.round.refusalText('en')).toBeNull();
  });
});
