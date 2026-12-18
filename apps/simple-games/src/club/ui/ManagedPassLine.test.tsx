/**
 * The owner screen's pass line (managed-clubs.md chapter 9 「売るもの」, 「販売を終えるとき」,
 * 「パスの API」): one read of `GET /managed/passes` after the screen accepts an owner
 * answer from opening, either Reload, entering the key or starting the Trial, and
 * never after creating a Club.
 * Exercise a native bundle previewed without a store separately from the web build,
 * which never contacts the pass endpoint even when a plugin claims to be native.
 *
 * The native build's purchase code is a fake (`../pass/loadNative` is mocked): by
 * default it sends nothing, finds no store price and holds no flight, so it adds no
 * request and the counts below are the screen's own.
 */
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { catalogs } from '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import type { OwnerSpace } from '../api/managed';
import {
  loadManagedOwner,
  saveManagedOwner,
  saveVerifiedManagedOwner,
} from '../storage/connections';
import { ManagedScreen } from './ManagedScreen';

const platform = vi.hoisted(() => ({ native: true }));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: () => (platform.native ? 'android' : 'web'),
      isNativePlatform: () => platform.native,
    },
  };
});
/**
 * Makes the copy's clear fail, as a storage write can; `holdSave` holds the plain
 * save of the copy until the test releases it, `holdVerified` the verified save an
 * owner answer makes.
 */
const storage = vi.hoisted(() => ({
  failClear: false,
  holdSave: null as null | { reached: boolean; release: Promise<void> },
  holdVerified: null as null | { reached: boolean; release: Promise<void> },
  /** Holds the screen's read of the stored key when it opens. */
  holdLoad: null as null | { reached: boolean; release: Promise<void> },
  /** Holds the clear of a refused key's copy until the test releases it. */
  holdClear: null as null | { reached: boolean; release: Promise<void> },
}));
vi.mock('../storage/connections', async (original) => {
  const actual = await original<typeof import('../storage/connections')>();
  return {
    ...actual,
    loadManagedOwner: async (...args: Parameters<typeof actual.loadManagedOwner>) => {
      const hold = storage.holdLoad;
      if (hold) {
        hold.reached = true;
        await hold.release;
      }
      return actual.loadManagedOwner(...args);
    },
    clearManagedOwnerAdRemoval: async (
      ...args: Parameters<typeof actual.clearManagedOwnerAdRemoval>
    ) => {
      const hold = storage.holdClear;
      if (hold) {
        hold.reached = true;
        await hold.release;
      }
      if (storage.failClear) throw new Error('storage write failed');
      return actual.clearManagedOwnerAdRemoval(...args);
    },
    saveManagedOwner: async (...args: Parameters<typeof actual.saveManagedOwner>) => {
      const hold = storage.holdSave;
      if (hold) {
        hold.reached = true;
        await hold.release;
      }
      return actual.saveManagedOwner(...args);
    },
    saveVerifiedManagedOwner: async (
      ...args: Parameters<typeof actual.saveVerifiedManagedOwner>
    ) => {
      const hold = storage.holdVerified;
      if (hold) {
        hold.reached = true;
        await hold.release;
      }
      return actual.saveVerifiedManagedOwner(...args);
    },
  };
});
/** The native purchase code as the loader hands it over; `resetNative` restores the defaults. */
const native = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const fake = {
    productMatches: vi.fn(),
    syncOnOpen: vi.fn(),
    getPassPrice: vi.fn(),
    currentFlight: vi.fn(),
    lastFlightOutcome: vi.fn(),
    subscribeFlight: vi.fn(),
    prepareAndBuy: vi.fn(),
    continueAfterChoice: vi.fn(),
    dropChoice: vi.fn(),
  };
  const reset = () => {
    listeners.clear();
    // "Check earlier purchases" is given only by the tests that drive it (`recovers`).
    const loose = fake as Record<string, unknown>;
    delete loose.recoverFromStore;
    delete loose.lastRecoverOutcome;
    delete loose.versionRefused;
    fake.productMatches.mockReset().mockReturnValue(true);
    fake.syncOnOpen.mockReset().mockImplementation((i: { credential: unknown }) =>
      Promise.resolve({
        credential: i.credential,
        result: { kind: 'done', refresh: false, space: null },
      }),
    );
    fake.getPassPrice.mockReset().mockResolvedValue(null);
    fake.currentFlight.mockReset().mockReturnValue(null);
    fake.lastFlightOutcome.mockReset().mockReturnValue(null);
    fake.subscribeFlight.mockReset().mockImplementation(() => () => undefined);
    fake.prepareAndBuy.mockReset().mockResolvedValue(null);
    fake.continueAfterChoice.mockReset().mockResolvedValue(null);
    fake.dropChoice.mockReset().mockReturnValue(undefined);
  };
  reset();
  return { fake, listeners, reset };
});
vi.mock('../pass/loadNative', () => ({ loadPassNative: () => Promise.resolve(native.fake) }));
vi.mock('@/ui/clubFeatures', () => ({
  MANAGED_CLUB_ORIGIN: 'https://managed.example.com',
  PRIVATE_CLUBS_ENABLED: false,
}));
/**
 * React 19 drops a state update on an unmounted component without a word, so the
 * screen's setters are watched: after `updates.watching` is set, every call is logged.
 */
const updates = vi.hoisted(() => ({ watching: false, log: [] as unknown[] }));
vi.mock('react', async (original) => {
  const actual = await original<typeof import('react')>();
  const wrapped = new WeakMap<object, unknown>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      const [value, set] = actual.useState(initial);
      let watched = wrapped.get(set);
      if (!watched) {
        watched = (next: unknown) => {
          if (updates.watching) updates.log.push(next);
          set(next);
        };
        wrapped.set(set, watched);
      }
      return [value, watched];
    },
  };
});

const ORIGIN = 'https://managed.example.com';
const API = `${ORIGIN}/api/v1`;
const KEY = 'owner-token-is-secret';
const NEW_KEY = 'c'.repeat(64);
const DAY = 86_400_000;
const WEB_NOTE = catalogs.en.clubPassWebNote;
const SALES_ENDED = catalogs.en.clubPassSalesEnded;
const KEY_INVALID = catalogs.en.clubOwnerKeyInvalid;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();

const reply = (body: unknown, status = 200, api = '1') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'X-Club-Api': api, 'Content-Type': 'application/json' },
  });
const failure = (code: string, status: number) => reply({ error: { code, message: code } }, status);

function ownerSpace(
  plan: 'trial' | 'basic',
  validUntil: string | null,
  status: 'active' | 'expired' = 'active',
  clubs = 0,
): OwnerSpace {
  return {
    owner: { id: 'o_one', plan, validUntil, status },
    limits: { maxClubs: plan === 'trial' ? 1 : 3, maxMembersPerClub: plan === 'trial' ? 10 : 50 },
    clubs: Array.from({ length: clubs }, (_, index) => ({
      id: `c_${index}`,
      name: `Club ${index}`,
      endpoint: `${ORIGIN}/clubs/c_${index}`,
      createdAt: '2026-10-23T00:00:00.000Z',
      memberCount: 3,
      status: 'ready' as const,
      visibility: 'private' as const,
      approvalRequired: false,
      allowedGameIds: null,
    })),
    benefits: {
      adRemoval: { requiredMembers: 50, memberCount: 3 * clubs, active: false, validUntil },
    },
  };
}
const TRIAL = ownerSpace('trial', null);

/** The body of `GET /managed/passes`, in the shape the Club server answers (copied by value). */
function passesBody(
  space: OwnerSpace,
  { sales = 'open', purchasable = true }: { sales?: 'open' | 'ended'; purchasable?: boolean } = {},
) {
  return {
    v: 1,
    enabled: true,
    sales,
    purchasable,
    products: { ios: 'pass_product', android: 'pass_product' },
    binding: '0F8D2C34-5A6B-4C7D-8E9F-0A1B2C3D4E5F',
    passes: [],
    owner: space.owner,
  };
}
const passesDisabled = (space: OwnerSpace) => ({
  v: 1,
  enabled: false,
  sales: null,
  purchasable: false,
  products: null,
  binding: null,
  passes: [],
  owner: space.owner,
});

type Route = (init: RequestInit) => Response | Promise<Response>;
const auth = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;
let unexpected: string[] = [];

