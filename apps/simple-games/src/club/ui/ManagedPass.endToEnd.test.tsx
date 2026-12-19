/**
 * The pass purchase end to end (docs/architecture/managed-clubs.md §9): the real owner
 * screen, the real useManagedPass hook, the real loader (../pass/loadNative), the real
 * native flow and store calls (../pass/native) and the real store queue run together.
 * Only the edges are fakes: the platform (@capacitor/core, switchable iOS / Android), the
 * store plugin (@capgo/native-purchases: the purchase sheet is a deferred the test
 * settles), and the Club server (fetch), answering with ../pass/native/__fixtures__/wire.
 *
 * Every test asserts what the owner sees and the exact calls made, in order: one log
 * holds the plugin calls and the requests as they are made.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import { catalogs } from '../i18n';
import { SettingsProvider } from '@/state/SettingsContext';
import { clearLocalData, loadRaw } from '@/storage/repo';
import { settingsSchema, STORAGE_KEYS } from '@/storage/schemas';
import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from '../../monetization/storeQueue';
import { resetPassFlowForTesting } from '../pass/native/flow';
import { resetRecoverForTesting } from '../pass/native/recover';
import { formatEndDate } from '../pass/notice';
import {
  loadManagedOwner,
  saveManagedOwner,
  saveVerifiedManagedOwner,
} from '../storage/connections';
import {
  activateApplied,
  basicOwner,
  BINDING,
  boundElsewhereBody,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
  PASS_END,
  passesAfterPurchase,
  passesDisabled,
  passesOpenTrial,
  PRODUCT,
  RECOVERED_TOKEN,
  recovered,
} from '../pass/native/__fixtures__/wire';
import { ManagedScreen } from './ManagedScreen';

const device = vi.hoisted(() => ({ platform: 'ios' as 'ios' | 'android' | 'web' }));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: () => device.platform,
      isNativePlatform: () => device.platform !== 'web',
    },
  };
});
const plugin = vi.hoisted(() => ({
  getPurchases: vi.fn(),
  getProduct: vi.fn(),
  purchaseProduct: vi.fn(),
  acknowledgePurchase: vi.fn(),
  consumePurchase: vi.fn(),
  restorePurchases: vi.fn(),
}));
vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));
vi.mock('@/ui/clubFeatures', async () => {
  const wire = await import('../pass/native/__fixtures__/wire');
  return { MANAGED_CLUB_ORIGIN: wire.ORIGIN, PRIVATE_CLUBS_ENABLED: false };
});

// ---- harness -------------------------------------------------------------

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void; reject(reason: unknown): void };
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Reply = { status: number; body: unknown };
type Kind = 'owner' | 'passes' | 'activate' | 'recover';

const PRICE = '$9.99';
const PICKER = /^(Increase the member limit|Extend your pass)/;
const ANNUAL = '12-month pass $9.99';
const BUY = `Buy for ${PRICE}`;
const END2 = '2028-09-09T09:00:00.000Z';
const en = catalogs.en;
const endLine = (iso: string) => en.clubOwnerExpires.replace('{date}', formatEndDate(iso, 'en'));

const trialSpace = {
  owner: passesOpenTrial.owner,
  limits: { maxClubs: 1, maxMembersPerClub: 10 },
  clubs: [],
  benefits: {
    adRemoval: { requiredMembers: 50, memberCount: 0, active: false, validUntil: null },
  },
};
const { v: _v, result: _r, ...basicSpace } = activateApplied;
const basicOwner2 = { ...basicOwner, validUntil: END2 };
const basicSpace2 = {
  ...basicSpace,
  owner: basicOwner2,
  benefits: { adRemoval: { ...basicSpace.benefits.adRemoval, validUntil: END2 } },
};
/** An owner space body as `GET /owner` and `activate` carry it. */
type SpaceBody = { owner: Record<string, unknown> } & Record<string, unknown>;
const appliedBody = (space: SpaceBody, result = 'applied') => ({ v: 1, result, ...space });

/** One timeline: plugin calls, requests, the test's presses, and the enabled Buy appearing. */
let log: string[] = [];
let auths: string[] = [];
/** What the fake store lists for this device. */
let list: Record<string, unknown>[] = [];
let sheets: Deferred<unknown>[] = [];
let acks: Deferred<unknown>[] = [];
let holdAck = false;
/** While true, the store's purchase list cannot be read. */
let listFails = false;
/** While true, the list call resolves but Play marks its query as failed (the patched plugin). */
let listQueryFailed = false;
/** While true, the store's acknowledge call fails. */
let ackFails = false;
/** While true, the iOS restore call settles only when the test settles it. */
let holdRestore = false;
let restores: Deferred<void>[] = [];
/** What the store lists from the moment a restore settles. */
let restoreBrings: Record<string, unknown>[] = [];
/** The Authorization header of each owner read and each `recover` request (null: none). */
let ownerAuths: string[] = [];
let recoverAuths: (string | null)[] = [];
/** The Club server's state and its answers to `activate` and `recover`. */
const server = {
  space: trialSpace as unknown,
  view: passesOpenTrial as unknown,
  activate: (_body: Record<string, unknown>, _auth: string): Reply | Promise<Reply> =>
    applyNew(basicSpace),
  recover: (_body: Record<string, unknown>): Reply => ({
    status: 404,
    body: errorBody('pass_not_found'),
  }),
};
const holds: Record<Kind, Deferred<void>[]> = { owner: [], passes: [], activate: [], recover: [] };
let observer: MutationObserver | null = null;

/** The default `activate`: the purchase is applied and the server's state moves on. */
function applyNew(space: SpaceBody): Reply {
  server.space = space;
  server.view = { ...passesAfterPurchase, owner: space.owner };
  return { status: 200, body: appliedBody(space) };
}
/** The next request of this kind waits until the returned function is called. */
function holdNext(kind: Kind): () => void {
  const gate = deferred<void>();
  holds[kind].push(gate);
  return () => act(() => gate.resolve());
}

async function router(url: string, init: RequestInit): Promise<Response> {
  const method = init.method ?? 'GET';
  let kind: Kind;
  if (url.endsWith('/managed/trial') && method === 'POST') {
    log.push('POST trial');
    return new Response(JSON.stringify(trialSpace), {
      status: 201,
      headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
    });
  }
  if (url.endsWith('/managed/owner')) kind = 'owner';
  else if (url.endsWith('/managed/passes')) kind = 'passes';
  else if (url.endsWith('/managed/passes/activate')) kind = 'activate';
  else if (url.endsWith('/managed/passes/recover')) kind = 'recover';
  else throw new Error(`unexpected request ${method} ${url}`);
  const auth = (init.headers as Record<string, string>).Authorization;
  let reply: Reply;
  if (kind === 'activate' || kind === 'recover') {
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    if (kind === 'activate') auths.push(auth ?? '');
    else recoverAuths.push(auth ?? null);
    const proof = body.platform === 'ios' ? body.signedTransaction : body.purchaseToken;
    log.push(
      `POST ${kind} ${String(body.platform)}:${String(proof)}${body.preconsume ? ' preconsume' : ''}`,
    );
    const gate = holds[kind].shift();
    if (gate) await gate.promise;
    reply = kind === 'activate' ? await server.activate(body, auth ?? '') : server.recover(body);
  } else {
    if (kind === 'owner') ownerAuths.push(auth ?? '');
    log.push(`GET ${kind}`);
    // The server answers with its state when the request arrives; a held reply is
    // only late on the way back.
    reply = { status: 200, body: kind === 'owner' ? server.space : server.view };
    const gate = holds[kind].shift();
    if (gate) await gate.promise;
  }
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { 'X-Club-Api': '1', 'Content-Type': 'application/json' },
  });
}

const iosTx = (id: string) => ({
  productIdentifier: PRODUCT,
  transactionId: id,
  jwsRepresentation: `aaaa.bbbb.${id}`,
  appAccountToken: BINDING,
  purchaseDate: '2026-12-01T00:00:00.000Z',
});
const androidTx = (token: string, acknowledged: boolean) => ({
  productIdentifier: PRODUCT,
  purchaseToken: token,
  purchaseState: '1',
  isAcknowledged: acknowledged,
  appAccountToken: BINDING,
});

/** The sheet settles with a purchase, which the store lists from then on. */
function completeSheet(tx: Record<string, unknown>, index = sheets.length - 1) {
  list.push({ ...tx });
  sheets[index]!.resolve({ ...tx });
}

const wire = () => log.filter((e) => !e.startsWith('UI ') && !e.startsWith('press '));
const count = (entry: string) => log.filter((e) => e === entry).length;
const enabledBuy = () =>
  screen
    .queryAllByRole('button', { name: PICKER })
    .filter((b) => !(b as HTMLButtonElement).disabled);
