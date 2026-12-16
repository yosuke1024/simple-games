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
import { settingsSchema } from '@/storage/schemas';
import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from '../../monetization/storeQueue';
import { resetPassFlowForTesting } from '../pass/native/flow';
import { formatEndDate } from '../pass/notice';
import { saveManagedOwner, saveVerifiedManagedOwner } from '../storage/connections';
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
type Kind = 'owner' | 'passes' | 'activate';

const PRICE = '$9.99';
const BUY = `Buy for ${PRICE}`;
const END2 = '2028-09-09T09:00:00.000Z';
const en = catalogs.en;
const endLine = (iso: string) => en.clubOwnerExpires.replace('{date}', formatEndDate(iso, 'en'));

const trialSpace = {
  owner: passesOpenTrial.owner,
  limits: { maxClubs: 1, maxMembersPerClub: 5 },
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
/** The Club server's state and its answer to `activate`. */
const server = {
  space: trialSpace as unknown,
  view: passesOpenTrial as unknown,
  activate: (_body: Record<string, unknown>): Reply | Promise<Reply> => applyNew(basicSpace),
};
const holds: Record<Kind, Deferred<void>[]> = { owner: [], passes: [], activate: [] };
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
  if (url.endsWith('/managed/owner')) kind = 'owner';
  else if (url.endsWith('/managed/passes')) kind = 'passes';
  else if (url.endsWith('/managed/passes/activate')) kind = 'activate';
  else throw new Error(`unexpected request ${method} ${url}`);
  let reply: Reply;
  if (kind === 'activate') {
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    auths.push((init.headers as Record<string, string>).Authorization ?? '');
    const proof = body.platform === 'ios' ? body.signedTransaction : body.purchaseToken;
    log.push(
      `POST activate ${String(body.platform)}:${String(proof)}${body.preconsume ? ' preconsume' : ''}`,
    );
    const gate = holds.activate.shift();
    if (gate) await gate.promise;
    reply = await server.activate(body);
  } else {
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
  screen.queryAllByRole('button', { name: BUY }).filter((b) => !(b as HTMLButtonElement).disabled);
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

/** Opens the owner screen with the saved key and waits for the ready Buy button. */
async function openReady() {
  await saveCopy();
  const view = renderOwner();
  // A wait, not an expectation: on a busy machine the open's reads take longer than 1 s.
  await screen.findByRole('button', { name: BUY }, { timeout: 5_000 });
  await settle();
  return view;
}

/** Buy, then the confirmation's Buy. */
async function pressBuy() {
  log.push('press buy');
  fireEvent.click(screen.getByRole('button', { name: BUY }));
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
  expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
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
  server.space = trialSpace;
  server.view = passesOpenTrial;
  server.activate = () => applyNew(basicSpace);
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
  vi.stubGlobal('fetch', vi.fn(router));
  watchBuy();
});

afterEach(() => {
  observer?.disconnect();
  observer = null;
  cleanup();
  resetPassFlowForTesting();
  resetStoreQueueForTesting();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// ---- scenarios -----------------------------------------------------------

describe('iOS', () => {
  it('1. happy path: Buy, the sheet, one activate, the new end date after one fresh read', async () => {
    await openReady();
    expect(wire()).toEqual(['GET owner', 'GET passes', 'store getPurchases', 'store getProduct']);
    expect(screen.getByText(en.clubTrialNoExpiry)).toBeInTheDocument();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(iosArgs);
    expect(enabledBuy()).toHaveLength(0);
    // While the sheet is open the spec's purchasing row (c5-spec §5.1) keeps the price
    // on a disabled Buy button: visible, never pressable.
    expect(screen.getByRole('button', { name: BUY })).toBeDisabled();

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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(en.clubPassSaved)).toBeNull();
    expect(screen.queryByText(en.clubPassNotApplied)).toBeNull();
    expect(screen.queryByText(en.clubLoading)).toBeNull();

    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(2));
    await act(async () => sheets[1]!.reject(new Error('Purchase cancelled')));
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    const first = screen.getByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
    await settle();
    expect(wire().slice(6)).toEqual([
      'GET owner',
      'GET passes',
      'store getPurchases',
      'store getProduct',
    ]);
    expect(count('POST activate ios:aaaa.bbbb.old')).toBe(1);
  });

  it('9. activate 401 during a purchase: the key form, with the purchase kept', async () => {
    server.activate = () => ({ status: 401, body: errorBody('unauthorized') });
    await openReady();
    await pressBuy();
    await waitFor(() => expect(sheets).toHaveLength(1));
    await act(async () => completeSheet(iosTx('new')));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.clubOwnerKeyInvalid);
    expect(screen.getByText(en.clubPassSaved)).toBeInTheDocument();
    expect(screen.getByLabelText(en.clubOwnerKey)).toHaveValue('');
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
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
    expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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
      expect(screen.getByRole('button', { name: BUY })).toBeDisabled();
      return view;
    }

    it('at the 10-minute mark the pending row and Try again appear by themselves; nothing is read or sent', async () => {
      const view = await openSheetThatHangs();
      log.push('press wait');
      await act(async () => {
        vi.advanceTimersByTime(STORE_BACKSTOP_MS.interactive - 1_000);
      });
      // Before the mark: still the disabled Buy, no row.
      expect(screen.queryByText(en.clubPassPendingStore)).toBeNull();
      expect(screen.queryByRole('button', { name: en.clubPassRetry })).toBeNull();
      expect(screen.getByRole('button', { name: BUY })).toBeDisabled();

      await act(async () => {
        vi.advanceTimersByTime(1_000 + 200);
      });
      expect(screen.getByText(en.clubPassPendingStore)).toHaveAttribute('role', 'status');
      expect(screen.getByRole('button', { name: en.clubPassRetry })).toBeEnabled();
      expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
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
      expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
      // The clock redrew the screen; it read and sent nothing.
      expect(log.slice(log.indexOf('press wait') + 1)).toEqual([]);

      // Play lists the purchase though the sheet's call has not returned.
      list.push(androidTx('tok-new', false));
      pressRetry();
      expect(await screen.findByText(endLine(PASS_END))).toBeInTheDocument();
      await screen.findByRole('button', { name: BUY });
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
    await screen.findByRole('button', { name: BUY });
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

describe('Web', () => {
  it('11. the Web build calls no plugin and shows no Buy', async () => {
    vi.stubEnv('MODE', 'web');
    device.platform = 'ios';
    await saveCopy();
    renderOwner();
    expect(await screen.findByText(en.clubPassWebNote)).toBeInTheDocument();
    await settle();
    expect(wire()).toEqual(['GET owner', 'GET passes']);
    expect(screen.queryAllByRole('button', { name: /^Buy for / })).toHaveLength(0);
    for (const fn of Object.values(plugin)) expect(fn).not.toHaveBeenCalled();
  });
});