/** Routes on the URL; a request no route answers is recorded and fails the test. */
function stubFetch(routes: {
  owner?: Route;
  passes?: Route;
  trial?: Route;
  clubs?: Route;
  connect?: Route;
}): ReturnType<typeof vi.fn> {
  const fetcher = vi.fn((url: string, init: RequestInit) => {
    const route = url.endsWith('/managed/owner')
      ? routes.owner
      : url.endsWith('/managed/passes')
        ? routes.passes
        : url.endsWith('/managed/trial')
          ? routes.trial
          : url.endsWith('/managed/clubs')
            ? routes.clubs
            : url.endsWith('/connect')
              ? routes.connect
              : undefined;
    if (!route) {
      unexpected.push(url);
      return Promise.reject(new TypeError('unexpected request'));
    }
    return Promise.resolve().then(() => route(init));
  });
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
/** Each call waits until the test answers it with `answer`. */
function held() {
  const waiting: ((response: Response | Promise<Response>) => void)[] = [];
  return {
    route: () => new Promise<Response>((resolve) => waiting.push(resolve)),
    answer: (response: Response | Promise<Response>, index = waiting.length - 1) =>
      waiting[index]!(response),
    get count() {
      return waiting.length;
    },
  };
}
/** The answers in order, one per call. */
function seq(...routes: Route[]): Route {
  let next = 0;
  return (init) => {
    const route = routes[next++];
    if (!route) throw new Error('no more answers');
    return route(init);
  };
}

const paths = (fetcher: ReturnType<typeof vi.fn>) =>
  fetcher.mock.calls.map(([url, init]) => `${(init as RequestInit).method} ${String(url)}`);
const passesCalls = (fetcher: ReturnType<typeof vi.fn>) =>
  fetcher.mock.calls.filter(([url]) => String(url).endsWith('/managed/passes'));
/** Lets the replies already given, their bodies and the storage writes land. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const lines = () => ({
  web: screen.queryByText(WEB_NOTE) !== null,
  ended: screen.queryByText(SALES_ENDED) !== null,
});

function asPreview() {
  vi.stubEnv('MODE', 'production');
  platform.native = false;
}
function asNative() {
  vi.stubEnv('MODE', 'production');
  platform.native = true;
}

function renderOwner({ strict = false } = {}) {
  const handlers = {
    onBack: vi.fn(),
    onOpen: vi.fn().mockResolvedValue(undefined),
    onRecords: vi.fn(),
    onOwnerSaved: vi.fn(),
  };
  const tree = (
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <ManagedScreen origin={ORIGIN} {...handlers} />
    </SettingsProvider>
  );
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...view, ...handlers };
}
/** The device copy as an earlier visit left it, with the benefit verified. */
async function saveCopy(space: OwnerSpace, token = KEY) {
  await saveManagedOwner({ origin: ORIGIN, ownerToken: token });
  await saveVerifiedManagedOwner({ origin: ORIGIN, ownerToken: token }, space.benefits.adRemoval);
}
/** Only the loaded card has a date line. */
const card = () => screen.findByText(/^(End date: |No time limit$|Your plan’s term )/);

/** Opens the screen with a saved key and waits until the one pass read has landed. */
async function open(space: OwnerSpace, passes: Route) {
  await saveCopy(space);
  const fetcher = stubFetch({ owner: () => reply(space), passes });
  const view = renderOwner();
  await card();
  await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
  await settle();
  return { ...view, fetcher };
}

type RecoverEnding = { kind: string; [field: string]: unknown };
/**
 * Gives the fake native code "Check earlier purchases" and a recover mark the test
 * drives, as the flow raises and ends it: the press raises it synchronously with a
 * notify, `end` takes it down and records the ending (an unknown version is noted for
 * the origin first), `raise` is a recover another screen of this launch started.
 */
function recovers() {
  type Mark = {
    id: number;
    kind: 'recover';
    phase: 'recovering';
    outcomeUnknown: false;
    unknownAt: null;
  };
  let mark: Mark | null = null;
  let ended: { flightId: number; seq: number; stop: RecoverEnding } | null = null;
  // The promise each press got: it settles with the ending, after the listeners heard it.
  let pending: ((stop: RecoverEnding) => void)[] = [];
  let ids = 0;
  let seqs = 0;
  const refused = new Set<string>();
  const notify = () => native.listeners.forEach((l) => l());
  const up = () => {
    mark = {
      id: ++ids,
      kind: 'recover',
      phase: 'recovering',
      outcomeUnknown: false,
      unknownAt: null,
    };
  };
  native.fake.currentFlight.mockImplementation(() => mark);
  native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
    native.listeners.add(listener);
    return () => native.listeners.delete(listener);
  });
  const recoverFromStore = vi.fn(
    (_input: {
      origin: string;
      excludeBinding: string | null;
      replaceConfirmed: boolean;
      resume: boolean;
    }) => {
      if (mark) return null;
      up();
      notify();
      return new Promise<RecoverEnding>((resolve) => pending.push(resolve));
    },
  );
  Object.assign(native.fake, {
    recoverFromStore,
    lastRecoverOutcome: vi.fn(() => ended),
    versionRefused: vi.fn((origin: string) => refused.has(origin)),
  });
  return {
    recoverFromStore,
    raise() {
      up();
      act(() => notify());
    },
    end(stop: RecoverEnding) {
      const flightId = mark!.id;
      if (stop.kind === 'unsupported') refused.add(ORIGIN);
      mark = null;
      ended = { flightId, seq: ++seqs, stop };
      act(() => notify());
      const settling = pending;
      pending = [];
      settling.forEach((resolve) => resolve(stop));
    },
  };
}
/** Holds the screen's read of the stored key until `release` is called. */
function holdLoad() {
  let release!: () => void;
  storage.holdLoad = { reached: false, release: new Promise((r) => (release = r)) };
  return {
    reached: () => storage.holdLoad?.reached === true,
    release: () => {
      storage.holdLoad = null;
      release();
    },
  };
}

/** Holds the clear of a refused key's copy until `release` is called. */
function holdClear() {
  let release!: () => void;
  storage.holdClear = { reached: false, release: new Promise((r) => (release = r)) };
  return {
    reached: () => storage.holdClear?.reached === true,
    release: () => {
      storage.holdClear = null;
      release();
    },
  };
}

beforeEach(() => {
  native.reset();
  localStorage.clear();
  unexpected = [];
  updates.watching = false;
  updates.log = [];
  platform.native = true;
  storage.failClear = false;
  storage.holdSave = null;
  storage.holdVerified = null;
  storage.holdLoad = null;
  storage.holdClear = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  expect(unexpected).toEqual([]);
});

describe('the Web build', () => {
  it('does not read sales or show pass guidance with an existing key', async () => {
    vi.stubEnv('MODE', 'web');
    platform.native = true;
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await card();
    await settle();
    expect(passesCalls(fetcher)).toHaveLength(0);
    expect(lines()).toEqual({ web: false, ended: false });
  });
});

describe('an app preview without a native store', () => {
  beforeEach(asPreview);

  // [case, owner, passes answer, Web guidance shown, sales-ended shown]
  it.each<[string, () => OwnerSpace, (space: OwnerSpace) => Response, boolean, boolean]>([
    ['a Trial the app would sell to', () => TRIAL, (s) => reply(passesBody(s)), true, false],
    [
      'a Basic with 300 days left, not purchasable now',
      () => ownerSpace('basic', at(300 * DAY), 'active', 1),
      (s) => reply(passesBody(s, { purchasable: false })),
      false,
      false,
    ],
    [
      'an expired Basic the app would sell to',
      () => ownerSpace('basic', at(-100 * DAY), 'expired', 1),
      (s) => reply(passesBody(s)),
      true,
      false,
    ],
    [
      'sales ended',
      () => ownerSpace('basic', at(300 * DAY), 'active', 1),
      (s) => reply(passesBody(s, { sales: 'ended', purchasable: false })),
      false,
      true,
    ],
    [
      'a service without passes (enabled false)',
      () => TRIAL,
      (s) => reply(passesDisabled(s)),
      false,
      false,
    ],
    [
      'a service without the route (404 not_found)',
      () => TRIAL,
      () => failure('not_found', 404),
      false,
      false,
    ],
    [
      'passes switched off (404 passes_disabled)',
      () => TRIAL,
      () => failure('passes_disabled', 404),
      false,
      false,
    ],
  ])('%s', async (_case, space, passes, web, ended) => {
    const owner = space();
    await open(owner, () => passes(owner));
    expect(lines()).toEqual({ web, ended });
  });

  it('no Check anywhere, also on a key-less screen', async () => {
    // Even a native module that could recover is never asked in the Web build.
    const { recoverFromStore } = recovers();
    const check = () => screen.queryByRole('button', { name: catalogs.en.clubPassCheck });
    const fetcher = stubFetch({});
    const keyLess = renderOwner();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Get started for free' })).not.toBeDisabled(),
    );
    await settle();
    expect(check()).toBeNull();
    expect(screen.queryByText(catalogs.en.clubPassRestoreNote)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    keyLess.unmount();

    await saveCopy(TRIAL);
    stubFetch({ owner: () => failure('unauthorized', 401) });
    const refused = renderOwner();
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    await settle();
    expect(check()).toBeNull();
    refused.unmount();

    // A space with no club whose pass state the app would offer the check for.
    await open(TRIAL, () => reply(passesBody(TRIAL)));
    expect(lines()).toEqual({ web: true, ended: false });
    expect(check()).toBeNull();
    expect(recoverFromStore).not.toHaveBeenCalled();
  });
});

describe('the native app build', () => {
  beforeEach(asNative);

  it('shows no Web guidance when the app would sell the pass', async () => {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    await open(TRIAL, () => reply(passesBody(TRIAL)));
    expect(lines()).toEqual({ web: false, ended: false });
    expect(await screen.findByRole('button', { name: 'Buy for $9.99' })).toBeEnabled();
  });
  it('tells that sales ended', async () => {
    await open(TRIAL, () => reply(passesBody(TRIAL, { sales: 'ended', purchasable: false })));
    expect(lines()).toEqual({ web: false, ended: true });
  });
});

/** Waits for the screen to keep a failed pass read (the setter given `read.kind` 'failed'). */
const keptFailure = () =>
  waitFor(() =>
    expect(
      updates.log.some(
        (value) =>
          typeof value === 'object' &&
          value !== null &&
          (value as { read?: { kind?: string } }).read?.kind === 'failed',
      ),
    ).toBe(true),
  );

// A reply the screen can read for the case "sales open, purchasable" if it were valid,
// so a failure that leaked through would show the Web line.
const valid = passesBody(TRIAL);
const failures: [string, Route][] = [
  ['500', () => failure('internal_error', 500)],
  ['429', () => failure('rate_limited', 429)],
  [
    'no network',
    () => {
      throw new TypeError('offline');
    },
  ],
  ['an unsupported server', () => reply(valid, 200, '2')],
  ['an answer of an unknown version', () => reply({ ...valid, v: 2 })],
  ['a malformed body', () => reply({ ...valid, binding: 'not-a-binding' })],
];

/** Opens with a held pass read and answers it with `passes`; returns once the failure is kept. */
async function failRead(passes: Route) {
  await saveCopy(TRIAL);
  const answer = held();
  const fetcher = stubFetch({ owner: () => reply(TRIAL), passes: answer.route });
  renderOwner();
  await card();
  await waitFor(() => expect(answer.count).toBe(1));
  await settle();
  updates.watching = true;
  answer.answer(Promise.resolve().then(() => passes({})));
  await keptFailure();
  updates.watching = false;
  await settle();
  return { fetcher, answer };
}

describe('a pass read that fails shows nothing in the app preview', () => {
  beforeEach(asPreview);

  it.each(failures)('%s', async (_case, passes) => {
    const { fetcher } = await failRead(passes);
    expect(lines()).toEqual({ web: false, ended: false });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: catalogs.en.clubPassRetry })).toBeNull();
    // Never retried by itself.
    await settle();
    expect(passesCalls(fetcher)).toHaveLength(1);
  });
});

