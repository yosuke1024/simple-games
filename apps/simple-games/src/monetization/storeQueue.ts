/**
 * The one line every call into @capgo/native-purchases waits in.
 *
 * Why it exists: on Android the plugin closes and rebuilds its Play Billing
 * client at the start of every call, so two calls that overlap cut each
 * other off — a price read started while a restore is still acknowledging,
 * or a boot probe that lands on top of an open purchase sheet, can lose the
 * earlier call's work. Putting every call behind one queue means only one is
 * ever in flight. iOS has no such client, but the same queue serves it so the
 * order of calls is the same on both platforms.
 *
 * What it does:
 * - One first-in-first-out line. An item's `run` is called when its turn
 *   comes, with the plugin to call; the next item starts when that promise
 *   settles. When the line is idle, `run` is called at once, in the same
 *   tick, so a lone call is timed exactly as it would be without the queue.
 * - The promise a caller gets settles exactly as its `run` promise settles —
 *   same value, same rejection.
 * - A backstop per item (`STORE_BACKSTOP_MS`): if an item has not settled
 *   that long after its `run` was called, the items behind it stop waiting
 *   for it and the next one starts. The earlier native call is not cancelled
 *   and its caller still gets its result whenever it arrives. One timer per
 *   running item, cleared as soon as the item settles.
 *
 * What it deliberately does not do:
 * - It never settles a caller's promise early, never puts a time limit on
 *   it, and never drops a result that arrives late. A caller that needs a
 *   time limit races the promise it was given, on its own side.
 * - It does not watch page visibility, app resume or component unmount to
 *   discard items. Dropping an item would throw away a purchase that really
 *   completed; the backstop is what keeps a call that never settles from
 *   holding the line forever.
 * - It knows no product. Which product a call is for is the caller's
 *   business.
 *
 * A `run` uses only the plugin it is handed and never enqueues another call
 * itself: a call that needs two plugin calls back to back makes them both
 * inside one `run`. Development and test builds throw on a nested enqueue
 * made during the synchronous part of `run`; one made after an `await` cannot
 * be told apart, and simply waits behind the outer item until that item
 * settles or its backstop elapses.
 *
 * This is the only file outside tests that imports the plugin as a value
 * (gated by src/test/storePlugin.test.ts); everything else imports its types.
 */
import { NativePurchases, type NativePurchasesPlugin } from '@capgo/native-purchases';

export { PURCHASE_TYPE } from '@capgo/native-purchases';

/**
 * `read`: product, purchase-list and support queries, acknowledge, consume.
 * `interactive`: anything that may show a store sheet or sign-in prompt
 * (purchase, restore) and can legitimately take minutes.
 */
export type StoreCallKind = 'read' | 'interactive';

/**
 * How long the items behind a running item wait for it, from the moment its
 * `run` is called, before the next one starts anyway. Not a time limit on
 * the call itself. Both numbers are first guesses, to be confirmed against
 * real store timings on devices.
 */
export const STORE_BACKSTOP_MS = { read: 15_000, interactive: 600_000 } as const;

interface Slot {
  timer: ReturnType<typeof setTimeout> | undefined;
  released: boolean;
}

/** Items waiting for their turn, oldest first. */
let waiting: Array<() => void> = [];
/** The item whose turn it is, or null when the line is idle. */
let running: Slot | null = null;
/** True while a `run` is executing its synchronous part. */
let insideRun = false;

function startNext(): void {
  const start = waiting.shift();
  if (start) start();
}

function startItem<T>(
  kind: StoreCallKind,
  run: (plugin: NativePurchasesPlugin) => Promise<T>,
  resolve: (value: T) => void,
  reject: (reason: unknown) => void,
): void {
  const slot: Slot = { timer: undefined, released: false };
  running = slot;
  // Runs once per item: on settle or on backstop, whichever is first.
  const release = (): void => {
    // The two early returns overlap on purpose: `released` makes release run
    // once per item, and `running !== slot` covers an item dropped by the
    // test hook. Removing either one alone changes nothing today.
    if (slot.released) return;
    slot.released = true;
    clearTimeout(slot.timer);
    if (running !== slot) return; // dropped by resetStoreQueueForTesting
    running = null;
    startNext();
  };
  slot.timer = setTimeout(release, STORE_BACKSTOP_MS[kind]);
  let result: Promise<T>;
  insideRun = true;
  try {
    result = Promise.resolve(run(NativePurchases));
  } catch (error) {
    result = Promise.reject(error);
  } finally {
    insideRun = false;
  }
  result.then(
    (value) => {
      release();
      resolve(value);
    },
    (reason: unknown) => {
      release();
      reject(reason);
    },
  );
}

/**
 * Queues one store call. `run` is called once, when its turn comes, with the
 * plugin to use; the returned promise settles as `run`'s promise does.
 */
export function enqueueStoreCall<T>(
  kind: StoreCallKind,
  run: (plugin: NativePurchasesPlugin) => Promise<T>,
): Promise<T> {
  if (import.meta.env.DEV && insideRun) {
    throw new Error(
      'enqueueStoreCall was called from inside a store call; use the plugin passed to run instead',
    );
  }
  return new Promise<T>((resolve, reject) => {
    const start = (): void => startItem(kind, run, resolve, reject);
    if (running === null && waiting.length === 0) start();
    else waiting.push(start);
  });
}

/**
 * Test hook: drops every waiting item (their promises never settle), forgets
 * the running one and clears its backstop timer, so a test whose store call
 * never settles cannot block the next test.
 */
export function resetStoreQueueForTesting(): void {
  if (running) {
    clearTimeout(running.timer);
    running.released = true;
  }
  running = null;
  waiting = [];
  insideRun = false;
}