/** Lets replies, storage writes and the store queue land. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

function watchBuy() {
  let visible = false;
  observer = new MutationObserver(() => {
    const now = enabledBuy().length > 0;
    if (now !== visible) {
      visible = now;
      log.push(now ? 'UI buy+' : 'UI buy-');
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
}

async function saveCopy() {
  const c = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
  await saveManagedOwner(c);
  await saveVerifiedManagedOwner(
    c,
    (server.space as typeof trialSpace).benefits.adRemoval as never,
  );
}

function renderOwner() {
  return render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <ManagedScreen
        origin={ORIGIN}
        onBack={vi.fn()}
        onOpen={vi.fn().mockResolvedValue(undefined)}
        onRecords={vi.fn()}
        onOwnerSaved={vi.fn()}
      />
    </SettingsProvider>,
  );
}
async function showOptions() {
  const trigger = await screen.findByRole('button', { name: PICKER }, { timeout: 5000 });
  if (trigger.getAttribute('aria-expanded') === 'false') fireEvent.click(trigger);
}

/** Opens an existing owner's options and waits for the pass rows. */
async function openReady() {
  await saveCopy();
  const view = renderOwner();
  await showOptions();
  await settle();
  return view;
}

async function pressBuy() {
  await showOptions();
  log.push('press buy');
  fireEvent.click(screen.getByRole('button', { name: ANNUAL }));
  await screen.findByRole('heading', { name: en.clubPassTitle.replace('{months}', '12') });
  log.push('press confirm');
  fireEvent.click(screen.getByRole('button', { name: BUY }));
}

/** No enabled Buy appeared after the confirmation's press until the last fresh pass read. */
function expectNoBuyUntilFreshRead() {
  const from = log.indexOf('press confirm');
  const lastRead = log.lastIndexOf('GET passes');
  expect(from).toBeGreaterThan(-1);
  const shown = log.slice(from + 1).findIndex((e) => e === 'UI buy+');
  // The watcher works: the Buy button did come back, and only after the fresh read.
  expect(shown).toBeGreaterThan(-1);
  expect(from + 1 + shown).toBeGreaterThan(lastRead);
}

/** No enabled Buy appeared after the confirmation's press. */
function expectNoBuySinceConfirm() {
  const from = log.indexOf('press confirm');
  expect(from).toBeGreaterThan(-1);
  expect(log.slice(from + 1)).not.toContain('UI buy+');
}