describe('a pass read that fails in the app build', () => {
  beforeEach(asNative);

  // [case, the line shown]
  const lineOf: Record<string, string> = {
    '500': catalogs.en.clubErr_generic,
    '429': catalogs.en.clubErr_rate_limited,
    'no network': catalogs.en.clubErr_unreachable,
    'an unsupported server': catalogs.en.clubVersionMismatch,
    'an answer of an unknown version': catalogs.en.clubErr_generic,
    'a malformed body': catalogs.en.clubErr_generic,
  };

  it.each(failures)('%s: tells it, and reads again only when asked', async (name, passes) => {
    const { fetcher, answer } = await failRead(passes);
    expect(lines()).toEqual({ web: false, ended: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(lineOf[name]!);
    const retry = screen.queryByRole('button', { name: catalogs.en.clubPassRetry });
    // Never retried by itself.
    await settle();
    expect(passesCalls(fetcher)).toHaveLength(1);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    if (name === 'an unsupported server') {
      // A newer server: reading again would not help, so nothing is offered.
      expect(retry).toBeNull();
      return;
    }
    expect(retry).not.toBeNull();
    await userEvent.setup().click(retry!);
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    // One request, the pass state only; while it runs, the failure and its Retry are gone.
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `GET ${API}/managed/passes`,
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: catalogs.en.clubPassRetry })).toBeNull();
    answer.answer(reply(passesBody(TRIAL)), 1);
    await waitFor(() => expect(native.fake.syncOnOpen).toHaveBeenCalledOnce());
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(passesCalls(fetcher)).toHaveLength(2);
  });
});

describe('the app build applies what a send answers', () => {
  beforeEach(asNative);

  it('a refused key while a purchase was applied: the key form, with the purchase kept', async () => {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    let flight: { id: number; kind: 'purchase'; phase: string; outcomeUnknown: boolean } | null =
      null;
    let outcome: unknown = null;
    native.fake.currentFlight.mockImplementation(() => flight);
    native.fake.lastFlightOutcome.mockImplementation(() => outcome);
    native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
      native.listeners.add(listener);
      return () => native.listeners.delete(listener);
    });
    native.fake.prepareAndBuy.mockImplementation(() => {
      flight = { id: 1, kind: 'purchase', phase: 'applying', outcomeUnknown: false };
      native.listeners.forEach((l) => l());
      return new Promise(() => undefined);
    });
    const { fetcher, onOwnerSaved } = await open(TRIAL, () => reply(passesBody(TRIAL)));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buy for $9.99' }));
    await user.click(await screen.findByRole('button', { name: 'Buy for $9.99' }));
    expect(native.fake.prepareAndBuy).toHaveBeenCalledOnce();
    // The purchase's status line takes the card's place.
    expect(await screen.findByText(catalogs.en.clubLoading)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('button', { name: 'Buy for $9.99' })).toBeNull();
    const told = onOwnerSaved.mock.calls.length;
    act(() => {
      flight = null;
      outcome = {
        flightId: 1,
        seq: 1,
        late: false,
        credential: { origin: ORIGIN, ownerToken: KEY },
        result: { kind: 'unauthorized', saved: true, refresh: false, space: null },
      };
      native.listeners.forEach((l) => l());
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    expect(screen.getByText(catalogs.en.clubPassSaved)).toBeInTheDocument();
    expect(screen.getByLabelText('Owner key')).toHaveValue('');
    await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
    expect(onOwnerSaved).toHaveBeenCalledTimes(told + 1);
    await settle();
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
  });

  it('an answer that owes a re-read without a body reads the owner and the pass state once', async () => {
    native.fake.syncOnOpen.mockImplementationOnce((i: { credential: unknown }) =>
      Promise.resolve({
        credential: i.credential,
        result: { kind: 'done', refresh: true, space: null },
      }),
    );
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    await settle();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    // The token was synced once on this mount: the fresh state is not sent again.
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });
});

describe('the purchase-kept note above the key form', () => {
  beforeEach(asNative);

  /** Opens with a priced pass, buys, and has the purchase's send refuse the key. */
  async function refusedWhileBuying(saved: boolean, owner: Route = () => reply(TRIAL)) {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    let flight: { id: number; kind: 'purchase'; phase: string; outcomeUnknown: boolean } | null =
      null;
    let outcome: unknown = null;
    native.fake.currentFlight.mockImplementation(() => flight);
    native.fake.lastFlightOutcome.mockImplementation(() => outcome);
    native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
      native.listeners.add(listener);
      return () => native.listeners.delete(listener);
    });
    native.fake.prepareAndBuy.mockImplementation(() => {
      flight = { id: 1, kind: 'purchase', phase: 'applying', outcomeUnknown: false };
      native.listeners.forEach((l) => l());
      return new Promise(() => undefined);
    });
    await saveCopy(TRIAL);
    const fetcher = stubFetch({ owner, passes: () => reply(passesBody(TRIAL)) });
    renderOwner();
    await card();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buy for $9.99' }));
    await user.click(await screen.findByRole('button', { name: 'Buy for $9.99' }));
    act(() => {
      flight = null;
      outcome = {
        flightId: 1,
        seq: 1,
        late: false,
        credential: { origin: ORIGIN, ownerToken: KEY },
        result: { kind: 'unauthorized', saved, refresh: false, space: null },
      };
      native.listeners.forEach((l) => l());
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    expect(screen.getByLabelText('Owner key')).toHaveValue('');
    /** One more refusal of the same purchase's key, as a later send can bring. */
    const refuseAgain = (keptNow: boolean) =>
      act(() => {
        outcome = {
          flightId: 1,
          seq: 2,
          late: false,
          credential: { origin: ORIGIN, ownerToken: KEY },
          result: { kind: 'unauthorized', saved: keptNow, refresh: false, space: null },
        };
        native.listeners.forEach((l) => l());
      });
    return { fetcher, user, refuseAgain };
  }

  it('a later refusal that kept nothing does not take it away', async () => {
    const { refuseAgain } = await refusedWhileBuying(true);
    expect(screen.getByText(catalogs.en.clubPassSaved)).toBeInTheDocument();
    refuseAgain(false);
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(KEY_INVALID);
    expect(screen.getByText(catalogs.en.clubPassSaved)).toBeInTheDocument();
  });

  it('shows only when the flow kept a purchase', async () => {
    await refusedWhileBuying(false);
    await settle();
    expect(screen.queryByText(catalogs.en.clubPassSaved)).toBeNull();
  });

  it('goes away once the owner tries another key', async () => {
    const { user } = await refusedWhileBuying(true, (init) =>
      auth(init) === `Bearer ${NEW_KEY}` ? failure('unauthorized', 401) : reply(TRIAL),
    );
    expect(screen.getByText(catalogs.en.clubPassSaved)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Owner key'), { target: { value: NEW_KEY } });
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await settle();
    expect(screen.getByLabelText('Owner key')).toBeInTheDocument();
    expect(screen.queryByText(catalogs.en.clubPassSaved)).toBeNull();
  });
});

describe('the Buy row follows the plan', () => {
  beforeEach(asNative);

  const fill = (text: string) => text.replace('{months}', '12');
  // [case, owner, the pass title shown, the 'adds' line shown]
  it.each<[string, () => OwnerSpace, boolean, boolean]>([
    ['a Trial sees the pass title', () => TRIAL, true, false],
    [
      'an active Basic is told the pass adds 12 months',
      () => ownerSpace('basic', at(300 * DAY), 'active', 1),
      false,
      true,
    ],
    [
      'a lapsed Basic is not told the pass adds 12 months',
      () => ownerSpace('basic', at(-100 * DAY), 'expired', 1),
      false,
      false,
    ],
  ])('%s', async (_case, space, title, adds) => {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    const owner = space();
    await open(owner, () => reply(passesBody(owner)));
    expect(await screen.findByRole('button', { name: 'Buy for $9.99' })).toBeEnabled();
    expect(screen.queryByText(fill(catalogs.en.clubPassTitle)) !== null).toBe(title);
    expect(screen.queryByText(fill(catalogs.en.clubPassAdds)) !== null).toBe(adds);
  });
});

describe('a send’s answer reaches the owner card', () => {
  beforeEach(asNative);

  it('an owner body from a send is saved and shown', async () => {
    const basic = ownerSpace('basic', at(300 * DAY), 'active', 1);
    native.fake.syncOnOpen.mockImplementationOnce((i: { credential: unknown }) =>
      Promise.resolve({
        credential: i.credential,
        result: { kind: 'done', refresh: false, space: basic },
      }),
    );
    await open(TRIAL, () => reply(passesBody(TRIAL)));
    expect(await screen.findByText(/^End date: /)).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    await waitFor(async () =>
      expect((await loadManagedOwner())?.adRemoval).toMatchObject({ memberCount: 3 }),
    );
  });
});

/** A flight mark the test drives; the section sees it through the listener. */
function flights() {
  let flight: { id: number; kind: 'purchase'; phase: string; outcomeUnknown: boolean } | null =
    null;
  let outcome: unknown = null;
  let ids = 0;
  let seqs = 0;
  native.fake.currentFlight.mockImplementation(() => flight);
  native.fake.lastFlightOutcome.mockImplementation(() => outcome);
  native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
    native.listeners.add(listener);
    return () => native.listeners.delete(listener);
  });
  const notify = () => act(() => native.listeners.forEach((l) => l()));
  return {
    /** Another screen's purchase of this key, already applying (`inAct` false: inside one). */
    raise(inAct = true) {
      flight = { id: ++ids, kind: 'purchase', phase: 'applying', outcomeUnknown: false };
      if (inAct) notify();
      else native.listeners.forEach((l) => l());
    },
    finish(result: { kind: string; refresh: boolean; space: OwnerSpace | null }) {
      flight = null;
      outcome = {
        flightId: ids,
        seq: ++seqs,
        late: false,
        credential: { origin: ORIGIN, ownerToken: KEY },
        result,
      };
      notify();
    },
  };
}

describe('an owner read never replaces a newer pass answer', () => {
  beforeEach(asNative);

  it('a Reload started before a purchase was applied, landing after it', async () => {
    const basic = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const mark = flights();
    const owner = held();
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: seq(() => reply(TRIAL), owner.route),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await screen.findByText('No time limit');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    mark.raise();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    mark.finish({ kind: 'done', refresh: true, space: basic });
    await screen.findByText(/^End date: /);
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    const applied = await loadManagedOwner();
    expect(applied?.adRemoval).toMatchObject({ memberCount: 3 });
    owner.answer(reply(TRIAL));
    await settle();
    await settle();
    expect(screen.getByText(/^End date: /)).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    expect(await loadManagedOwner()).toEqual(applied);
    // The pass state was read once after the purchase's answer, and not again.
    expect(passesCalls(fetcher)).toHaveLength(2);
  });
});

