import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fakePlugin } = vi.hoisted(() => ({ fakePlugin: { name: 'fake-plugin' } }));

vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: fakePlugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));

import {
  enqueueStoreCall,
  PURCHASE_TYPE,
  resetStoreQueueForTesting,
  STORE_BACKSTOP_MS,
} from './storeQueue';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/**
 * Lets every queued microtask run (fake timers stay where they are). Before
 * a "has not started" check the tests also run zero-delay timers, so a start
 * deferred to a timer would be seen too.
 */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  resetStoreQueueForTesting();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('constants', () => {
  it('re-exports the plugin purchase type and pins the two backstops', () => {
    expect(PURCHASE_TYPE.INAPP).toBe('inapp');
    expect(STORE_BACKSTOP_MS).toEqual({ read: 15_000, interactive: 600_000 });
  });
});

describe('ordering', () => {
  it('hands run the plugin and runs two items enqueued together one at a time, in order', async () => {
    const log: string[] = [];
    const first = deferred<string>();
    const second = deferred<string>();
    const a = enqueueStoreCall('read', (plugin) => {
      expect(plugin).toBe(fakePlugin);
      log.push('a:start');
      return first.promise;
    });
    const b = enqueueStoreCall('read', () => {
      log.push('b:start');
      return second.promise;
    });
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toEqual(['a:start']);
    first.resolve('A');
    await flush();
    expect(log).toEqual(['a:start', 'b:start']);
    second.resolve('B');
    await expect(a).resolves.toBe('A');
    await expect(b).resolves.toBe('B');
  });

  it('starts the next item after a rejection too, in order', async () => {
    const log: string[] = [];
    const a = enqueueStoreCall('interactive', () => {
      log.push('a');
      return Promise.reject(new Error('cancelled'));
    });
    const b = enqueueStoreCall('read', () => {
      log.push('b');
      return Promise.resolve(2);
    });
    const c = enqueueStoreCall('read', () => {
      log.push('c');
      return Promise.resolve(3);
    });
    await expect(a).rejects.toThrow('cancelled');
    await expect(b).resolves.toBe(2);
    await expect(c).resolves.toBe(3);
    expect(log).toEqual(['a', 'b', 'c']);
  });

  it('settles the caller with the very same value and the very same rejection reason', async () => {
    const value = { purchases: [] };
    const reason = new Error('offline');
    await expect(enqueueStoreCall('read', () => Promise.resolve(value))).resolves.toBe(value);
    const rejected = enqueueStoreCall('read', () => Promise.reject(reason));
    await expect(rejected).rejects.toBe(reason);
    // A rejection that carries no reason, or a reason that is not an Error,
    // reaches the caller as it is: not replaced, not wrapped.
    const noReason = enqueueStoreCall('read', () => Promise.reject(undefined));
    await expect(noReason).rejects.toBeUndefined();
    const plain = { code: 'USER_CANCELLED' };
    const notAnError = enqueueStoreCall('read', () => Promise.reject(plain));
    await expect(notAnError).rejects.toBe(plain);
  });

  it('calls run synchronously when the queue is idle', () => {
    const run = vi.fn(() => new Promise<never>(() => {}));
    void enqueueStoreCall('read', run);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('rejects with a synchronous throw from run and moves on', async () => {
    const boom = new Error('sync boom');
    const a = enqueueStoreCall('read', () => {
      throw boom;
    });
    const next = vi.fn(() => Promise.resolve('next'));
    const b = enqueueStoreCall('read', next);
    await expect(a).rejects.toBe(boom);
    await expect(b).resolves.toBe('next');
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('backstop', () => {
  it('starts the next item after the read backstop, and the earlier caller still gets its late value', async () => {
    const slow = deferred<string>();
    const a = enqueueStoreCall('read', () => slow.promise);
    const next = vi.fn(() => Promise.resolve('b'));
    const b = enqueueStoreCall('read', next);

    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
    expect(next).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(next).toHaveBeenCalledTimes(1);
    await expect(b).resolves.toBe('b');

    const late = { transactionId: 'late' };
    slow.resolve(late as never);
    await expect(a).resolves.toBe(late);
  });

  it('passes a late rejection through unchanged after the backstop', async () => {
    const slow = deferred<string>();
    const a = enqueueStoreCall('read', () => slow.promise);
    const b = enqueueStoreCall('read', () => Promise.resolve('b'));
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    await expect(b).resolves.toBe('b');
    const reason = new Error('late failure');
    slow.reject(reason);
    await expect(a).rejects.toBe(reason);
  });

  it('holds the queue for a never-settling interactive item for 10 minutes and not before', async () => {
    void enqueueStoreCall('interactive', () => new Promise<never>(() => {}));
    const next = vi.fn(() => Promise.resolve('after'));
    const b = enqueueStoreCall('read', next);

    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    expect(next).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600_000 - STORE_BACKSTOP_MS.read - 1);
    expect(next).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(next).toHaveBeenCalledTimes(1);
    await expect(b).resolves.toBe('after');
  });

  it('advances only once: an item that settles after its backstop does not start a second follower', async () => {
    const slow = deferred<string>();
    const a = enqueueStoreCall('read', () => slow.promise);
    const secondGate = deferred<string>();
    const second = vi.fn(() => secondGate.promise);
    const third = vi.fn(() => Promise.resolve('c'));
    void enqueueStoreCall('read', second);
    const c = enqueueStoreCall('read', third);

    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    expect(second).toHaveBeenCalledTimes(1);
    slow.resolve('a');
    await expect(a).resolves.toBe('a');
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    // The late settle of the first item must not release the second's turn.
    expect(third).not.toHaveBeenCalled();
    secondGate.resolve('b');
    await expect(c).resolves.toBe('c');
    expect(third).toHaveBeenCalledTimes(1);
  });

  it("a late settle after the backstop leaves the follower's own backstop running", async () => {
    const slow = deferred<string>();
    const a = enqueueStoreCall('read', () => slow.promise);
    const second = vi.fn(() => new Promise<never>(() => {}));
    void enqueueStoreCall('read', second);
    const third = vi.fn(() => Promise.resolve('c'));
    const c = enqueueStoreCall('read', third);

    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    expect(second).toHaveBeenCalledTimes(1); // B's run is called here
    await vi.advanceTimersByTimeAsync(1_000);
    slow.resolve('a');
    await expect(a).resolves.toBe('a');
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    expect(third).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1_000 - 1);
    expect(third).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(third).toHaveBeenCalledTimes(1);
    await expect(c).resolves.toBe('c');
  });

  it("measures a waiting item's backstop from its own run, not from when it was enqueued", async () => {
    const first = deferred<string>();
    void enqueueStoreCall('read', () => first.promise);
    const second = vi.fn(() => new Promise<never>(() => {}));
    void enqueueStoreCall('read', second);
    const third = vi.fn(() => Promise.resolve('c'));
    void enqueueStoreCall('read', third);

    await vi.advanceTimersByTimeAsync(10_000);
    first.resolve('a');
    await flush();
    expect(second).toHaveBeenCalledTimes(1); // B's run starts at 10 s

    await vi.advanceTimersByTimeAsync(5_000); // 15 s
    expect(third).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(9_999); // 24.999 s
    expect(third).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1); // 25 s
    expect(third).toHaveBeenCalledTimes(1);
  });

  it('leaves no timer pending once the queue drains', async () => {
    expect(vi.getTimerCount()).toBe(0);
    const a = enqueueStoreCall('read', () => Promise.resolve(1));
    const b = enqueueStoreCall('interactive', () => Promise.reject(new Error('no')));
    const c = enqueueStoreCall('read', () => Promise.resolve(3));
    expect(vi.getTimerCount()).toBe(1);
    await a;
    await b.catch(() => undefined);
    await c;
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps exactly one timer while an item runs, whatever is waiting', async () => {
    const gate = deferred<void>();
    void enqueueStoreCall('interactive', () => gate.promise);
    void enqueueStoreCall('read', () => Promise.resolve());
    void enqueueStoreCall('read', () => Promise.resolve());
    expect(vi.getTimerCount()).toBe(1);
    gate.resolve();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('nesting', () => {
  it('throws on an enqueue made during the synchronous part of run (development and test builds)', async () => {
    let thrown: unknown;
    const outer = enqueueStoreCall('read', () => {
      try {
        void enqueueStoreCall('read', () => Promise.resolve('inner'));
      } catch (error) {
        thrown = error;
      }
      return Promise.resolve('outer');
    });
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toMatch(/inside a store call/);
    await expect(outer).resolves.toBe('outer');
  });

  it('rejects the outer call when the nested enqueue error escapes run', async () => {
    const outer = enqueueStoreCall('read', () =>
      enqueueStoreCall('read', () => Promise.resolve(1)),
    );
    await expect(outer).rejects.toThrow(/inside a store call/);
    // The queue is not stuck afterwards.
    await expect(enqueueStoreCall('read', () => Promise.resolve('ok'))).resolves.toBe('ok');
  });

  it('makes a nested enqueue after an await wait for the outer backstop, then run', async () => {
    const innerRun = vi.fn(() => Promise.resolve('inner'));
    let inner: Promise<string> | undefined;
    void enqueueStoreCall('read', async () => {
      await Promise.resolve();
      inner = enqueueStoreCall('read', innerRun);
      await inner; // would deadlock forever without the backstop
      return 'outer';
    });
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(inner).toBeDefined();
    expect(innerRun).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
    expect(innerRun).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(innerRun).toHaveBeenCalledTimes(1);
    await expect(inner).resolves.toBe('inner');
  });
});

describe('no visibility rule', () => {
  it('adds no listener to document or window while calls run', async () => {
    const onDocument = vi.spyOn(document, 'addEventListener');
    const onWindow = vi.spyOn(window, 'addEventListener');
    vi.resetModules();
    const fresh = await import('./storeQueue');
    const gate = deferred<void>();
    void fresh.enqueueStoreCall('interactive', () => gate.promise);
    void fresh.enqueueStoreCall('read', () => Promise.resolve());
    gate.resolve();
    await flush();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive);
    expect(onDocument).not.toHaveBeenCalled();
    expect(onWindow).not.toHaveBeenCalled();
    expect(
      [...onDocument.mock.calls, ...onWindow.mock.calls].some(
        ([type]) => type === 'visibilitychange',
      ),
    ).toBe(false);
    // A handler property is the other way to listen, and jsdom does not fire
    // `document.onvisibilitychange` for a dispatched event, so the test below
    // cannot see it: check the properties themselves.
    expect(document.onvisibilitychange ?? null).toBeNull();
    expect(window.onpagehide ?? null).toBeNull();
    expect(window.onpageshow ?? null).toBeNull();
    expect(window.onfocus ?? null).toBeNull();
    expect(window.onblur ?? null).toBeNull();
    fresh.resetStoreQueueForTesting();
  });

  it('keeps the running and the waiting item when the page is hidden, left or refocused', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    expect(document.visibilityState).toBe('hidden');
    const gate = deferred<string>();
    const a = enqueueStoreCall('interactive', () => gate.promise);
    const waitingRun = vi.fn(() => Promise.resolve('b'));
    const b = enqueueStoreCall('read', waitingRun);

    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(waitingRun).not.toHaveBeenCalled();

    gate.resolve('purchased');
    await expect(a).resolves.toBe('purchased');
    await expect(b).resolves.toBe('b');
    expect(waitingRun).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
    hidden.mockRestore();
  });
});

describe('resetStoreQueueForTesting', () => {
  it('drops waiting items, forgets the running one and clears its timer', async () => {
    void enqueueStoreCall('interactive', () => new Promise<never>(() => {}));
    const dropped = vi.fn(() => Promise.resolve('dropped'));
    void enqueueStoreCall('read', dropped);
    expect(vi.getTimerCount()).toBe(1);

    resetStoreQueueForTesting();
    expect(vi.getTimerCount()).toBe(0);

    const fresh = vi.fn(() => Promise.resolve('fresh'));
    const result = enqueueStoreCall('read', fresh);
    expect(fresh).toHaveBeenCalledTimes(1); // idle again: runs at once
    await expect(result).resolves.toBe('fresh');
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive);
    expect(dropped).not.toHaveBeenCalled();
  });

  it('ignores a late settle of an item that was running before the reset', async () => {
    const old = deferred<string>();
    void enqueueStoreCall('read', () => old.promise);
    resetStoreQueueForTesting();

    const gate = deferred<string>();
    void enqueueStoreCall('read', () => gate.promise);
    const waitingRun = vi.fn(() => Promise.resolve('w'));
    void enqueueStoreCall('read', waitingRun);

    old.resolve('old');
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(waitingRun).not.toHaveBeenCalled();
    gate.resolve('g');
    await flush();
    expect(waitingRun).toHaveBeenCalledTimes(1);
  });
});