/** The store line with its Try again, and no Buy button of any kind. */
function expectStoreLine() {
  expect(screen.getByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
  expect(
    screen.queryAllByRole('button', {
      name: /^(Buy for |Increase the member limit|Extend your pass)/,
    }),
  ).toHaveLength(0);
}

function pressRetry() {
  log.push('press retry');
  fireEvent.click(screen.getByRole('button', { name: en.clubPassRetry }));
}

const iosArgs = {
  productIdentifier: PRODUCT,
  productType: 'inapp',
  appAccountToken: BINDING,
};
const androidArgs = { ...iosArgs, autoAcknowledgePurchases: false };

beforeEach(() => {
  vi.stubEnv('MODE', 'production');
  device.platform = 'ios';
  localStorage.clear();
  log = [];
  auths = [];
  list = [];
  sheets = [];
  acks = [];
  holdAck = false;
  listFails = false;
  listQueryFailed = false;
  ackFails = false;
  holds.owner = [];
  holds.passes = [];
  holds.activate = [];
  holds.recover = [];
  holdRestore = false;
  restores = [];
  restoreBrings = [];
  ownerAuths = [];
  recoverAuths = [];
  server.space = trialSpace;
  server.view = passesOpenTrial;
  server.activate = () => applyNew(basicSpace);
  server.recover = () => ({ status: 404, body: errorBody('pass_not_found') });
  for (const fn of Object.values(plugin)) fn.mockReset();
  plugin.getPurchases.mockImplementation(() => {
    if (listFails) {
      log.push('store getPurchases failed');
      return Promise.reject(new Error('store unavailable'));
    }
    if (listQueryFailed) {
      log.push('store getPurchases queryFailed');
      return Promise.resolve({ purchases: [], queryFailed: true });
    }
    log.push('store getPurchases');
    return Promise.resolve({ purchases: list.map((p) => ({ ...p })) });
  });
  plugin.getProduct.mockImplementation(() => {
    log.push('store getProduct');
    return Promise.resolve({ product: { identifier: PRODUCT, priceString: PRICE } });
  });
  plugin.purchaseProduct.mockImplementation(() => {
    log.push('store purchaseProduct');
    const d = deferred<unknown>();
    sheets.push(d);
    return d.promise;
  });
  plugin.acknowledgePurchase.mockImplementation(({ purchaseToken }: { purchaseToken: string }) => {
    if (ackFails) {
      log.push(`store acknowledge ${purchaseToken} failed`);
      return Promise.reject(new Error('acknowledge failed'));
    }
    log.push(`store acknowledge ${purchaseToken}`);
    const mark = () => {
      for (const p of list) if (p.purchaseToken === purchaseToken) p.isAcknowledged = true;
    };
    if (!holdAck) {
      mark();
      return Promise.resolve();
    }
    const d = deferred<unknown>();
    acks.push(d);
    return d.promise.then((v) => {
      mark();
      return v;
    });
  });
  plugin.consumePurchase.mockImplementation(({ purchaseToken }: { purchaseToken: string }) => {
    log.push(`store consume ${purchaseToken}`);
    list = list.filter((p) => p.purchaseToken !== purchaseToken);
    return Promise.resolve();
  });
  plugin.restorePurchases.mockImplementation(() => {
    log.push('store restorePurchases');
    const bring = () => {
      list.push(...restoreBrings.map((p) => ({ ...p })));
    };
    if (!holdRestore) {
      bring();
      return Promise.resolve();
    }
    const d = deferred<void>();
    restores.push(d);
    return d.promise.then(bring);
  });
  vi.stubGlobal('fetch', vi.fn(router));
  watchBuy();
});

afterEach(() => {
  observer?.disconnect();
  observer = null;
  cleanup();
  resetPassFlowForTesting();
  resetRecoverForTesting();
  resetStoreQueueForTesting();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// ---- scenarios -----------------------------------------------------------

it('iOS shows prices without an owner, then checks a chosen term before offering payment', async () => {
  device.platform = 'ios';
  await openKeyless();
  const field = screen.getByRole('textbox', { name: 'Club name' });
  fireEvent.change(field, { target: { value: 'Family' } });
  expect(screen.queryByRole('button', { name: ANNUAL })).toBeNull();
  expect(plugin.getProduct).not.toHaveBeenCalled();
  await showOptions();
  const annual = await screen.findByRole('button', { name: ANNUAL });
  expect(wire()).toEqual(['store getProduct', 'store getProduct', 'store getProduct']);
  expect(await loadManagedOwner()).toBeNull();
  expect(screen.queryByRole('button', { name: BUY })).toBeNull();
  fireEvent.click(annual);
  expect(await screen.findByRole('button', { name: BUY })).toBeEnabled();
  expect(wire().slice(3)).toEqual([
    'POST trial',
    'GET passes',
    'store getPurchases',
    'store getProduct',
  ]);
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  expect(screen.queryByRole('textbox', { name: 'Club name' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('textbox', { name: 'Club name' })).toHaveValue('Family');
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
});

it('Android can retry a failed preview, then shows the current store price at confirmation', async () => {
  device.platform = 'android';
  let price: string | null = null;
  plugin.getProduct.mockImplementation(
    async ({ productIdentifier: id }: { productIdentifier: string }) => ({
      product: { identifier: id, priceString: price },
    }),
  );
  await openKeyless();
  await showOptions();
  expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeVisible();
  price = '$9.99';
  fireEvent.click(screen.getByRole('button', { name: en.clubPassRetry }));
  const annual = await screen.findByRole('button', { name: ANNUAL });
  expect(await loadManagedOwner()).toBeNull();
  expect(plugin.getPurchases).not.toHaveBeenCalled();
  price = '¥1,500';
  fireEvent.click(annual);
  expect(await screen.findByRole('button', { name: 'Buy for ¥1,500' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: BUY })).toBeNull();
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
});
it.each([
  ['disabled', passesDisabled],
  ['unavailable to this owner', { ...passesOpenTrial, purchasable: false }],
] as const)('never offers payment when the product is %s after browsing', async (_reason, view) => {
  device.platform = 'ios';
  server.view = view;
  await openKeyless();
  await showOptions();
  fireEvent.click(await screen.findByRole('button', { name: ANNUAL }));
  expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeVisible();
  expect(screen.queryByRole('button', { name: BUY })).toBeNull();
  expect(screen.getByRole('textbox', { name: 'Club name' })).toBeEnabled();
  server.view = passesOpenTrial;
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
  await screen.findByRole('button', { name: PICKER });
  await settle();
  expect(screen.queryByRole('button', { name: BUY })).toBeNull();
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
});

it('shows only the paid balance and explains the 12-month limit', async () => {
  device.platform = 'android';
  const end = Date.now() + 402 * 86400000;
  const validUntil = new Date(end).toISOString();
  const owner = {
    ...basicOwner,
    validUntil,
    graceUntil: new Date(end + 30 * 86400000).toISOString(),
  };
  server.space = {
    ...basicSpace,
    owner,
    benefits: { adRemoval: { ...basicSpace.benefits.adRemoval, validUntil } },
  };
  server.view = { ...passesAfterPurchase, owner, purchasable: false };
  await saveCopy();
  renderOwner();
  expect(await screen.findByText('402 days left')).toBeVisible();
  expect(await screen.findByText(en.clubPassLater)).toBeVisible();
  expect(plugin.getProduct).not.toHaveBeenCalled();
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
});

it('keeps available terms and can retry an incomplete store price list without paying', async () => {
  device.platform = 'ios';
  server.view = {
    ...passesOpenTrial,
    weekProducts: { ios: 'club_pass_7d', android: 'club_pass_7d' },
  };
  let missing = true;
  plugin.getProduct.mockImplementation(
    async ({ productIdentifier: id }: { productIdentifier: string }) => {
      if (missing && id === 'club_pass_7d') throw Error('offline');
      return { product: { identifier: id, priceString: id === PRODUCT ? PRICE : '¥150' } };
    },
  );
  await openReady();
  expect(await screen.findByText(en.clubPassMissingPrice)).toBeVisible();
  missing = false;
  fireEvent.click(screen.getByRole('button', { name: en.clubPassRetry }));
  expect(await screen.findByRole('button', { name: '7-day pass ¥150' })).toBeEnabled();
  expect(screen.queryByText(en.clubPassMissingPrice)).toBeNull();
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
});

it('shows 37 days in the preview and after a weekly top-up of a 30-day pass, including a live expiry update', async () => {
  device.platform = 'ios';
  const now = Date.now();
  const space = (days: number) => {
    const validUntil = new Date(now + days * 86400000).toISOString();
    const owner = {
      ...basicOwner,
      validUntil,
      graceUntil: new Date(now + (days + 7) * 86400000).toISOString(),
    };
    return {
      ...basicSpace,
      owner,
      benefits: { adRemoval: { ...basicSpace.benefits.adRemoval, validUntil } },
    };
  };
  server.space = space(30);
  server.view = {
    ...passesAfterPurchase,
    owner: space(30).owner,
    weekProducts: { ios: 'club_pass_7d', android: 'club_pass_7d' },
  };
  server.activate = () => applyNew(space(37));
  plugin.getProduct.mockImplementation(
    async ({ productIdentifier: id }: { productIdentifier: string }) => ({
      product: { identifier: id, priceString: id === PRODUCT ? PRICE : '¥150' },
    }),
  );
  await openReady();
  expect(screen.getByText('30 days left')).toBeVisible();
  const clickWeek = () =>
    fireEvent.click(screen.getByRole('button', { name: /^(7-day pass|Buy for) ¥150$/ }));
  clickWeek();
  expect(await screen.findByText(/Estimated time left after purchase is 37 days/)).toBeVisible();
  expect(screen.getByText(en.clubGraceInfo.replace('{days}', '7'))).toBeVisible();
  clickWeek();
  await waitFor(() => expect(sheets.length).toBe(1));
  await act(async () => completeSheet({ ...iosTx('week'), productIdentifier: 'club_pass_7d' }));
  expect(await screen.findByText('37 days left')).toBeVisible();
  await settle();
  const previous = wire();
  const clock = vi.spyOn(Date, 'now');
  try {
    clock.mockReturnValue(now + 37 * 86400000);
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.queryByText('37 days left')).toBeNull();
    expect(screen.getByText(/Grace period until/)).toBeVisible();
    clock.mockReturnValue(now + 44 * 86400000);
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.queryByText(/Grace period until/)).toBeNull();
    expect(wire()).toEqual(previous);
  } finally {
    clock.mockRestore();
  }
});

describe.each(['weekly', 'monthly'] as const)(
  'choosing %s with all three terms available',
  (period) => {
    it.each(['ios', 'android'] as const)(
      '%s shows the local price, sends the short SKU and saves the verified grace date',
      async (platform) => {
        device.platform = platform;
        const weekly = period === 'weekly';
        const short = weekly ? 'club_pass_7d' : 'club_pass_30d';
        const graceUntil = new Date(
          Date.parse(PASS_END) + (weekly ? 1 : 7) * 86400000,
        ).toISOString();
        server.view = {
          ...passesOpenTrial,
          shortProducts: { ios: 'club_pass_30d', android: 'club_pass_30d' },
          weekProducts: { ios: 'club_pass_7d', android: 'club_pass_7d' },
        };
        server.activate = () =>
          applyNew({ ...basicSpace, owner: { ...basicSpace.owner, graceUntil } });
        plugin.getProduct.mockImplementation(
          ({ productIdentifier }: { productIdentifier: string }) =>
            Promise.resolve({
              product: {
                identifier: productIdentifier,
                priceString:
                  productIdentifier === 'club_pass_7d'
                    ? '¥160'
                    : productIdentifier === 'club_pass_30d'
                      ? '¥320'
                      : PRICE,
              },
            }),
        );
        await openReady();
        const shortButton = () =>
          screen.getByRole('button', {
            name: weekly ? /^(7-day pass|Buy for) ¥160$/ : /^(30-day pass|Buy for) ¥320$/,
          });
        fireEvent.click(shortButton());
        await screen.findByRole('heading', { name: weekly ? en.clubWeekTitle : en.clubShortTitle });
        expect(
          screen.getByText(weekly ? en.clubWeekGrace : en.clubGraceInfo.replace('{days}', '7')),
        ).toBeInTheDocument();
        fireEvent.click(shortButton());
        await waitFor(() => expect(sheets).toHaveLength(1));
        expect(plugin.purchaseProduct).toHaveBeenCalledWith({
          ...(platform === 'ios' ? iosArgs : androidArgs),
          productIdentifier: short,
        });
        await act(async () =>
          completeSheet({
            ...(platform === 'ios' ? iosTx('short') : androidTx('new-short-token', false)),
            productIdentifier: short,
          }),
        );
        await waitFor(() => expect(count('GET passes')).toBe(2));
        expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
        expect((await loadManagedOwner())?.adRemoval?.graceUntil).toBe(graceUntil);
        expect(wire().filter((item) => item.startsWith('POST activate'))).toHaveLength(1);
      },
    );
  },
);
describe('iOS', () => {
  it('1. happy path: Buy, the sheet, one activate, the new end date after one fresh read', async () => {
    await openReady();
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases', 'store getProduct']);
    expect(screen.getByText(en.clubTrialNoExpiry)).toBeInTheDocument();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(iosArgs);
    expect(enabledBuy()).toHaveLength(0);
    // No second purchase action while the sheet is open.
    expect(screen.queryByRole('button', { name: BUY })).toBeNull();
    expect(screen.queryByRole('button', { name: PICKER })).toBeNull();

    const releaseActivate = holdNext('activate');
    const releaseRead = holdNext('passes');
    await act(async () => completeSheet(iosTx('new')));
    await waitFor(() => expect(count('POST activate ios:aaaa.bbbb.new')).toBe(1));
    expect(enabledBuy()).toHaveLength(0);
    releaseActivate();
    await waitFor(() => expect(count('GET passes')).toBe(2));
    // The fresh read has not landed: the card shows the new date, no Buy yet.
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    expect(enabledBuy()).toHaveLength(0);
    releaseRead();
    await screen.findByRole('button', { name: PICKER });
    await settle();

    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
      'GET passes',
    ]);
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(screen.queryByText(en.clubTrialNoExpiry)).toBeNull();
    expectNoBuyUntilFreshRead();
  });

  it('5. Cancel in the sheet: no activate, no line, Buy returns, a second press works', async () => {
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => sheets[0]!.reject(new Error('Purchase cancelled')));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(en.clubPassSaved)).toBeNull();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(screen.queryByText(en.clubLoading)).toBeNull();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(2));
    await act(async () => sheets[1]!.reject(new Error('Purchase cancelled')));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      // iOS reads the list after a rejected sheet: a purchase may still have been made.
      'store getPurchases',
      'store getPurchases',
      'store purchaseProduct',
      'store getPurchases',
    ]);
    expect(auths).toEqual([]);
  });

  it('6. activate 503 after a purchase: the failure, the purchase kept, Try again sends it once more', async () => {
    let first = true;
    server.activate = () => {
      if (first) {
        first = false;
        return { status: 503, body: errorBody('pass_verification_unavailable') };
      }
      return applyNew(basicSpace);
    };
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => completeSheet(iosTx('new')));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubErr_generic);
    expect(screen.getByText(en.clubPassSaved)).toBeInTheDocument();
    const retry = screen.getByRole('button', { name: en.clubPassRetry });
    expect(enabledBuy()).toHaveLength(0);
    await settle();
    expect(count('POST activate ios:aaaa.bbbb.new')).toBe(1);

    log.push('press retry');
    fireEvent.click(retry);
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(en.clubPassSaved)).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.new',
      'GET passes',
    ]);
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`, `Bearer ${OWNER_TOKEN}`]);
    expectNoBuyUntilFreshRead();
  });

  it('7. a double press on Buy and on the confirmation opens one sheet', async () => {
    await openReady();
    const first = screen.getByRole('button', { name: ANNUAL });
    act(() => {
      first.click();
      first.click();
    });
    await screen.findByRole('heading', { name: en.clubPassTitle.replace('{months}', '12') });
    expect(screen.getAllByRole('button', { name: BUY })).toHaveLength(1);
    const confirm = screen.getByRole('button', { name: BUY });
    log.push('press confirm');
    act(() => {
      confirm.click();
      confirm.click();
    });
    await waitFor(() => expect(sheets).toHaveLength(1));
    await settle();
    expect(plugin.purchaseProduct).toHaveBeenCalledOnce();
    await act(async () => completeSheet(iosTx('new')));
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(plugin.purchaseProduct).toHaveBeenCalledOnce();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
      'GET passes',
    ]);
  });

  it('8. an unapplied purchase on the device is sent on open, once per launch', async () => {
    list = [iosTx('old')];
    await saveCopy();
    const first = renderOwner();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.old',
      'GET passes',
      'store getProduct',
    ]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();

    first.unmount();
    log.push('press reopen');
    renderOwner();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire().slice(6)).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
    ]);
    expect(count('POST activate ios:aaaa.bbbb.old')).toBe(1);
  });

  it('9. activate 401 during a purchase: the refusal is shown and the purchase is kept', async () => {
    server.activate = () => ({ status: 401, body: errorBody('unauthorized') });
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => completeSheet(iosTx('new')));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubOwnerKeyInvalid);
    expect(screen.getByText(en.clubPassSaved)).toBeInTheDocument();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    await settle();
    expect(enabledBuy()).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
    ]);
  });

  it('12. the list cannot be read on open: the store line, no Buy; Try again reads the list and the price', async () => {
    listFails = true;
    await saveCopy();
    renderOwner();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases failed']);

    listFails = false;
    pressRetry();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(enabledBuy()).toHaveLength(1);
    expect(screen.queryByText(en.clubPassStoreUnavailable)).toBeNull();
    expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases failed',
      'store getPurchases',
      'store getProduct',
    ]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(auths).toEqual([]);
  });

  it('13. activate 503, then Try again while the list cannot be read: no enabled Buy, one sheet', async () => {
    server.activate = () => ({ status: 503, body: errorBody('pass_verification_unavailable') });
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => completeSheet(iosTx('new')));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubErr_generic);
    expect(screen.getByText(en.clubPassSaved)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
    await settle();
    expect(enabledBuy()).toHaveLength(0);

    listFails = true;
    pressRetry();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();
    expect(enabledBuy()).toHaveLength(0);
    expectNoBuySinceConfirm();
    expect(plugin.purchaseProduct).toHaveBeenCalledOnce();
    expect(sheets).toHaveLength(1);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
      'store getPurchases failed',
    ]);
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);
  });

  it('14. Buy while the list before the sheet cannot be read: no sheet, the store line and Try again', async () => {
    await openReady();
    listFails = true;
    await pressBuy();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();
    expectNoBuySinceConfirm();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sheets).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases failed',
    ]);
    expect(auths).toEqual([]);
  });

  it('15. a Reload pressed while an activate is in flight: its older owner answer does not replace the new card', async () => {
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    const releaseActivate = holdNext('activate');
    await act(async () => completeSheet(iosTx('new')));
    await waitFor(() => expect(count('POST activate ios:aaaa.bbbb.new')).toBe(1));

    // The card's Reload: the server still holds the Trial when this read arrives.
    const releaseOwner = holdNext('owner');
    log.push('press reload');
    fireEvent.click(screen.getByRole('button', { name: en.clubReload }));
    await waitFor(() => expect(count('GET owner')).toBe(2));

    log.push('press release activate');
    releaseActivate();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await waitFor(() => expect(count('GET passes')).toBe(2));
    await settle();

    log.push('press release owner');
    releaseOwner();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.getByText(endLine(PASS_END))).toBeInTheDocument();
    expect(screen.queryByText(en.clubTrialNoExpiry)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(enabledBuy()).toHaveLength(1);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate ios:aaaa.bbbb.new',
      'GET owner',
      'GET passes',
    ]);
    // The pass state was read after the activate's answer, not before it.
    expect(log.lastIndexOf('GET passes')).toBeGreaterThan(log.indexOf('press release activate'));
    expectNoBuyUntilFreshRead();
  });

  it("a. a purchase approved after the screen's own send: Buy sends it, opens no sheet, shows the new end date", async () => {
    await openReady();
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases', 'store getProduct']);
    // An approval that arrived after the open send: the store lists it from now on.
    list.push(iosTx('late'));

    await pressBuy();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sheets).toHaveLength(0);
    expect(screen.queryByText(en.clubTrialNoExpiry)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
      'GET passes',
    ]);
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);
    expectNoBuyUntilFreshRead();

    // Nothing is left to send: the next press opens the sheet.
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => sheets[0]!.reject(new Error('Purchase cancelled')));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire().slice(7)).toEqual([
      'store getPurchases',
      'store purchaseProduct',
      'store getPurchases',
    ]);
    expect(count('POST activate ios:aaaa.bbbb.late')).toBe(1);
  });

  it('b. the same purchase answered 503: the failure and Try again, no sheet, no enabled Buy', async () => {
    let first = true;
    server.activate = () => {
      if (first) {
        first = false;
        return { status: 503, body: errorBody('pass_verification_unavailable') };
      }
      return applyNew(basicSpace);
    };
    await openReady();
    list.push(iosTx('late'));

    await pressBuy();
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubErr_generic);
    await settle();
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
    // Answered as the open send's answer is: on iOS a purchase this launch did not just
    // buy is not said to be kept.
    expect(screen.queryByText(en.clubPassSaved)).toBeNull();
    expect(
      screen.queryAllByRole('button', {
        name: /^(Buy for |Increase the member limit|Extend your pass)/,
      }),
    ).toHaveLength(0);
    expectNoBuySinceConfirm();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sheets).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
    ]);

    pressRetry();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
      'GET passes',
    ]);
    expectNoBuyUntilFreshRead();
  });

  it('e. a stop row and a Reload that brings no enabled pass state: Try again reads the pass state, and the send runs before Buy', async () => {
    await openReady();
    listFails = true;
    await pressBuy();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();

    // The server stops handling the pass; meanwhile a purchase was approved.
    listFails = false;
    list.push(iosTx('late'));
    server.view = passesDisabled;
    log.push('press reload');
    fireEvent.click(screen.getByRole('button', { name: en.clubReload }));
    await waitFor(() => expect(count('GET passes')).toBe(2));
    await settle();
    // The Reload does not clear the stop row.
    expectStoreLine();

    // The server handles the pass again by the time Try again reads it.
    server.view = passesOpenTrial;
    pressRetry();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(en.clubPassStoreUnavailable)).toBeNull();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases failed',
      'GET owner',
      'GET passes',
      'GET passes',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
      'GET passes',
    ]);
    // Try again made exactly one pass-state read before the send.
    const fromRetry = log.slice(log.indexOf('press retry') + 1);
    expect(fromRetry.indexOf('GET passes')).toBeLessThan(fromRetry.indexOf('store getPurchases'));
    expect(fromRetry.filter((e) => e === 'GET passes')).toHaveLength(2);
    // Buy came back only after the send and the read it owed.
    const buyBack = fromRetry.indexOf('UI buy+');
    expect(buyBack).toBeGreaterThan(fromRetry.lastIndexOf('GET passes'));
  });
  it('i. at Buy the list holds a transaction this launch has no answer for, answered pass_revoked: no sheet; the contract and the pass state are read again', async () => {
    server.activate = () => ({ status: 409, body: errorBody('pass_revoked') });
    await openReady();
    // An approval that arrived after the open send, refunded since.
    list.push(iosTx('late'));

    await pressBuy();
    await waitFor(() => expect(count('GET owner')).toBe(2));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sheets).toHaveLength(0);
    expect(screen.getByText(en.clubTrialNoExpiry)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(enabledBuy()).toHaveLength(1);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.late',
      // In a purchase, a revoked period owes the contract and the pass state again.
      'GET owner',
      'GET passes',
    ]);
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);
    expectNoBuyUntilFreshRead();
  });
});

describe('Android', () => {
  beforeEach(() => {
    device.platform = 'android';
  });

  it('2. happy path with nothing owned: acknowledge once, after the 200, before the card', async () => {
    holdAck = true;
    await openReady();
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases', 'store getProduct']);
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(androidArgs);
    const releaseActivate = holdNext('activate');
    await act(async () => completeSheet(androidTx('tok-new', false)));
    await waitFor(() => expect(count('POST activate android:tok-new')).toBe(1));
    await settle();
    // No acknowledge before the server's answer.
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    releaseActivate();
    await waitFor(() => expect(acks).toHaveLength(1));
    await settle();
    // The 200 came; the acknowledge is still running: the card is not updated yet.
    expect(screen.getByText(en.clubTrialNoExpiry)).toBeInTheDocument();
    expect(count('GET passes')).toBe(1);
    expect(enabledBuy()).toHaveLength(0);
    await act(async () => acks[0]!.resolve(undefined));
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate android:tok-new',
      'store acknowledge tok-new',
      'GET passes',
    ]);
    expect(plugin.acknowledgePurchase).toHaveBeenCalledOnce();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);
    expectNoBuyUntilFreshRead();
  });

  it('3. a pass already applied here and still owned: preconsume, consume, sheet, activate, acknowledge', async () => {
    server.space = basicSpace;
    server.view = passesAfterPurchase;
    list = [androidTx('tok-old', true)];
    server.activate = (body) =>
      body.purchaseToken === 'tok-old'
        ? { status: 200, body: appliedBody(basicSpace, 'already-applied') }
        : applyNew(basicSpace2);
    await openReady();
    expect(screen.getByText(endLine(PASS_END))).toBeInTheDocument();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-old',
      'store getProduct',
    ]);
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(androidArgs);
    await act(async () => completeSheet(androidTx('tok-new', false)));
    expect(await screen.findByText(endLine(END2))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-old',
      'store getProduct',
      'store getPurchases',
      'POST activate android:tok-old preconsume',
      'store consume tok-old',
      'store purchaseProduct',
      'POST activate android:tok-new',
      'store acknowledge tok-new',
      'GET passes',
    ]);
    expectNoBuyUntilFreshRead();
  });

  it('4. applied elsewhere: Cancel keeps it; "Buy for this space" consumes and opens the sheet', async () => {
    list = [androidTx('tok-other', true)];
    server.activate = () => ({ status: 409, body: boundElsewhereBody(true) });
    await openReady();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-other',
      'store getProduct',
    ]);
    await pressBuy();
    expect(await screen.findByText(en.clubPassElsewhere)).toBeInTheDocument();
    expect(screen.getByText(en.clubPassElsewhereBuyNote)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.clubPassBuyHere })).toBeEnabled();
    expect(enabledBuy()).toHaveLength(0);
    const choiceRow = screen.getByRole('button', { name: en.clubPassBuyHere }).parentElement!;
    fireEvent.click(within(choiceRow).getByRole('button', { name: 'Cancel' }));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(en.clubPassElsewhere)).toBeNull();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();

    await pressBuy();
    await screen.findByRole('button', { name: en.clubPassBuyHere });
    await settle();
    fireEvent.click(screen.getByRole('button', { name: en.clubPassBuyHere }));
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(androidArgs);
    await act(async () => sheets[0]!.reject(new Error('cancelled')));
    await screen.findByRole('button', { name: PICKER });
    await settle();
    // An answer "applied elsewhere" owes a re-read of the owner and the pass state: when
    // the choice shows, and again when the run that went on from the choice ends.
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-other',
      'store getProduct',
      'store getPurchases',
      'POST activate android:tok-other preconsume',
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-other preconsume',
      'GET owner',
      'GET passes',
      'store consume tok-other',
      'store purchaseProduct',
      'store getPurchases',
      'GET owner',
      'GET passes',
    ]);
  });

  it('10. unmounted while the sheet is open: activate and acknowledge still happen; remount shows the result', async () => {
    const view = await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    view.unmount();
    log.push('press unmount');
    await act(async () => completeSheet(androidTx('tok-new', false)));
    await waitFor(() => expect(count('store acknowledge tok-new')).toBe(1));
    await settle();
    expect(auths).toEqual([`Bearer ${OWNER_TOKEN}`]);

    log.push('press remount');
    renderOwner();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store purchaseProduct',
      'POST activate android:tok-new',
      'store acknowledge tok-new',
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
    ]);
    expect(plugin.purchaseProduct).toHaveBeenCalledOnce();
  });

  it('16. the list before the purchase cannot be read: the store line; Try again brings Buy back', async () => {
    await openReady();
    listFails = true;
    await pressBuy();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();
    expectNoBuySinceConfirm();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases failed',
    ]);

    listFails = false;
    pressRetry();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(enabledBuy()).toHaveLength(1);
    expect(screen.queryByText(en.clubPassStoreUnavailable)).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases failed',
      'store getPurchases',
    ]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(auths).toEqual([]);
  });

  it('17. a held purchase the server answers purchase_invalid for: the not-applied line on open and on Try again', async () => {
    list = [androidTx('tok-bad', false)];
    server.activate = () => ({ status: 400, body: errorBody('purchase_invalid') });
    await saveCopy();
    renderOwner();
    expect(await screen.findByText(en.clubPassNotApplied)).toBeInTheDocument();
    await settle();
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
    expect(
      screen.queryAllByRole('button', {
        name: /^(Buy for |Increase the member limit|Extend your pass)/,
      }),
    ).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-bad',
    ]);

    pressRetry();
    await waitFor(() => expect(count('POST activate android:tok-bad')).toBe(2));
    expect(await screen.findByText(en.clubPassNotApplied)).toBeInTheDocument();
    await settle();
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
    expect(
      screen.queryAllByRole('button', {
        name: /^(Buy for |Increase the member limit|Extend your pass)/,
      }),
    ).toHaveLength(0);
    expect(log).not.toContain('UI buy+');
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-bad',
      'store getPurchases',
      'POST activate android:tok-bad',
    ]);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('18. the choice is open and a Reload brings a pass state that is not purchasable: no "Buy for this space"', async () => {
    list = [androidTx('tok-other', true)];
    server.activate = () => ({ status: 409, body: boundElsewhereBody(true) });
    await openReady();
    await pressBuy();
    expect(await screen.findByRole('button', { name: en.clubPassBuyHere })).toBeEnabled();
    await settle();

    server.view = { ...passesOpenTrial, sales: 'open', purchasable: false };
    log.push('press reload');
    fireEvent.click(screen.getByRole('button', { name: en.clubReload }));
    await waitFor(() => expect(count('GET passes')).toBe(2));
    await settle();
    expect(screen.getByText(en.clubPassElsewhere)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.clubPassBuyHere })).toBeNull();
    expect(screen.queryByText(en.clubPassElsewhereBuyNote)).toBeNull();
    const choiceRow = screen.getByText(en.clubPassElsewhere).parentElement!;
    expect(within(choiceRow).getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(enabledBuy()).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-other',
      'store getProduct',
      'store getPurchases',
      'POST activate android:tok-other preconsume',
      // The answer "applied elsewhere" owes a re-read; then the Reload's own reads.
      'GET owner',
      'GET passes',
      'GET owner',
      'GET passes',
    ]);
    expect(log.slice(log.indexOf('press reload') + 1)).toEqual(['GET owner', 'GET passes']);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('19. a pass applied here with another end date than the screen shows: nothing consumed, no sheet, a fresh read', async () => {
    server.space = basicSpace;
    server.view = passesAfterPurchase;
    list = [androidTx('tok-old', true)];
    server.activate = (body) => {
      if (!body.preconsume)
        return { status: 200, body: appliedBody(basicSpace, 'already-applied') };
      // The contract was extended since the screen read it.
      server.space = basicSpace2;
      server.view = { ...passesAfterPurchase, owner: basicOwner2 };
      return { status: 200, body: appliedBody(basicSpace2, 'already-applied') };
    };
    await openReady();
    expect(screen.getByText(endLine(PASS_END))).toBeInTheDocument();
    await pressBuy();
    expect(await screen.findByText(endLine(END2))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sheets).toHaveLength(0);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-old',
      'store getProduct',
      'store getPurchases',
      'POST activate android:tok-old preconsume',
      'GET passes',
    ]);
    expectNoBuyUntilFreshRead();
  });

  it('f. Play answers the list query as failed on open: the store line, no request; Try again sends what it hid, then Buy', async () => {
    list = [androidTx('tok-held', false)];
    listQueryFailed = true;
    await saveCopy();
    renderOwner();
    expect(await screen.findByText(en.clubPassStoreUnavailable)).toBeInTheDocument();
    await settle();
    expectStoreLine();
    expect(log).not.toContain('UI buy+');
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases queryFailed']);
    expect(auths).toEqual([]);

    listQueryFailed = false;
    pressRetry();
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(en.clubPassStoreUnavailable)).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases queryFailed',
      'store getPurchases',
      'POST activate android:tok-held',
      'store acknowledge tok-held',
      'GET passes',
      'store getProduct',
    ]);
    // Buy came back only after the send and the read it owed.
    const fromRetry = log.slice(log.indexOf('press retry') + 1);
    expect(fromRetry.indexOf('UI buy+')).toBeGreaterThan(fromRetry.lastIndexOf('GET passes'));
    expect(log.filter((e) => e === 'UI buy+')).toHaveLength(1);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('h. purchase_invalid on open, a 200 on Try again whose acknowledge fails: reopening sends it again and acknowledges it', async () => {
    list = [androidTx('tok-bad', false)];
    let calls = 0;
    server.activate = () => {
      calls += 1;
      if (calls === 1) return { status: 400, body: errorBody('purchase_invalid') };
      if (calls === 2) return applyNew(basicSpace);
      return { status: 200, body: appliedBody(basicSpace, 'already-applied') };
    };
    await saveCopy();
    const first = renderOwner();
    expect(await screen.findByText(en.clubPassNotApplied)).toBeInTheDocument();
    await settle();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-bad',
    ]);

    ackFails = true;
    pressRetry();
    await waitFor(() => expect(count('store acknowledge tok-bad failed')).toBe(1));
    // The 200 applied it: the new end date and Buy, with no not-applied row.
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-bad',
      'store getPurchases',
      'POST activate android:tok-bad',
      'store acknowledge tok-bad failed',
      'GET passes',
      'store getProduct',
    ]);
    expect(list[0]!.isAcknowledged).toBe(false);

    first.unmount();
    ackFails = false;
    log.push('press reopen');
    renderOwner();
    await waitFor(() => expect(count('store acknowledge tok-bad')).toBe(1));
    expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(log.slice(log.indexOf('press reopen') + 1).filter((e) => !e.startsWith('UI '))).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-bad',
      'store acknowledge tok-bad',
      // An open send answered already-applied re-reads nothing (as in scenario 3).
      'store getProduct',
    ]);
    expect(list[0]!.isAcknowledged).toBe(true);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  describe('c. a sheet whose call never settles', () => {
    // Fake clock and timers that still move with real time, so the screen's own waits run;
    // the test jumps them forward to the moment the purchase's outcome turns unknown.
    beforeEach(() => {
      vi.useFakeTimers({
        shouldAdvanceTime: true,
        toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      });
    });

    async function openSheetThatHangs() {
      const view = await openReady();
      await pressBuy();
      await waitFor(() => expect(sheets).toHaveLength(1));
      await settle();
      expect(screen.queryByRole('button', { name: BUY })).toBeNull();
      expect(screen.queryByRole('button', { name: PICKER })).toBeNull();
      return view;
    }

    it('at the 10-minute mark the pending row and Try again appear by themselves; nothing is read or sent', async () => {
      const view = await openSheetThatHangs();
      log.push('press wait');
      // The timers also move with real time, so the step before the mark stops well short
      // of it: a slow run cannot carry the clock past the mark before the checks below.
      const margin = 30_000;
      await act(async () => {
        vi.advanceTimersByTime(STORE_BACKSTOP_MS.interactive - margin);
      });
      // Before the mark: still no Buy, no row.
      expect(screen.queryByText(en.clubPassPendingStore)).toBeNull();
      expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();
      expect(screen.queryByRole('button', { name: BUY })).toBeNull();
      expect(screen.queryByRole('button', { name: PICKER })).toBeNull();

      await act(async () => {
        vi.advanceTimersByTime(margin + 200);
      });
      expect(screen.getByText(en.clubPassPendingStore)).toHaveAttribute('role', 'status');
      expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
      expect(
        screen.queryAllByRole('button', {
          name: /^(Buy for |Increase the member limit|Extend your pass)/,
        }),
      ).toHaveLength(0);
      // The timer redrew the screen and did nothing else.
      expect(log.slice(log.indexOf('press wait') + 1)).toEqual([]);
      expect(wire()).toEqual([
        'GET owner',
        'GET passes',
        'store getPurchases',
        'store getProduct',
        'store getPurchases',
        'store purchaseProduct',
      ]);
      expect(sheets).toHaveLength(1);

      view.unmount();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("g. a screen opened while an earlier mount's sheet is open: the clock only redraws; Try again reads and sends; the settle sends nothing more", async () => {
      const earlier = await openSheetThatHangs();
      earlier.unmount();
      log.push('press reopen');
      const view = renderOwner();
      await waitFor(() => expect(count('GET passes')).toBe(2));
      await settle();
      // The open send is held back while the purchase is in progress.
      expect(
        screen
          .queryAllByRole('button', { name: /^Buy for / })
          .filter((b) => !(b as HTMLButtonElement).disabled),
      ).toHaveLength(0);
      expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();
      expect(log.slice(log.indexOf('press reopen') + 1)).toEqual(['GET owner', 'GET passes']);

      log.push('press wait');
      await act(async () => {
        vi.advanceTimersByTime(STORE_BACKSTOP_MS.interactive + 200);
      });
      expect(screen.getByText(en.clubPassPendingStore)).toHaveAttribute('role', 'status');
      expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
      expect(
        screen.queryAllByRole('button', {
          name: /^(Buy for |Increase the member limit|Extend your pass)/,
        }),
      ).toHaveLength(0);
      // The clock redrew the screen; it read and sent nothing.
      expect(log.slice(log.indexOf('press wait') + 1)).toEqual([]);

      // Play lists the purchase though the sheet's call has not returned.
      list.push(androidTx('tok-new', false));
      pressRetry();
      expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
      await screen.findByRole('button', { name: PICKER });
      await settle();
      expect(log.slice(log.indexOf('press retry') + 1).filter((e) => !e.startsWith('UI '))).toEqual(
        [
          'store getPurchases',
          'POST activate android:tok-new',
          'store acknowledge tok-new',
          'GET passes',
          'store getProduct',
        ],
      );

      log.push('press settle');
      await act(async () => sheets[0]!.resolve(androidTx('tok-new', false)));
      await settle();
      await settle();
      expect(
        log.slice(log.indexOf('press settle') + 1).filter((e) => !e.startsWith('UI ')),
      ).toEqual([]);
      expect(count('POST activate android:tok-new')).toBe(1);
      expect(count('store getPurchases')).toBe(3);
      expect(enabledBuy()).toHaveLength(1);
      expect(screen.queryByText(en.clubPassPendingStore)).toBeNull();

      view.unmount();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('unmounted before the mark: the screen leaves no timer of its own, and nothing is read or sent', async () => {
      const view = await openSheetThatHangs();
      // The screen's redraw timer and the store queue's backstop for the open sheet.
      const withScreen = vi.getTimerCount();
      view.unmount();
      log.push('press unmount');
      expect(vi.getTimerCount()).toBe(withScreen - 1);
      await act(async () => {
        vi.advanceTimersByTime(STORE_BACKSTOP_MS.interactive + 1_000);
      });
      expect(vi.getTimerCount()).toBe(0);
      expect(log.slice(log.indexOf('press unmount') + 1)).toEqual([]);
    });
  });

  it('d. preconsume finds the held pass revoked; it is consumed; Cancel in the sheet: the owner and the pass state are read again', async () => {
    server.space = basicSpace;
    server.view = passesAfterPurchase;
    list = [androidTx('tok-old', true)];
    server.activate = (body) => {
      if (!body.preconsume)
        return { status: 200, body: appliedBody(basicSpace, 'already-applied') };
      // Refunded since the screen opened: the contract is back to its Trial.
      server.space = trialSpace;
      server.view = passesOpenTrial;
      return { status: 409, body: errorBody('pass_revoked') };
    };
    await openReady();
    expect(screen.getByText(endLine(PASS_END))).toBeInTheDocument();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await settle();
    expect(plugin.consumePurchase).toHaveBeenCalledOnce();
    expect(enabledBuy()).toHaveLength(0);
    await act(async () => sheets[0]!.reject(new Error('cancelled')));
    expect(await screen.findByText(en.clubTrialNoExpiry)).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(screen.queryByText(endLine(PASS_END))).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate android:tok-old',
      'store getProduct',
      'store getPurchases',
      'POST activate android:tok-old preconsume',
      'store consume tok-old',
      'store purchaseProduct',
      'store getPurchases',
      'GET owner',
      'GET passes',
    ]);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expectNoBuyUntilFreshRead();
  });
});

// ---- Check earlier purchases ---------------------------------------------

/** Another contract's binding: the space whose owner key was lost. */
const LOST_BINDING = '7A1B2C3D-4E5F-4A6B-8C7D-9E0F1A2B3C4D';
const iosTxFor = (id: string, binding: string) => ({ ...iosTx(id), appAccountToken: binding });
const androidTxFor = (token: string, acknowledged: boolean, binding: string) => ({
  ...androidTx(token, acknowledged),
  appAccountToken: binding,
});
const checkButton = () => screen.queryByRole('button', { name: en.clubPassCheck });
const anyBuy = () =>
  screen.queryAllByRole('button', {
    name: /^(Buy for |Increase the member limit|Extend your pass)/,
  });
/** The requests and plugin calls after the last time the test logged `mark`. */
const since = (mark: string) =>
  log
    .slice(log.lastIndexOf(mark) + 1)
    .filter((e) => !e.startsWith('UI ') && !e.startsWith('press '));
/** Every line a finished check may leave. */
const RECOVER_LINES = [
  en.clubPassNotFound,
  en.clubPassRevoked,
  en.clubPassRecoverLimited,
  en.clubPassProofStale,
  en.clubPassRecoverUnavailable,
  en.clubPassPendingStore,
  en.clubErr_generic,
  en.clubVersionMismatch,
];

/** `recover` answers 200 with a new key; the server shows the recovered space from then on. */
function recoverTo(space: SpaceBody, view: unknown) {
  server.recover = () => {
    server.space = space;
    server.view = view;
    return { status: 200, body: recovered };
  };
}

/** Watches what storage is asked to write, from now until `stop`. */
function watchWrites() {
  const spy = vi.spyOn(Storage.prototype, 'setItem');
  return {
    saw: (text: string) => spy.mock.calls.some(([, value]) => String(value).includes(text)),
    stop: () => spy.mockRestore(),
  };
}

/** Opens the owner screen with no key stored and waits for the entry. */
async function openKeyless() {
  const view = renderOwner();
  await screen.findByRole('button', { name: en.clubPassCheck }, { timeout: 5_000 });
  await settle();
  return view;
}

/** Check, and wait for the confirmation. */
async function pressCheck() {
  log.push('press check');
  fireEvent.click(await screen.findByRole('button', { name: en.clubPassCheck }));
  await screen.findByText(en.clubPassRestoreConfirm);
}

function pressIssue() {
  log.push('press issue');
  fireEvent.click(screen.getByRole('button', { name: en.clubPassRestoreAction }));
}

/** Unmounts the screen and opens it again; waits for its own reads of the owner and the passes. */
async function reopen(view: ReturnType<typeof renderOwner>) {
  view.unmount();
  log.push('press reopen');
  const next = renderOwner();
  await waitFor(() => expect(since('press reopen')).toEqual(['GET owner', 'GET passes']));
  await settle();
  return next;
}

/** A second round inside one test: what the test hooks clear between tests. */
async function restart() {
  await settle();
  observer?.disconnect();
  cleanup();
  resetPassFlowForTesting();
  resetRecoverForTesting();
  resetStoreQueueForTesting();
  localStorage.clear();
  log = [];
  auths = [];
  ownerAuths = [];
  recoverAuths = [];
  list = [];
  sheets = [];
  restores = [];
  restoreBrings = [];
  holdRestore = false;
  holds.owner = [];
  holds.passes = [];
  holds.activate = [];
  holds.recover = [];
  server.space = trialSpace;
  server.view = passesOpenTrial;
  server.activate = () => applyNew(basicSpace);
  server.recover = () => ({ status: 404, body: errorBody('pass_not_found') });
  watchBuy();
}

describe('Check earlier purchases', () => {
  it('iOS key-less: Check → Issue a new key → recover → the key is saved → GET /owner with the new key → the space', async () => {
    list = [iosTx('old')];
    recoverTo(basicSpace, passesAfterPurchase);
    server.activate = () => ({ status: 200, body: appliedBody(basicSpace, 'already-applied') });
    await openKeyless();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByText(en.clubPassRestoreNote)).toBeNull();
    // Nothing is read or sent before the owner presses.
    expect(wire()).toEqual([]);

    await pressCheck();
    // No key on the device: nothing to replace.
    expect(screen.queryByText(en.clubPassRestoreReplace)).toBeNull();
    expect(wire()).toEqual([]);

    pressIssue();
    expect(await screen.findByText(endLine(PASS_END), {}, { timeout: 5_000 })).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'store getPurchases',
      'POST recover ios:aaaa.bbbb.old',
      'GET owner',
      'GET passes',
      // The recovered space is opened as when its key is entered: its open send runs.
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.old',
      'store getProduct',
    ]);
    // The proof is the credential: no Authorization header (and no preconsume, above).
    expect(recoverAuths).toEqual([null]);
    expect(ownerAuths).toEqual([`Bearer ${RECOVERED_TOKEN}`]);
    expect(auths).toEqual([`Bearer ${RECOVERED_TOKEN}`]);
    expect(await loadManagedOwner()).toMatchObject({ origin: ORIGIN, ownerToken: RECOVERED_TOKEN });
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('iOS: an empty list restores once; one restorePurchases call', async () => {
    restoreBrings = [iosTx('old')];
    recoverTo(basicSpace, passesAfterPurchase);
    server.activate = () => ({ status: 200, body: appliedBody(basicSpace, 'already-applied') });
    await openKeyless();
    await pressCheck();
    pressIssue();
    expect(await screen.findByText(endLine(PASS_END), {}, { timeout: 5_000 })).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(wire()).toEqual([
      'store getPurchases',
      'store restorePurchases',
      'store getPurchases',
      'POST recover ios:aaaa.bbbb.old',
      'GET owner',
      'GET passes',
      'store getPurchases',
      'POST activate ios:aaaa.bbbb.old',
      'store getProduct',
    ]);
    expect(plugin.restorePurchases).toHaveBeenCalledOnce();
    expect(plugin.restorePurchases).toHaveBeenCalledWith();
    expect(await loadManagedOwner()).toMatchObject({ ownerToken: RECOVERED_TOKEN });
  });

  it('iOS: a restore that never settles ends at the limit with the generic line and Try again; Check and Buy are possible again', async () => {
    // Fake clock and timers that still move with real time, as in the purchase's 10 minutes.
    vi.useFakeTimers({
      shouldAdvanceTime: true,
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    holdRestore = true;
    await openReady();
    // A space with no club: the general entry under Buy.
    expect(screen.queryByText(en.clubPassRestoreNote)).toBeNull();
    await pressCheck();
    expect(screen.getByText(en.clubPassRestoreReplace)).toBeInTheDocument();
    pressIssue();
    await waitFor(() => expect(restores).toHaveLength(1));
    await settle();
    expect(screen.getByText(en.clubLoading)).toBeInTheDocument();
    expect(anyBuy()).toHaveLength(0);
    expect(checkButton()).toBeNull();

    log.push('press wait');
    // The timers also move with real time, so the step before the limit stops well short
    // of it: a slow run cannot carry the clock past the limit before the checks below.
    const margin = 30_000;
    await act(async () => {
      vi.advanceTimersByTime(STORE_BACKSTOP_MS.interactive - margin);
    });
    // Before the limit: still checking.
    expect(screen.getByText(en.clubLoading)).toBeInTheDocument();
    expect(anyBuy()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(margin + 200);
    });
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(en.clubErr_generic);
    expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
    expect(screen.queryByText(en.clubLoading)).toBeNull();
    expect(enabledBuy()).toHaveLength(1);
    // The limit only ended the wait: nothing was read or sent, no recover at all.
    expect(since('press wait')).toEqual([]);
    expect(wire()).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
      'store getPurchases',
      'store restorePurchases',
    ]);

    // The restore settles late: it is not read.
    log.push('press late');
    await act(async () => restores[0]!.resolve());
    await settle();
    expect(since('press late')).toEqual([]);
    expect(screen.getByRole('alert')).toHaveTextContent(en.clubErr_generic);

    // The check can run again: Try again reads the list again (and restores once).
    holdRestore = false;
    pressRetry();
    expect(await screen.findByText(en.clubPassNotFound)).toBeInTheDocument();
    await settle();
    expect(since('press retry')).toEqual([
      'store getPurchases',
      'store restorePurchases',
      'store getPurchases',
    ]);
    expect(screen.getByRole('button', { name: en.clubPassCheck })).toBeEnabled();

    // And Buy opens the sheet.
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(since('press confirm')).toEqual(['store getPurchases', 'store purchaseProduct']);
    expect(count('POST recover ios:aaaa.bbbb.old')).toBe(0);
  });

  it('Android: Y applied elsewhere → Check earlier purchases → X → opened in the same launch → P is sent and acknowledged', async () => {
    device.platform = 'android';
    // P was bought for space X, whose key is lost; the screen shows space Y.
    list = [androidTxFor('tok-p', false, LOST_BINDING)];
    server.activate = (_body, auth) =>
      auth === `Bearer ${RECOVERED_TOKEN}`
        ? { status: 200, body: appliedBody(basicSpace, 'already-applied') }
        : { status: 409, body: boundElsewhereBody(true) };
    recoverTo(basicSpace, { ...passesAfterPurchase, binding: LOST_BINDING });
    await openReady();
    expect(count('POST activate android:tok-p')).toBe(1);

    await pressBuy();
    expect(await screen.findByText(en.clubPassElsewhere)).toBeInTheDocument();
    await settle();
    expect(screen.getByText(en.clubPassElsewhereCheckNote)).toBeInTheDocument();
    const choiceRow = screen.getByRole('button', { name: en.clubPassBuyHere }).parentElement!;
    expect(
      within(choiceRow)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([en.clubPassCheck, en.clubPassBuyHere, 'Cancel']);
    log.push('press check');
    fireEvent.click(within(choiceRow).getByRole('button', { name: en.clubPassCheck }));
    await screen.findByText(en.clubPassRestoreConfirm);
    // Y's key is on the device: the confirmation says it will be replaced.
    expect(screen.getByText(en.clubPassRestoreReplace)).toBeInTheDocument();

    pressIssue();
    expect(await screen.findByText(endLine(PASS_END), {}, { timeout: 5_000 })).toBeInTheDocument();
    await screen.findByRole('button', { name: PICKER });
    await settle();
    expect(since('press issue')).toEqual([
      'store getPurchases',
      'POST recover android:tok-p',
      'GET owner',
      'GET passes',
      // A new key forgets the answers Y got: P is sent again, under X's key.
      'store getPurchases',
      'POST activate android:tok-p',
      'store acknowledge tok-p',
      // The price this screen read for Y is the product's: it is not read again.
    ]);
    expect(count('store getProduct')).toBe(1);
    expect(recoverAuths).toEqual([null]);
    expect(auths[auths.length - 1]).toBe(`Bearer ${RECOVERED_TOKEN}`);
    expect(ownerAuths[ownerAuths.length - 1]).toBe(`Bearer ${RECOVERED_TOKEN}`);
    expect(list[0]!.isAcknowledged).toBe(true);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(screen.queryByText(en.clubPassElsewhere)).toBeNull();
    expect(await loadManagedOwner()).toMatchObject({ origin: ORIGIN, ownerToken: RECOVERED_TOKEN });
  });

  it('mount → press → unmount → mount: recovering, no Check, no Buy; no second recover request (both OSes)', async () => {
    for (const platform of ['ios', 'android'] as const) {
      if (platform === 'android') await restart();
      device.platform = platform;
      list = [
        platform === 'ios'
          ? iosTxFor('lost', LOST_BINDING)
          : androidTxFor('tok-lost', true, LOST_BINDING),
      ];
      // Android sends what Play lists on open; this purchase belongs to the lost space.
      server.activate = () => ({ status: 409, body: boundElsewhereBody(true) });
      const request =
        platform === 'ios' ? 'POST recover ios:aaaa.bbbb.lost' : 'POST recover android:tok-lost';
      const first = await openReady();
      await pressCheck();
      const release = holdNext('recover');
      pressIssue();
      await waitFor(() => expect(count(request)).toBe(1));

      await reopen(first);
      expect(screen.getByText(en.clubLoading)).toBeInTheDocument();
      expect(checkButton()).toBeNull();
      expect(anyBuy()).toHaveLength(0);

      release();
      expect(await screen.findByText(en.clubPassNotFound)).toBeInTheDocument();
      await settle();
      expect(log.filter((e) => e.startsWith('POST recover'))).toEqual([request]);
      // The open send held back for the check stays held after a line: no Buy.
      expect(since('press reopen')).toEqual(['GET owner', 'GET passes']);
      expect(anyBuy()).toHaveLength(0);
    }
  });

  it('unmount during the request, then the 200: the new key is in storage', async () => {
    list = [iosTx('old')];
    recoverTo(basicSpace, passesAfterPurchase);
    const view = await openKeyless();
    await pressCheck();
    const release = holdNext('recover');
    pressIssue();
    await waitFor(() => expect(count('POST recover ios:aaaa.bbbb.old')).toBe(1));
    view.unmount();
    log.push('press unmount');
    const writes = watchWrites();
    try {
      release();
      await waitFor(async () =>
        expect((await loadManagedOwner())?.ownerToken).toBe(RECOVERED_TOKEN),
      );
      await settle();
      expect(writes.saw(RECOVERED_TOKEN)).toBe(true);
    } finally {
      writes.stop();
    }
    // Saved as a fresh owner: no Trial mark, no benefit until the new key is verified.
    expect(await loadManagedOwner()).toEqual({ origin: ORIGIN, ownerToken: RECOVERED_TOKEN });
    // No screen: nothing more is read or sent.
    expect(since('press unmount')).toEqual([]);
  });

  it('Reset during the request with a stored key, and without one: the new key is not written', async () => {
    for (const stored of [true, false]) {
      if (!stored) await restart();
      list = [stored ? iosTxFor('lost', LOST_BINDING) : iosTx('lost')];
      recoverTo(basicSpace, passesAfterPurchase);
      if (stored) await openReady();
      else await openKeyless();
      await pressCheck();
      const release = holdNext('recover');
      pressIssue();
      await waitFor(() => expect(count('POST recover ios:aaaa.bbbb.lost')).toBe(1));
      const writes = watchWrites();
      try {
        log.push('press reset');
        await act(() => clearLocalData([STORAGE_KEYS.club]));
        release();
        await waitFor(() => expect(checkButton()).not.toBeNull());
        await settle();
        expect(writes.saw(RECOVERED_TOKEN)).toBe(false);
      } finally {
        writes.stop();
      }
      expect(await loadManagedOwner()).toBeNull();
      expect(await loadRaw(STORAGE_KEYS.club)).toBeNull();
      // Nothing is read with the new key, and the screen shows no line for it.
      expect(since('press reset')).toEqual([]);
      expect(ownerAuths).not.toContain(`Bearer ${RECOVERED_TOKEN}`);
      for (const text of RECOVER_LINES) expect(screen.queryByText(text)).toBeNull();
    }
  });

  it('a key saved from outside this screen during the request: the recovered key is dropped and nothing is shown', async () => {
    const typed = { origin: ORIGIN, ownerToken: 'c'.repeat(64) };
    list = [iosTx('old')];
    recoverTo(basicSpace, passesAfterPurchase);
    await openKeyless();
    await pressCheck();
    const release = holdNext('recover');
    pressIssue();
    await waitFor(() => expect(count('POST recover ios:aaaa.bbbb.old')).toBe(1));
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    expect(screen.getByRole('button', { name: en.clubTrialStart })).toBeDisabled();
    log.push('press save');
    await act(() => saveManagedOwner(typed));
    const writes = watchWrites();
    try {
      release();
      await waitFor(() => expect(checkButton()).not.toBeNull());
      await settle();
      expect(writes.saw(RECOVERED_TOKEN)).toBe(false);
    } finally {
      writes.stop();
    }
    expect(await loadManagedOwner()).toEqual(typed);
    expect(since('press save')).toEqual([]);
    expect(screen.queryByRole('alert')).toBeNull();
    for (const text of RECOVER_LINES) expect(screen.queryByText(text)).toBeNull();
  });

  it('a purchase in progress: no Check on any screen; a recover in progress: no Buy', async () => {
    list = [iosTxFor('lost', LOST_BINDING)];
    const first = await openReady();
    expect(checkButton()).not.toBeNull();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await settle();
    expect(checkButton()).toBeNull();
    const second = await reopen(first);
    expect(checkButton()).toBeNull();
    // The owner closes the sheet: the purchase is over, Check comes back.
    await act(async () => sheets[0]!.reject(new Error('cancelled')));
    await screen.findByRole('button', { name: en.clubPassCheck }, { timeout: 5_000 });
    await settle();

    await pressCheck();
    const release = holdNext('recover');
    pressIssue();
    await waitFor(() => expect(count('POST recover ios:aaaa.bbbb.lost')).toBe(1));
    await settle();
    expect(anyBuy()).toHaveLength(0);
    await reopen(second);
    expect(anyBuy()).toHaveLength(0);
    expect(checkButton()).toBeNull();
    release();
    expect(await screen.findByText(en.clubPassNotFound)).toBeInTheDocument();
    await settle();
    expect(plugin.purchaseProduct).toHaveBeenCalledOnce();
  });
});

describe('Web', () => {
  it('11. the Web build calls no plugin and shows no Buy', async () => {
    vi.stubEnv('MODE', 'web');
    device.platform = 'ios';
    await saveCopy();
    renderOwner();
    await waitFor(() => expect(wire()).toEqual(['GET owner']));
    expect(screen.queryByText(en.clubPassWebNote)).toBeNull();
    await settle();
    expect(wire()).toEqual(['GET owner']);
    expect(
      screen.queryAllByRole('button', {
        name: /^(Buy for |Increase the member limit|Extend your pass)/,
      }),
    ).toHaveLength(0);
    for (const fn of Object.values(plugin)) expect(fn).not.toHaveBeenCalled();
  });

  it('no Check, no restorePurchases, no recover request', async () => {
    vi.stubEnv('MODE', 'web');
    device.platform = 'ios';
    // A key-less screen: the place the check is offered first in the app.
    const keyless = renderOwner();
    expect(screen.queryByLabelText('Owner key')).toBeNull();
    await settle();
    await settle();
    expect(checkButton()).toBeNull();
    expect(screen.queryByText(en.clubPassRestoreNote)).toBeNull();
    keyless.unmount();

    // A space with no club.
    await saveCopy();
    renderOwner();
    await waitFor(() => expect(wire()).toEqual(['GET owner']));
    expect(screen.queryByText(en.clubPassWebNote)).toBeNull();
    await settle();
    expect(checkButton()).toBeNull();
    expect(screen.queryByText(en.clubPassRestoreNote)).toBeNull();
    expect(wire()).toEqual(['GET owner']);
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    for (const fn of Object.values(plugin)) expect(fn).not.toHaveBeenCalled();
    expect(recoverAuths).toEqual([]);
  });
});