describe('only the newest pass read may change the screen', () => {
  beforeEach(asNative);

  it('an older read that fails after a newer one answered is not shown', async () => {
    const passes = held();
    await saveCopy(TRIAL);
    const fetcher = stubFetch({ owner: () => reply(TRIAL), passes: passes.route });
    renderOwner();
    await card();
    await waitFor(() => expect(passes.count).toBe(1));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(passes.count).toBe(2));
    passes.answer(reply(passesBody(TRIAL)), 1);
    await waitFor(() => expect(native.fake.syncOnOpen).toHaveBeenCalledOnce());
    await settle();
    passes.answer(failure('internal_error', 500), 0);
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(catalogs.en.clubErr_generic)).toBeNull();
    expect(passesCalls(fetcher)).toHaveLength(2);
  });
});

describe('an owed owner reload that does not happen', () => {
  beforeEach(asNative);

  it('the owner read fails: the pass state is read once more, the error line stays', async () => {
    native.fake.syncOnOpen.mockImplementationOnce((i: { credential: unknown }) =>
      Promise.resolve({
        credential: i.credential,
        result: { kind: 'done', refresh: true, space: null },
      }),
    );
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: seq(
        () => reply(TRIAL),
        () => failure('internal_error', 500),
      ),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    await settle();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    expect(screen.getByRole('alert')).toHaveTextContent(catalogs.en.clubErr_generic);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('another action is busy: the pass state is read once at once', async () => {
    const mark = flights();
    const owner = held();
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: seq(() => reply(TRIAL), owner.route),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    mark.raise();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    // An observed purchase ending done owes a fresh owner state, and brought no body.
    mark.finish({ kind: 'done', refresh: false, space: null });
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    expect(owner.count).toBe(1);
    expect(passesCalls(fetcher)).toHaveLength(2);
  });
});

describe('a 401 from the pass read', () => {
  it.each(['preview', 'native'] as const)(
    '%s: is a refused owner key, as on the owner read',
    async (build) => {
      if (build === 'preview') asPreview();
      else asNative();
      await saveCopy(TRIAL);
      const passes = held();
      const fetcher = stubFetch({ owner: () => reply(TRIAL), passes: passes.route });
      const view = renderOwner();
      await card();
      await waitFor(() => expect(passes.count).toBe(1));
      await settle();
      // The owner read's own save has told ClubRoot already; the clear must tell it again.
      const before = view.onOwnerSaved.mock.calls.length;
      passes.answer(failure('unauthorized', 401));
      expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
      expect(screen.getByLabelText('Owner key')).toHaveValue('');
      expect(screen.queryByText('No time limit')).toBeNull();
      await waitFor(async () => expect((await loadManagedOwner())?.adRemoval).toBeUndefined());
      // The key stays for the key form to replace, as after a refused owner read.
      expect((await loadManagedOwner())?.ownerToken).toBe(KEY);
      expect(view.onOwnerSaved).toHaveBeenCalledTimes(before + 1);
      // The owner read was accepted first; the refusal came from the pass read, which is
      // never tried again.
      await settle();
      expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
    },
  );

  it('still offers the key form when clearing the copy fails', async () => {
    asPreview();
    await saveCopy(TRIAL);
    storage.failClear = true;
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => failure('unauthorized', 401),
    });
    const view = renderOwner();
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    expect(screen.getByLabelText('Owner key')).toHaveValue('');
    expect(screen.queryByText('No time limit')).toBeNull();
    await settle();
    // Nothing was written, so ClubRoot is told only of the owner read's save.
    expect(view.onOwnerSaved).toHaveBeenCalledOnce();
    expect(passesCalls(fetcher)).toHaveLength(1);
  });
});

describe('when the pass state is read', () => {
  beforeEach(asPreview);

  it('once on opening and once on the card’s Reload, with the owner key as the owner read sends it', async () => {
    const { fetcher } = await open(TRIAL, () => reply(passesBody(TRIAL)));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    const [ownerRead] = fetcher.mock.calls[0]!;
    expect(ownerRead).toBe(`${API}/managed/owner`);
    for (const [url, init] of fetcher.mock.calls) {
      // Only the official Managed origin, the key in the header and never in the URL.
      expect(String(url).startsWith(`${ORIGIN}/`)).toBe(true);
      expect(String(url)).not.toContain(KEY);
      expect(auth(init as RequestInit)).toBe(`Bearer ${KEY}`);
    }
  });

  it('once on opening in a development build, where StrictMode runs the mount effect twice', async () => {
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner({ strict: true });
    await screen.findByText(WEB_NOTE);
    await settle();
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
  });

  it('once after the Reload shown when the owner read failed', async () => {
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: seq(
        () => {
          throw new TypeError('offline');
        },
        () => reply(TRIAL),
      ),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    const user = userEvent.setup();
    await screen.findByText('Could not reach the Club');
    expect(passesCalls(fetcher)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await screen.findByText(WEB_NOTE);
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
  });

  it('once after entering the owner key', async () => {
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    const user = userEvent.setup();
    fireEvent.change(await screen.findByLabelText('Owner key'), { target: { value: KEY } });
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await screen.findByText(WEB_NOTE);
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
    expect(auth(passesCalls(fetcher)[0]![1] as RequestInit)).toBe(`Bearer ${KEY}`);
  });

  it('once after starting the free Trial', async () => {
    const fetcher = stubFetch({
      trial: () => reply(TRIAL, 201),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    const user = userEvent.setup();
    const start = await screen.findByRole('button', { name: 'Get started for free' });
    await waitFor(() => expect(start).not.toBeDisabled());
    await user.click(start);
    await screen.findByText(WEB_NOTE);
    expect(paths(fetcher)).toEqual([`POST ${API}/managed/trial`, `GET ${API}/managed/passes`]);
    const [trialCall, passesCall] = fetcher.mock.calls;
    expect(auth(passesCall![1] as RequestInit)).toBe(auth(trialCall![1] as RequestInit));
  });

  it('not after creating a Club: the screen leaves for the new Club at once', async () => {
    const basic = ownerSpace('basic', at(300 * DAY));
    let created = false;
    await saveCopy(basic);
    const fetcher = stubFetch({
      owner: () => reply(created ? ownerSpace('basic', at(300 * DAY), 'active', 1) : basic),
      passes: () => reply(passesBody(basic)),
      clubs: () => {
        created = true;
        return reply(
          {
            endpoint: `${ORIGIN}/clubs/c_0`,
            club: { id: 'c_0', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' },
            member: {
              id: 'm_one',
              nickname: 'Ken',
              role: 'owner',
              joinedAt: '2026-10-23T00:00:00.000Z',
            },
            memberToken: 'member-secret',
          },
          201,
        );
      },
    });
    const view = renderOwner();
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Create a Club' });
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await screen.findByText(WEB_NOTE);
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await user.click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    await settle();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `POST ${API}/managed/clubs`,
      `GET ${API}/managed/owner`,
    ]);
    // A re-read that reads no pass state keeps the line it has: the screen stays up when
    // opening the new Club fails.
    expect(screen.getByText(WEB_NOTE)).toBeInTheDocument();
  });

  it('never without a key, nor while a Trial signup is unfinished', async () => {
    const fetcher = stubFetch({});
    const first = renderOwner();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Get started for free' })).not.toBeDisabled(),
    );
    await settle();
    first.unmount();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'b'.repeat(64), pendingTrial: true });
    renderOwner();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continue setup' })).not.toBeDisabled(),
    );
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('an answer that is no longer the current one is dropped', () => {
  beforeEach(asPreview);

  /** Opens with KEY (its pass read held), then has KEY refused on Reload and opens NEW_KEY. */
  async function replaceKey() {
    const oldPasses = held();
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    // KEY: the space on opening, refused on Reload.
    const oldOwner = seq(
      () => reply(TRIAL),
      () => failure('unauthorized', 401),
    );
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? reply(newSpace) : oldOwner(init)),
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}` ? failure('not_found', 404) : oldPasses.route(),
    });
    const view = renderOwner();
    const user = userEvent.setup();
    await card();
    await waitFor(() => expect(oldPasses.count).toBe(1));
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    fireEvent.change(await screen.findByLabelText('Owner key'), { target: { value: NEW_KEY } });
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    return { oldPasses, view };
  }

  it('a line shown for the old key is not shown for the new key’s space', async () => {
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const newPasses = held();
    const oldOwner = seq(
      () => reply(TRIAL),
      () => failure('unauthorized', 401),
    );
    await saveCopy(TRIAL);
    stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? reply(newSpace) : oldOwner(init)),
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? newPasses.route()
          : reply(passesBody(TRIAL, { sales: 'ended', purchasable: false })),
    });
    renderOwner();
    const user = userEvent.setup();
    await screen.findByText(SALES_ENDED);
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    fireEvent.change(await screen.findByLabelText('Owner key'), { target: { value: NEW_KEY } });
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(newPasses.count).toBe(1));
    // The new key's read has not answered: its space shows no line, not the old key's.
    expect(lines()).toEqual({ web: false, ended: false });
    newPasses.answer(reply(passesBody(newSpace)));
    await screen.findByText(WEB_NOTE);
  });

  it('a late 401 for the same key, after a Reload saved the copy again, leaves the copy alone', async () => {
    const passes = held();
    await saveCopy(TRIAL);
    stubFetch({ owner: () => reply(TRIAL), passes: passes.route });
    const view = renderOwner();
    const user = userEvent.setup();
    await card();
    await waitFor(() => expect(passes.count).toBe(1));
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(passes.count).toBe(2));
    await settle();
    const before = await loadManagedOwner();
    expect(before?.adRemoval).toBeDefined();
    const told = view.onOwnerSaved.mock.calls.length;
    passes.answer(failure('unauthorized', 401), 0);
    await settle();
    expect(await loadManagedOwner()).toEqual(before);
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('No time limit')).toBeInTheDocument();
  });

  it('a failed read on Reload takes away the line the earlier read showed', async () => {
    const { fetcher } = await open(
      TRIAL,
      seq(
        () => reply(passesBody(TRIAL)),
        () => failure('internal_error', 500),
      ),
    );
    expect(lines()).toEqual({ web: true, ended: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    expect(lines()).toEqual({ web: false, ended: false });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a late pass answer for the old key, after a new key opened its space', async () => {
    const { oldPasses } = await replaceKey();
    oldPasses.answer(reply(passesBody(TRIAL, { sales: 'ended', purchasable: false })));
    await settle();
    expect(lines()).toEqual({ web: false, ended: false });
  });

  it('a late 401 for the old key leaves the new space and the new key’s copy alone', async () => {
    const { oldPasses, view } = await replaceKey();
    const before = await loadManagedOwner();
    expect(before?.ownerToken).toBe(NEW_KEY);
    expect(before?.adRemoval).toBeDefined();
    const told = view.onOwnerSaved.mock.calls.length;
    oldPasses.answer(failure('unauthorized', 401));
    await settle();
    // Nothing was written, so ClubRoot is not told of a change.
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    expect(screen.getByText('1 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await loadManagedOwner()).toEqual(before);
  });

  it('a pass answer that lands after Reload was pressed', async () => {
    const passes = held();
    const owner = held();
    await saveCopy(TRIAL);
    const fetcher = stubFetch({
      owner: seq(() => reply(TRIAL), owner.route),
      passes: passes.route,
    });
    renderOwner();
    const user = userEvent.setup();
    await card();
    await waitFor(() => expect(passes.count).toBe(1));
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    passes.answer(reply(passesBody(TRIAL, { sales: 'ended', purchasable: false })), 0);
    await settle();
    expect(lines()).toEqual({ web: false, ended: false });
    owner.answer(reply(TRIAL));
    await waitFor(() => expect(passes.count).toBe(2));
    passes.answer(reply(passesDisabled(TRIAL)), 1);
    await settle();
    expect(lines()).toEqual({ web: false, ended: false });
    expect(passesCalls(fetcher)).toHaveLength(2);
  });

  it.each<[string, () => Response]>([
    ['a pass answer', () => reply(passesBody(TRIAL, { sales: 'ended', purchasable: false }))],
    ['a 401', () => failure('unauthorized', 401)],
  ])('%s after the screen unmounted changes no state', async (_case, answer) => {
    const errors = vi.spyOn(console, 'error');
    const passes = held();
    await saveCopy(TRIAL);
    stubFetch({ owner: () => reply(TRIAL), passes: passes.route });
    const view = renderOwner();
    await card();
    await waitFor(() => expect(passes.count).toBe(1));
    await settle();
    view.unmount();
    updates.watching = true;
    passes.answer(answer());
    await settle();
    expect(updates.log).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('a new key or a new Trial is not disturbed by the old key', () => {
  beforeEach(asPreview);

  it('an old key’s late 401 while a new key is being connected shows no refusal', async () => {
    const owned = ownerSpace('trial', null, 'active', 1);
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const oldPasses = held();
    const newOwner = held();
    await saveCopy(owned);
    stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : reply(owned)),
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}` ? failure('not_found', 404) : oldPasses.route(),
      // Opening the Club refuses the old key while its pass read is still in flight.
      connect: () => failure('unauthorized', 401),
    });
    renderOwner();
    const user = userEvent.setup();
    await card();
    await waitFor(() => expect(oldPasses.count).toBe(1));
    await user.click(screen.getByRole('button', { name: /^Club 0/ }));
    fireEvent.change(await screen.findByLabelText('Owner key'), { target: { value: NEW_KEY } });
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await waitFor(() => expect(newOwner.count).toBe(1));
    oldPasses.answer(failure('unauthorized', 401));
    await settle();
    // The new key's owner read is still in flight: no refusal for it.
    expect(screen.queryByRole('alert')).toBeNull();
    newOwner.answer(reply(newSpace));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect((await loadManagedOwner())?.ownerToken).toBe(NEW_KEY);
  });

  it('ClubRoot is told once the entered key is saved, even when the screen has gone meanwhile', async () => {
    stubFetch({ owner: () => reply(TRIAL) });
    let release!: () => void;
    const hold = {
      reached: false,
      release: new Promise<void>((resolve) => {
        release = resolve;
      }),
    };
    const view = renderOwner();
    const user = userEvent.setup();
    fireEvent.change(await screen.findByLabelText('Owner key'), { target: { value: KEY } });
    storage.holdSave = hold;
    await user.click(screen.getByRole('button', { name: 'Open owner space' }));
    await waitFor(() => expect(hold.reached).toBe(true));
    view.unmount();
    release();
    await settle();
    expect((await loadManagedOwner())?.ownerToken).toBe(KEY);
    expect(view.onOwnerSaved).toHaveBeenCalledOnce();
  });

  it('ClubRoot is told of the pending Trial copy even when the signup then fails', async () => {
    stubFetch({ trial: () => Promise.reject(new TypeError('offline')) });
    const view = renderOwner();
    const user = userEvent.setup();
    const start = await screen.findByRole('button', { name: 'Get started for free' });
    await waitFor(() => expect(start).not.toBeDisabled());
    await user.click(start);
    await screen.findByRole('alert');
    await settle();
    expect((await loadManagedOwner())?.pendingTrial).toBe(true);
    expect(view.onOwnerSaved).toHaveBeenCalledOnce();
  });
});

describe('the card and the line come from the same answer', () => {
  beforeEach(asPreview);

  it('a Reload’s new card does not keep the earlier read’s line while its own read is in flight', async () => {
    const later = held();
    const { fetcher } = await open(
      TRIAL,
      seq(() => reply(passesBody(TRIAL)), later.route),
    );
    expect(lines()).toEqual({ web: true, ended: false });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    expect(lines()).toEqual({ web: false, ended: false });
    later.answer(reply(passesBody(TRIAL)));
    await screen.findByText(WEB_NOTE);
  });
});

describe('a development build', () => {
  beforeEach(asPreview);

  it('keeps saying Loading while the second mount run’s owner read is in flight', async () => {
    await saveCopy(TRIAL);
    const owner = held();
    stubFetch({ owner: owner.route, passes: () => reply(passesBody(TRIAL)) });
    renderOwner({ strict: true });
    await waitFor(() => expect(owner.count).toBe(1));
    await settle();
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    owner.answer(reply(TRIAL));
    await card();
    expect(screen.queryByText('Loading…')).toBeNull();
  });
});

describe('an owner answer from a send and the pass reads around it', () => {
  beforeEach(asNative);

  const BUY = { name: 'Buy for $9.99' };
  const basic = () => ownerSpace('basic', at(300 * DAY), 'active', 1);
  /** Holds every verified save of the copy until `release` is called. */
  function holdVerified() {
    let release!: () => void;
    storage.holdVerified = { reached: false, release: new Promise((r) => (release = r)) };
    return {
      reached: () => storage.holdVerified?.reached === true,
      release: () => {
        storage.holdVerified = null;
        release();
      },
    };
  }
  /** Opens with a priced pass; every owner read after the first and every pass read is held. */
  async function openHeld(space: OwnerSpace = TRIAL) {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    const mark = flights();
    const owner = held();
    const passes = held();
    await saveCopy(space);
    const fetcher = stubFetch({
      owner: seq(() => reply(space), owner.route, owner.route),
      passes: passes.route,
    });
    const view = renderOwner();
    await card();
    await waitFor(() => expect(passes.count).toBe(1));
    passes.answer(reply(passesBody(space)), 0);
    await screen.findByRole('button', BUY);
    return { mark, owner, passes, fetcher, view, user: userEvent.setup() };
  }

  it('one that reads the pass state drops an older pass read landing during its save', async () => {
    const { mark, owner, passes, user } = await openHeld();
    mark.raise();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    owner.answer(reply(TRIAL));
    // The Reload's own pass read, still in flight.
    await waitFor(() => expect(passes.count).toBe(2));
    const save = holdVerified();
    mark.finish({ kind: 'done', refresh: true, space: basic() });
    await waitFor(() => expect(save.reached()).toBe(true));
    passes.answer(reply(passesBody(TRIAL)), 1);
    await settle();
    expect(screen.queryByRole('button', BUY)).toBeNull();
    save.release();
    await waitFor(() => expect(passes.count).toBe(3));
    passes.answer(reply(passesBody(basic())), 2);
    expect(await screen.findByRole('button', BUY)).toBeEnabled();
  });

  it('one that reads no pass state leaves a pass read in flight alone', async () => {
    const { mark, owner, passes, user } = await openHeld();
    native.fake.prepareAndBuy.mockImplementation(() => {
      mark.raise(false);
      return new Promise(() => undefined);
    });
    await user.click(screen.getByRole('button', BUY));
    await user.click(screen.getByRole('button', BUY));
    expect(native.fake.prepareAndBuy).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    owner.answer(reply(TRIAL));
    await waitFor(() => expect(passes.count).toBe(2));
    // The own purchase, done without a refresh: its body owes no pass read.
    mark.finish({ kind: 'done', refresh: false, space: basic() });
    await screen.findByText(/^End date: /);
    await settle();
    passes.answer(reply(passesBody(basic())), 1);
    expect(await screen.findByRole('button', BUY)).toBeEnabled();
    expect(passes.count).toBe(2);
  });

  it('an owner read set aside by it resolves as accepted: no fallback pass read', async () => {
    const { mark, owner, passes } = await openHeld();
    // An observed purchase done without a body: the owner is reloaded.
    mark.raise();
    mark.finish({ kind: 'done', refresh: true, space: null });
    await waitFor(() => expect(owner.count).toBe(1));
    // A second one with a body, accepted while that reload is in flight.
    mark.raise();
    mark.finish({ kind: 'done', refresh: true, space: basic() });
    await waitFor(() => expect(passes.count).toBe(2));
    owner.answer(reply(TRIAL));
    await settle();
    await settle();
    expect(passes.count).toBe(2);
    passes.answer(reply(passesBody(basic())), 1);
    await settle();
    expect(passes.count).toBe(2);
    expect(screen.getByText(/^End date: /)).toBeInTheDocument();
  });

  it('an owner read set aside by one that read no pass state reads it once itself', async () => {
    const { mark, owner, passes } = await openHeld();
    mark.raise();
    mark.finish({ kind: 'done', refresh: true, space: null });
    await waitFor(() => expect(owner.count).toBe(1));
    // Observed but not done: its body owes no pass read.
    mark.raise();
    mark.finish({ kind: 'notApplied', refresh: false, space: basic() });
    await screen.findByText(/^End date: /);
    await settle();
    expect(passes.count).toBe(1);
    owner.answer(reply(TRIAL));
    await waitFor(() => expect(passes.count).toBe(2));
    await settle();
    expect(passes.count).toBe(2);
    expect(screen.getByText(/^End date: /)).toBeInTheDocument();
  });

  it('an owner read set aside after the screen closed starts no pass read', async () => {
    const { mark, owner, passes, fetcher, view } = await openHeld();
    mark.raise();
    mark.finish({ kind: 'done', refresh: true, space: null });
    await waitFor(() => expect(owner.count).toBe(1));
    mark.raise();
    mark.finish({ kind: 'notApplied', refresh: false, space: basic() });
    await screen.findByText(/^End date: /);
    await settle();
    view.unmount();
    owner.answer(reply(TRIAL));
    await settle();
    await settle();
    expect(passes.count).toBe(1);
    expect(passesCalls(fetcher)).toHaveLength(1);
  });

  it('the re-read after creating a Club, set aside, reads no pass state', async () => {
    const space = ownerSpace('basic', at(300 * DAY));
    const { mark, owner, passes, view } = await openHeld(space);
    const created = {
      endpoint: `${ORIGIN}/clubs/c_0`,
      club: { id: 'c_0', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' },
      member: { id: 'm_one', nickname: 'Ken', role: 'owner', joinedAt: '2026-10-23T00:00:00.000Z' },
      memberToken: 'member-secret',
    };
    const fetch = globalThis.fetch as ReturnType<typeof vi.fn>;
    const routed = fetch.getMockImplementation() as (
      url: string,
      init: RequestInit,
    ) => Promise<Response>;
    fetch.mockImplementation((url: string, init: RequestInit) =>
      String(url).endsWith('/managed/clubs')
        ? Promise.resolve(reply(created, 201))
        : routed(url, init),
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(owner.count).toBe(1));
    mark.raise();
    mark.finish({ kind: 'notApplied', refresh: false, space: basic() });
    await screen.findByText(/^End date: /);
    await settle();
    owner.answer(reply(space));
    await waitFor(() => expect(view.onOpen).toHaveBeenCalledOnce());
    await settle();
    expect(passes.count).toBe(1);
  });

  it('counts from the moment it is handed in: an owner read landing during its save is set aside', async () => {
    const { mark, owner, passes, user } = await openHeld();
    mark.raise();
    await user.click(screen.getByRole('button', { name: 'Reload' }));
    await waitFor(() => expect(owner.count).toBe(1));
    const save = holdVerified();
    mark.finish({ kind: 'done', refresh: true, space: basic() });
    await waitFor(() => expect(save.reached()).toBe(true));
    owner.answer(reply(TRIAL));
    await settle();
    save.release();
    await settle();
    await settle();
    expect(await screen.findByText(/^End date: /)).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    await waitFor(() => expect(passes.count).toBe(2));
  });
});

describe('the earlier purchase check on the owner screen', () => {
  beforeEach(asNative);

  const en = catalogs.en;
  const CHECK = { name: en.clubPassCheck };
  const ISSUE = { name: en.clubPassRestoreAction };
  const SAVE = { name: 'Open owner space' };
  const TRIAL_START = { name: 'Get started for free' };
  /** Every line and button on the screen, in order. */
  const drawn = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('p, button, h2')).map((e) =>
      e.tagName === 'BUTTON' ? `[${e.textContent}]` : e.textContent,
    );
  /** `a` comes before `b` in the document. */
  const before = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  /** The key-less screen, loaded, with no request made. */
  async function keyLess() {
    const fetcher = stubFetch({});
    const view = renderOwner();
    await waitFor(() => expect(screen.getByRole('button', TRIAL_START)).not.toBeDisabled());
    await settle();
    return { ...view, fetcher };
  }
  /** Check, then Issue a new key: one recover starts. */
  async function press(user = userEvent.setup()) {
    await user.click(await screen.findByRole('button', CHECK));
    await user.click(screen.getByRole('button', ISSUE));
  }

  it('a key-less screen: Trial card, key form, then RestoreNote and Check', async () => {
    const mark = recovers();
    const { container, fetcher } = await keyLess();
    const check = await screen.findByRole('button', CHECK);
    expect(check).toBeEnabled();
    const shown = drawn(container);
    const at = (text: string) => shown.indexOf(text);
    expect(at(en.clubTrialPlan)).toBeGreaterThanOrEqual(0);
    expect(at(en.clubTrialPlan)).toBeLessThan(at('[Get started for free]'));
    expect(at('[Get started for free]')).toBeLessThan(at('[Open owner space]'));
    // The note and Check come last, right under the key form.
    expect(shown.slice(-4)).toEqual([
      en.clubOwnerKeyHelp,
      '[Open owner space]',
      en.clubPassRestoreNote,
      `[${en.clubPassCheck}]`,
    ]);
    expect(before(screen.getByLabelText('Owner key'), check)).toBe(true);
    // Nothing is read or sent until the action is pressed.
    expect(mark.recoverFromStore).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('a refused key: the confirmation carries RestoreReplace', async () => {
    const mark = recovers();
    await saveCopy(TRIAL);
    stubFetch({ owner: () => failure('unauthorized', 401) });
    renderOwner();
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', CHECK));
    const card = screen.getByRole('region', { name: en.clubPassRestoreConfirm });
    expect(card).toHaveTextContent(en.clubPassRestoreReplace);
    expect(document.activeElement).toBe(card);
    expect(mark.recoverFromStore).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', ISSUE));
    // The refused key's space is not shown, so no binding is handed to skip.
    expect(mark.recoverFromStore.mock.calls).toEqual([
      [{ origin: ORIGIN, excludeBinding: null, replaceConfirmed: true, resume: false }],
    ]);
  });

  it('an unfinished Trial whose key was not refused: no Check', async () => {
    const mark = recovers();
    const fetcher = stubFetch({});
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'b'.repeat(64), pendingTrial: true });
    renderOwner();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Continue setup' })).not.toBeDisabled(),
    );
    await settle();
    expect(screen.queryByRole('button', CHECK)).toBeNull();
    expect(screen.queryByText(en.clubPassRestoreNote)).toBeNull();
    expect(mark.recoverFromStore).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('a key-less screen while recovering: clubLoading below the key form; Trial and Save are disabled', async () => {
    const mark = recovers();
    await keyLess();
    // A key long enough to save: only the recover keeps Save waiting.
    fireEvent.change(screen.getByLabelText('Owner key'), { target: { value: NEW_KEY } });
    expect(screen.getByRole('button', SAVE)).toBeEnabled();
    await press();
    expect(mark.recoverFromStore).toHaveBeenCalledOnce();
    const loading = screen.getByRole('status');
    expect(loading).toHaveTextContent(en.clubLoading);
    expect(before(screen.getByRole('button', SAVE), loading)).toBe(true);
    expect(screen.getByRole('button', TRIAL_START)).toBeDisabled();
    expect(screen.getByRole('button', SAVE)).toBeDisabled();
    expect(screen.queryByRole('button', CHECK)).toBeNull();
    expect(screen.queryByRole('button', ISSUE)).toBeNull();
  });

  it("a space with no club while recovering: the section shows clubLoading; the card's Reload, the club rows and Create are disabled", async () => {
    native.fake.getPassPrice.mockResolvedValue('$9.99');
    const mark = recovers();
    const first = await open(TRIAL, () => reply(passesBody(TRIAL)));
    await screen.findByRole('button', { name: 'Buy for $9.99' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    expect(screen.getByRole('button', { name: 'Create a Club' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeEnabled();
    await press();
    expect(mark.recoverFromStore).toHaveBeenCalledOnce();
    // The space shown with a working key: its own binding is not sent again.
    expect(mark.recoverFromStore.mock.calls[0]![0]).toEqual({
      origin: ORIGIN,
      excludeBinding: passesBody(TRIAL).binding,
      replaceConfirmed: true,
      resume: false,
    });
    expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('button', { name: 'Buy for $9.99' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create a Club' })).toBeDisabled();
    first.unmount();

    // A space with a club, opened while the same recover still runs.
    const owned = ownerSpace('basic', at(300 * DAY), 'active', 1);
    await open(owned, () => reply(passesBody(owned)));
    expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', { name: /^Club 0/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Record book' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    expect(screen.getByRole('button', { name: 'Create a Club' })).toBeDisabled();
    expect(mark.recoverFromStore).toHaveBeenCalledOnce();
  });

  it('a key-less screen after notFound: the line, then RestoreNote and Check again', async () => {
    const mark = recovers();
    const { container } = await keyLess();
    const user = userEvent.setup();
    await press(user);
    mark.end({ kind: 'notFound' });
    expect(drawn(container).slice(-3)).toEqual([
      en.clubPassNotFound,
      en.clubPassRestoreNote,
      `[${en.clubPassCheck}]`,
    ]);
    expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();
    expect(screen.getByRole('button', SAVE)).toBeInTheDocument();
    expect(screen.getByRole('button', TRIAL_START)).toBeEnabled();
    // Pressing it again takes the line away and opens the confirmation.
    await user.click(screen.getByRole('button', CHECK));
    expect(document.activeElement).toBe(
      screen.getByRole('region', { name: en.clubPassRestoreConfirm }),
    );
    expect(screen.queryByText(en.clubPassNotFound)).toBeNull();
    expect(mark.recoverFromStore).toHaveBeenCalledOnce();
  });

  it('recovered: the screen switches to the new key before GET /owner, and Reload uses the new key when that read fails', async () => {
    const mark = recovers();
    const owner = held();
    const fetcher = stubFetch({
      owner: owner.route,
      passes: () => reply(passesBody(TRIAL)),
    });
    const view = renderOwner();
    await waitFor(() => expect(screen.getByRole('button', TRIAL_START)).not.toBeDisabled());
    await settle();
    await press();
    // The recover saved the new key before it ended.
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    const told = view.onOwnerSaved.mock.calls.length;
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(owner.count).toBe(1));
    expect(auth(fetcher.mock.calls[0]![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    // While that read runs the screen already holds the new key: no key form, no Check.
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('button', CHECK)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDisabled();
    // ClubRoot reads the copy again: the old key's benefit is gone from it.
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told + 1);
    owner.answer(Promise.reject(new TypeError('offline')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the Club');
    const reload = screen.getByRole('button', { name: 'Reload' });
    await waitFor(() => expect(reload).toBeEnabled());
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    await userEvent.setup().click(reload);
    await waitFor(() => expect(owner.count).toBe(2));
    expect(auth(fetcher.mock.calls[1]![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    owner.answer(reply(TRIAL));
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    for (const [, init] of fetcher.mock.calls) {
      expect(auth(init as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    }
    expect((await loadManagedOwner())?.ownerToken).toBe(NEW_KEY);
    expect(mark.recoverFromStore).toHaveBeenCalledOnce();
  });

  it('recovered on a screen whose stored key was refused: the key form goes at once, and Reload is offered for the new key when its first read fails', async () => {
    const mark = recovers();
    await saveCopy(TRIAL);
    const newOwner = held();
    const fetcher = stubFetch({
      owner: (init) =>
        auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : failure('unauthorized', 401),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    expect(await screen.findByRole('alert')).toHaveTextContent(KEY_INVALID);
    expect(screen.getByLabelText('Owner key')).toBeInTheDocument();
    await press();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(newOwner.count).toBe(1));
    // The refusal was the older key's: the new key is not offered the key form.
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    newOwner.answer(Promise.reject(new TypeError('offline')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the Club');
    const reload = screen.getByRole('button', { name: 'Reload' });
    await waitFor(() => expect(reload).toBeEnabled());
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    await userEvent.setup().click(reload);
    await waitFor(() => expect(newOwner.count).toBe(2));
    expect(auth(fetcher.mock.calls.at(-1)![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
  });

  it('recovered on a screen showing a space: the older key’s space leaves at once and stays away when the new key’s first read fails', async () => {
    const mark = recovers();
    const oldSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    await saveCopy(oldSpace);
    const newOwner = held();
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : reply(oldSpace)),
      passes: () => reply(passesBody(oldSpace)),
    });
    renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(screen.getByRole('button', { name: /^Club 0/ })).toBeInTheDocument();
    // Another screen's recover of this launch saves its new key and ends.
    mark.raise();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(newOwner.count).toBe(1));
    // The card and the Clubs belong to another key: none of them stays under the new one.
    expect(screen.queryByRole('button', { name: /^Club 0/ })).toBeNull();
    expect(screen.queryByText('1 of 3 Clubs · 50 members per Club')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Record book' })).toBeNull();
    newOwner.answer(Promise.reject(new TypeError('offline')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the Club');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reload' })).toBeEnabled());
    expect(screen.queryByRole('button', { name: /^Club 0/ })).toBeNull();
    expect(screen.queryByText('1 of 3 Clubs · 50 members per Club')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Record book' })).toBeNull();
  });

  it('recovered while the stored key is still being read on open: that read neither starts a second GET /owner nor ends the loading of the new key’s read', async () => {
    const mark = recovers();
    // Another screen's recover is up when this one opens.
    mark.raise();
    await saveCopy(TRIAL);
    const load = holdLoad();
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const newOwner = held();
    const fetcher = stubFetch({
      owner: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? newOwner.route()
          : Promise.reject(new Error('the old key is never read')),
      passes: () => reply(passesBody(newSpace)),
    });
    renderOwner();
    await waitFor(() => expect(load.reached()).toBe(true));
    // The recover saves its new key and ends before the screen has read its stored key.
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(newOwner.count).toBe(1));
    load.release();
    await settle();
    await settle();
    // The new key's read owns the screen: one request, and the screen still waits for it.
    expect(newOwner.count).toBe(1);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDisabled();
    expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
    newOwner.answer(reply(newSpace));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
    for (const [, init] of fetcher.mock.calls) {
      expect(auth(init as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    }
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a screen opened after the save and before the mark went down: recovered sends no second GET /owner', async () => {
    const mark = recovers();
    // Another screen's recover, still up, has saved its new key already.
    mark.raise();
    await saveCopy(TRIAL, NEW_KEY);
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    const view = renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
    const told = view.onOwnerSaved.mock.calls.length;
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await settle();
    await settle();
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
    expect(auth(fetcher.mock.calls[0]![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    expect(screen.getByText('No time limit')).toBeInTheDocument();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    expect(mark.recoverFromStore).not.toHaveBeenCalled();
  });

  it('reopened during a recover with the stored key read held back (native first): the restore’s limit ends it, the line shows, and nothing is sent on open', async () => {
    const mark = recovers();
    // Another screen's recover is up when this one opens.
    mark.raise();
    await saveCopy(TRIAL);
    const load = holdLoad();
    const fetcher = stubFetch({
      owner: () => reply(TRIAL),
      passes: () => reply(passesBody(TRIAL)),
    });
    renderOwner();
    await waitFor(() => expect(load.reached()).toBe(true));
    // The native code is in and listening before the screen knows its key.
    await waitFor(() => expect(native.fake.subscribeFlight).toHaveBeenCalled());
    await settle();
    expect(fetcher).not.toHaveBeenCalled();
    load.release();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
    // The restore's time limit ends the recover with the generic line.
    mark.end({ kind: 'temporary', code: 'internal_error' });
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubErr_generic);
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeInTheDocument();
    await settle();
    await settle();
    // The open send this screen held back for the recover stays held: a time limit's
    // ending never sends.
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^Buy for / })).toBeNull();
    expect(paths(fetcher)).toEqual([`GET ${API}/managed/owner`, `GET ${API}/managed/passes`]);
    expect(mark.recoverFromStore).not.toHaveBeenCalled();
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['401', () => failure('unauthorized', 401)],
    ['200', () => reply(TRIAL)],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ])(
    'reopened during a recover whose first owner read with the old key lands after the switch (%s): the new key’s space stays, not refused, no error',
    async (_case, oldAnswer) => {
      const mark = recovers();
      mark.raise();
      await saveCopy(TRIAL);
      const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
      const oldOwner = held();
      const fetcher = stubFetch({
        owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? reply(newSpace) : oldOwner.route()),
        passes: (init) =>
          auth(init) === `Bearer ${NEW_KEY}`
            ? reply(passesBody(newSpace))
            : Promise.reject(new Error('the old key’s pass state is never read')),
      });
      const view = renderOwner();
      await waitFor(() => expect(oldOwner.count).toBe(1));
      // The recover saved its new key, then its mark went down.
      await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
      mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
      await screen.findByText('1 of 3 Clubs · 50 members per Club');
      await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
      await settle();
      const saved = await loadManagedOwner();
      expect(saved?.ownerToken).toBe(NEW_KEY);
      const told = view.onOwnerSaved.mock.calls.length;
      oldOwner.answer(oldAnswer());
      await settle();
      await settle();
      expect(screen.getByText('1 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
      expect(screen.queryByLabelText('Owner key')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByText('No time limit')).toBeNull();
      // The old key's answer writes nothing and tells ClubRoot nothing.
      expect(await loadManagedOwner()).toEqual(saved);
      expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
      expect(paths(fetcher)).toEqual([
        `GET ${API}/managed/owner`,
        `GET ${API}/managed/owner`,
        `GET ${API}/managed/passes`,
      ]);
    },
  );

  it('reopened during a recover whose old key is refused, the switch landing while the refused copy is cleared: no key form, no alert, the new key’s read is used', async () => {
    const mark = recovers();
    mark.raise();
    await saveCopy(TRIAL);
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const oldOwner = held();
    const newOwner = held();
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : oldOwner.route()),
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? reply(passesBody(newSpace))
          : Promise.reject(new Error('the old key’s pass state is never read')),
    });
    const clear = holdClear();
    renderOwner();
    await waitFor(() => expect(oldOwner.count).toBe(1));
    // The server already replaced the old key: its read is refused, and the screen
    // starts clearing that key's copy.
    oldOwner.answer(failure('unauthorized', 401));
    await waitFor(() => expect(clear.reached()).toBe(true));
    // While that clear runs, the recover saves its new key and its mark goes down.
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(newOwner.count).toBe(1));
    clear.release();
    await settle();
    await settle();
    // The old key's refusal is not the new key's: the screen waits for the new read.
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    newOwner.answer(reply(newSpace));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    expect(auth(fetcher.mock.calls[1]![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    expect((await loadManagedOwner())?.ownerToken).toBe(NEW_KEY);
  });

  it('a send refuses the old key and the switch lands while the refused copy is cleared: no key form, no alert, the new key’s read is used', async () => {
    const mark = recovers();
    // The open send answers that the key the screen shows was refused.
    native.fake.syncOnOpen.mockImplementationOnce((i: { credential: unknown }) =>
      Promise.resolve({
        credential: i.credential,
        result: { kind: 'unauthorized', saved: false, refresh: false, space: null },
      }),
    );
    await saveCopy(TRIAL);
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const newOwner = held();
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : reply(TRIAL)),
      passes: (init) => reply(passesBody(auth(init) === `Bearer ${NEW_KEY}` ? newSpace : TRIAL)),
    });
    const clear = holdClear();
    renderOwner();
    await card();
    await waitFor(() => expect(clear.reached()).toBe(true));
    // While that clear runs, another screen's recover saves its new key and ends.
    mark.raise();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
    await waitFor(() => expect(newOwner.count).toBe(1));
    clear.release();
    await settle();
    await settle();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    newOwner.answer(reply(newSpace));
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(paths(fetcher)).toEqual([
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
      `GET ${API}/managed/owner`,
      `GET ${API}/managed/passes`,
    ]);
    expect(auth(fetcher.mock.calls[2]![1] as RequestInit)).toBe(`Bearer ${NEW_KEY}`);
    expect((await loadManagedOwner())?.ownerToken).toBe(NEW_KEY);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['401', () => failure('unauthorized', 401)],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ])(
    'a Reload of the old key still in flight when the switch lands, then failing (%s): the new key is read once, no alert, the screen waits only for that read',
    async (_case, oldAnswer) => {
      const mark = recovers();
      await saveCopy(TRIAL);
      const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
      const oldOwner = held();
      const newOwner = held();
      // The old key: the opening read answers, the Reload's read is held.
      const oldRoute = seq(() => reply(TRIAL), oldOwner.route);
      const fetcher = stubFetch({
        owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? newOwner.route() : oldRoute(init)),
        passes: (init) => reply(passesBody(auth(init) === `Bearer ${NEW_KEY}` ? newSpace : TRIAL)),
      });
      renderOwner();
      await card();
      await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
      await settle();
      // The card's Reload reads the old key; its answer is held.
      await userEvent.setup().click(screen.getByRole('button', { name: 'Reload' }));
      await waitFor(() => expect(oldOwner.count).toBe(1));
      // Another screen's recover saves its new key and ends while that read runs.
      mark.raise();
      await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
      mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
      await waitFor(() => expect(newOwner.count).toBe(1));
      // The old read fails now: it is not the screen's any more.
      oldOwner.answer(oldAnswer());
      await settle();
      await settle();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByLabelText('Owner key')).toBeNull();
      // Still waiting for the new key's read.
      expect(screen.getByText(en.clubLoading)).toHaveAttribute('role', 'status');
      newOwner.answer(reply(newSpace));
      await screen.findByText('1 of 3 Clubs · 50 members per Club');
      await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
      await settle();
      expect(screen.getByRole('button', { name: 'Reload' })).toBeEnabled();
      expect(screen.queryByText(en.clubLoading)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      const ownerAuths = fetcher.mock.calls
        .filter(([url]) => String(url).endsWith('/managed/owner'))
        .map(([, init]) => auth(init as RequestInit));
      expect(ownerAuths).toEqual([`Bearer ${KEY}`, `Bearer ${KEY}`, `Bearer ${NEW_KEY}`]);
    },
  );

  /** The owner reads sent so far, by the key each one carried. */
  const ownerAuths = (fetcher: ReturnType<typeof vi.fn>) =>
    fetcher.mock.calls
      .filter(([url]) => String(url).endsWith('/managed/owner'))
      .map(([, init]) => auth(init as RequestInit));
  /** Another screen's recover saves its new key and ends while this screen's run is in flight. */
  async function switchLands(mark: ReturnType<typeof recovers>) {
    mark.raise();
    await saveManagedOwner({ origin: ORIGIN, ownerToken: NEW_KEY });
    mark.end({ kind: 'recovered', ownerToken: NEW_KEY });
  }

  it('Connect with a typed key in flight when the switch lands, its owner read then answering 200: the recovered key stays stored and shown, no alert', async () => {
    const mark = recovers();
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const typedOwner = held();
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? reply(newSpace) : typedOwner.route()),
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? reply(passesBody(newSpace))
          : Promise.reject(new Error('the typed key’s pass state is never read')),
    });
    const view = renderOwner();
    await waitFor(() => expect(screen.getByRole('button', TRIAL_START)).not.toBeDisabled());
    await settle();
    fireEvent.change(screen.getByLabelText('Owner key'), { target: { value: KEY } });
    await userEvent.setup().click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(typedOwner.count).toBe(1));
    await switchLands(mark);
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    const saved = await loadManagedOwner();
    expect(saved?.ownerToken).toBe(NEW_KEY);
    const told = view.onOwnerSaved.mock.calls.length;
    // The typed key's read answers now: it belongs to the key the screen no longer holds.
    typedOwner.answer(reply(TRIAL));
    await settle();
    await settle();
    expect(screen.getByText('1 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    // Nothing of the typed key is saved: the recovered key, which the server hands out
    // only once, is still the stored one, and ClubRoot is told nothing.
    expect(await loadManagedOwner()).toEqual(saved);
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    expect(ownerAuths(fetcher)).toEqual([`Bearer ${KEY}`, `Bearer ${NEW_KEY}`]);
    expect(passesCalls(fetcher)).toHaveLength(1);
  });

  it('Get started for free in flight when the switch lands, its signup then answering: the recovered key stays stored and shown, no alert', async () => {
    const mark = recovers();
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const trial = held();
    const fetcher = stubFetch({
      owner: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? reply(newSpace)
          : Promise.reject(new Error('the Trial key’s owner is never read')),
      trial: trial.route,
      passes: (init) =>
        auth(init) === `Bearer ${NEW_KEY}`
          ? reply(passesBody(newSpace))
          : Promise.reject(new Error('the Trial key’s pass state is never read')),
    });
    const view = renderOwner();
    const start = await screen.findByRole('button', TRIAL_START);
    await waitFor(() => expect(start).not.toBeDisabled());
    await settle();
    await userEvent.setup().click(start);
    await waitFor(() => expect(trial.count).toBe(1));
    await switchLands(mark);
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    const saved = await loadManagedOwner();
    expect(saved).toEqual({ origin: ORIGIN, ownerToken: NEW_KEY, adRemoval: expect.anything() });
    const told = view.onOwnerSaved.mock.calls.length;
    trial.answer(reply(TRIAL, 201));
    await settle();
    await settle();
    expect(screen.getByText('1 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    expect(screen.queryByRole('button', TRIAL_START)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await loadManagedOwner()).toEqual(saved);
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    expect(ownerAuths(fetcher)).toEqual([`Bearer ${NEW_KEY}`]);
    expect(passesCalls(fetcher)).toHaveLength(1);
  });

  it('Create a Club in flight when the switch lands, its answer then arriving: the old key is not read again, the recovered key’s space stays, and the new Club opens', async () => {
    const mark = recovers();
    await saveCopy(TRIAL);
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const created = held();
    const fetcher = stubFetch({
      owner: (init) => reply(auth(init) === `Bearer ${NEW_KEY}` ? newSpace : TRIAL),
      passes: (init) => reply(passesBody(auth(init) === `Bearer ${NEW_KEY}` ? newSpace : TRIAL)),
      clubs: created.route,
    });
    const view = renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(created.count).toBe(1));
    await switchLands(mark);
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(2));
    await settle();
    const saved = await loadManagedOwner();
    expect(saved?.ownerToken).toBe(NEW_KEY);
    const told = view.onOwnerSaved.mock.calls.length;
    created.answer(
      reply(
        {
          endpoint: `${ORIGIN}/clubs/c_0`,
          club: { id: 'c_0', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' },
          member: {
            id: 'm_one',
            nickname: 'Ken',
            role: 'owner',
            joinedAt: '2026-10-23T00:00:00.000Z',
          },
          memberToken: 'member-secret',
        },
        201,
      ),
    );
    await settle();
    await settle();
    expect(screen.getByText('1 of 3 Clubs · 50 members per Club')).toBeInTheDocument();
    expect(screen.queryByText('No time limit')).toBeNull();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await loadManagedOwner()).toEqual(saved);
    expect(view.onOwnerSaved).toHaveBeenCalledTimes(told);
    // The re-read that follows a create is the old key's: it is not sent after the switch.
    expect(ownerAuths(fetcher)).toEqual([`Bearer ${KEY}`, `Bearer ${NEW_KEY}`]);
    // The Club exists on the server and its member token is had only from this answer:
    // it is opened, which writes the membership, not the owner.
    expect(view.onOpen).toHaveBeenCalledOnce();
    expect(view.onOpen).toHaveBeenCalledWith({
      endpoint: `${ORIGIN}/clubs/c_0`,
      clubId: 'c_0',
      clubName: 'Family',
      memberId: 'm_one',
      memberToken: 'member-secret',
      nickname: 'Ken',
      role: 'owner',
      joinedAt: '2026-10-23T00:00:00.000Z',
    });
  });

  /** The answer to Create a Club: the new Club and the creator's membership in it. */
  const createdClub = () =>
    reply(
      {
        endpoint: `${ORIGIN}/clubs/c_0`,
        club: { id: 'c_0', name: 'Family', createdAt: '2026-10-23T00:00:00.000Z' },
        member: {
          id: 'm_one',
          nickname: 'Ken',
          role: 'owner',
          joinedAt: '2026-10-23T00:00:00.000Z',
        },
        memberToken: 'member-secret',
      },
      201,
    );
  const createdMembership = {
    endpoint: `${ORIGIN}/clubs/c_0`,
    clubId: 'c_0',
    clubName: 'Family',
    memberId: 'm_one',
    memberToken: 'member-secret',
    nickname: 'Ken',
    role: 'owner',
    joinedAt: '2026-10-23T00:00:00.000Z',
  };
  /**
   * Opens the screen on the stored key, creates a Club that answers at once, and waits
   * until the owner re-read that follows the create is sent and held.
   */
  async function createdWithRereadHeld(newSpace: OwnerSpace) {
    await saveCopy(TRIAL);
    const reread = held();
    const oldReads = seq(
      () => reply(TRIAL),
      () => reread.route(),
    );
    const fetcher = stubFetch({
      owner: (init) => (auth(init) === `Bearer ${NEW_KEY}` ? reply(newSpace) : oldReads(init)),
      passes: (init) => reply(passesBody(auth(init) === `Bearer ${NEW_KEY}` ? newSpace : TRIAL)),
      clubs: () => createdClub(),
    });
    const view = renderOwner();
    await card();
    await waitFor(() => expect(passesCalls(fetcher)).toHaveLength(1));
    await settle();
    fireEvent.change(screen.getByRole('textbox', { name: 'Club name' }), {
      target: { value: 'Family' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Nickname' }), {
      target: { value: 'Ken' },
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Create a Club' }));
    await waitFor(() => expect(reread.count).toBe(1));
    return { view, fetcher, reread };
  }

  it('Create a Club answered, its re-read of the old key in flight when the switch lands and then failing: the new Club opens, no alert', async () => {
    const mark = recovers();
    const newSpace = ownerSpace('basic', at(300 * DAY), 'active', 1);
    const { view, fetcher, reread } = await createdWithRereadHeld(newSpace);
    await switchLands(mark);
    await screen.findByText('1 of 3 Clubs · 50 members per Club');
    await settle();
    expect(view.onOpen).not.toHaveBeenCalled();
    // The older key's re-read fails now: it is not the screen's read any more.
    reread.answer(Promise.reject(new TypeError('Failed to fetch')));
    await settle();
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(view.onOpen).toHaveBeenCalledOnce();
    expect(view.onOpen).toHaveBeenCalledWith(createdMembership);
    expect(ownerAuths(fetcher)).toEqual([`Bearer ${KEY}`, `Bearer ${KEY}`, `Bearer ${NEW_KEY}`]);
  });

  it('Create a Club answered, its re-read failing with no switch: the error shows and the Club is not opened', async () => {
    recovers();
    const { view, reread } = await createdWithRereadHeld(ownerSpace('basic', at(300 * DAY)));
    reread.answer(Promise.reject(new TypeError('Failed to fetch')));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await settle();
    expect(view.onOpen).not.toHaveBeenCalled();
  });
});
