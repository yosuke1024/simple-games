/**
 * The pass section draws each state of useManagedPass and nothing more
 * (docs/architecture/managed-clubs.md §9 「売るもの」): the rows in order, the
 * confirmation card, focus moves and the busy guard. "Check earlier purchases"
 * (§9 「鍵をなくしたとき」) is drawn from `pass.recover` alone: its entry, its
 * confirmation and its result line, each in one place.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useEffect, useState, type RefObject } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_URL, TERMS_URL } from '@simple-games/brand';
import '../i18n';
import { catalogs } from '../i18n';
import { SettingsProvider, useSettings } from '@/state/SettingsContext';
import { en as core } from '@/i18n/locales/en';
import { settingsSchema } from '@/storage/schemas';
import { openExternal } from '@/ui/openExternal';
import { ManagedPassRecover } from './ManagedPassRecover';
import { ManagedPassSection } from './ManagedPassSection';
import type { ManagedPass, PassSectionState, RecoverLine, RecoverView } from './useManagedPass';

vi.mock('@/ui/openExternal', () => ({ openExternal: vi.fn() }));

const en = catalogs.en;
const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name]));
const PICKER = /^(Increase the member limit|Extend your pass)/;
const ANNUAL = '12-month pass $9.99';
const CAPACITY = `[${en.clubPassEntry}${fill(en.clubPassCapacity, { members: 50, clubs: 3 })}]`;
const BUY = fill(en.clubPassBuy, { price: '$9.99' });
const TITLE = fill(en.clubPassTitle, { months: 12 });
const ADDS = fill(en.clubPassAdds, { months: 12 });

function makePass(
  state: PassSectionState,
  busy = false,
  recover: RecoverView = { kind: 'none' },
  recoverBusy = false,
): ManagedPass {
  return {
    state,
    busy,
    previewPrices: vi.fn(),
    openConfirm: vi.fn(),
    cancelConfirm: vi.fn(),
    buy: vi.fn(),
    buyHere: vi.fn(),
    cancelChoice: vi.fn(),
    retry: vi.fn(),
    recover,
    recoverBusy,
    openRecover: vi.fn(),
    cancelRecover: vi.fn(),
    startRecover: vi.fn(),
    retryRecover: vi.fn(),
  };
}

function Section(props: {
  priorGraceDays?: number;
  lateWeek?: boolean;
  inGrace?: boolean;
  pass: ManagedPass;
  plan: 'trial' | 'basic';
  lapsedBasic: boolean;
}) {
  const { t } = useSettings();
  return <ManagedPassSection {...props} t={t} />;
}

function show(
  state: PassSectionState,
  {
    plan = 'trial',
    priorGraceDays,
    lateWeek,
    inGrace,
    lapsedBasic = false,
    busy = false,
    recover = { kind: 'none' },
    recoverBusy = false,
  } = {} as {
    priorGraceDays?: number;
    lateWeek?: boolean;
    inGrace?: boolean;
    plan?: 'trial' | 'basic';
    lapsedBasic?: boolean;
    busy?: boolean;
    recover?: RecoverView;
    recoverBusy?: boolean;
  },
) {
  const pass = makePass(state, busy, recover, recoverBusy);
  const view = render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <Section
        pass={pass}
        plan={plan}
        lapsedBasic={lapsedBasic}
        priorGraceDays={priorGraceDays}
        lateWeek={lateWeek}
        inGrace={inGrace}
      />
    </SettingsProvider>,
  );
  return { ...view, pass };
}

/** Every line and button the section drew, in order. */
const drawn = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('p, button, h2')).map((e) =>
    e.tagName === 'BUTTON' ? `[${e.textContent}]` : e.textContent,
  );

afterEach(() => {
  cleanup();
  vi.mocked(openExternal).mockClear();
});

describe('each state draws its row', () => {
  it.each<[string, PassSectionState]>([
    ['hidden', { kind: 'hidden' }],
    ['loading', { kind: 'loading' }],
    ['web without a line', { kind: 'web', line: null }],
    ['ready while the price is read', { kind: 'ready', salesEnded: false, price: null }],
  ])('%s: nothing', (_case, state) => {
    const { container } = show(state);
    expect(container).toBeEmptyDOMElement();
  });

  it.each<[string, PassSectionState, string[]]>([
    ['web guidance', { kind: 'web', line: 'clubPassWebNote' }, [en.clubPassWebNote]],
    ['web sales ended', { kind: 'web', line: 'clubPassSalesEnded' }, [en.clubPassSalesEnded]],
    ['syncing', { kind: 'syncing' }, [en.clubLoading]],
    ['refreshing', { kind: 'refreshing' }, [en.clubLoading]],
    ['checking', { kind: 'checking' }, [en.clubLoading]],
    ['consuming', { kind: 'consuming' }, [en.clubLoading]],
    ['applying', { kind: 'applying' }, [en.clubLoading]],
    ['purchasing without a price', { kind: 'purchasing', price: null }, [en.clubLoading]],
    [
      'loadFailed',
      { kind: 'loadFailed', code: 'internal_error' },
      [en.clubErr_generic, `[${en.clubPassRetry}]`],
    ],
    [
      'loadFailed, rate limited',
      { kind: 'loadFailed', code: 'rate_limited' },
      [en.clubErr_rate_limited, `[${en.clubPassRetry}]`],
    ],
    [
      'applyFailed, applied as far as known',
      { kind: 'applyFailed', code: 'unreachable', unapplied: false },
      [en.clubErr_unreachable, `[${en.clubPassRetry}]`],
    ],
    [
      'applyFailed, a purchase not confirmed',
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
      [en.clubErr_generic, en.clubPassSaved, `[${en.clubPassRetry}]`],
    ],
    ['unsupported', { kind: 'unsupported', saved: false }, [en.clubVersionMismatch]],
    [
      'unsupported, a purchase kept',
      { kind: 'unsupported', saved: true },
      [en.clubVersionMismatch, en.clubPassSaved],
    ],
    ['sales ended', { kind: 'ready', salesEnded: true, price: null }, [en.clubPassSalesEnded]],
    [
      'pending in the store',
      { kind: 'pendingStore' },
      [en.clubPassPendingStore, `[${en.clubPassRetry}]`],
    ],
    ['not applied', { kind: 'notApplied' }, [en.clubPassNotApplied, `[${en.clubPassRetry}]`]],
    [
      'store unavailable',
      { kind: 'storeUnavailable' },
      [en.clubPassStoreUnavailable, `[${en.clubPassRetry}]`],
    ],
    [
      'choice, may buy here',
      { kind: 'choice', canBuyHere: true },
      [
        en.clubPassElsewhere,
        en.clubPassElsewhereBuyNote,
        `[${en.clubPassBuyHere}]`,
        `[${core.cancel}]`,
      ],
    ],
    [
      'choice, may not buy here',
      { kind: 'choice', canBuyHere: false },
      [en.clubPassElsewhere, `[${core.cancel}]`],
    ],
  ])('%s', (_case, state, expected) => {
    const { container } = show(state);
    expect(drawn(container)).toEqual(expected);
  });

  it('the error rows are alerts, the waiting rows are status lines', () => {
    const failed = show({ kind: 'loadFailed', code: 'internal_error' });
    expect(screen.getByRole('alert')).toHaveTextContent(en.clubErr_generic);
    failed.unmount();
    const pending = show({ kind: 'pendingStore' });
    expect(screen.getByRole('status')).toHaveTextContent(en.clubPassPendingStore);
    pending.unmount();
    show({ kind: 'storeUnavailable' });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each<[string, PassSectionState, string]>([
    [
      'apply failed, applied as far as known',
      { kind: 'applyFailed', code: 'internal_error', unapplied: false },
      en.clubErr_generic,
    ],
    [
      'apply failed, a purchase not confirmed',
      { kind: 'applyFailed', code: 'unreachable', unapplied: true },
      en.clubErr_unreachable,
    ],
    ['unsupported', { kind: 'unsupported', saved: false }, en.clubVersionMismatch],
  ])('the error line of %s is an alert', (_case, state, text) => {
    show(state);
    expect(screen.getByRole('alert')).toHaveTextContent(text);
  });

  it('Cancel on the choice calls the hook', async () => {
    const { pass } = show({ kind: 'choice', canBuyHere: true });
    await userEvent.setup().click(screen.getByRole('button', { name: core.cancel }));
    expect(pass.cancelChoice).toHaveBeenCalledOnce();
    expect(pass.buyHere).not.toHaveBeenCalled();
  });

  it.each<[string, 'trial' | 'basic', boolean, string]>([
    ['a Trial', 'trial', false, en.clubPassEntry],
    ['a stopped Trial', 'trial', true, en.clubPassEntry],
    ['an active Basic', 'basic', false, en.clubPassExtend],
    ['a lapsed Basic', 'basic', true, en.clubPassEntry],
  ])('ready with a price, for %s', async (_case, plan, lapsedBasic, label) => {
    const { pass } = show(
      { kind: 'ready', salesEnded: false, price: '$9.99' },
      { plan, lapsedBasic },
    );
    const toggle = screen.getByRole('button', { name: PICKER });
    expect(toggle).toHaveTextContent(label);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: ANNUAL })).toBeNull();
    const user = userEvent.setup();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('button', { name: BUY })).toBeNull();
    await user.click(screen.getByRole('button', { name: ANNUAL }));
    expect(pass.openConfirm).toHaveBeenCalledOnce();
    expect(pass.buy).not.toHaveBeenCalled();
  });

  it('the store line’s Try again calls the hook', async () => {
    const { pass } = show({ kind: 'storeUnavailable' });
    await userEvent.setup().click(screen.getByRole('button', { name: en.clubPassRetry }));
    expect(pass.retry).toHaveBeenCalledOnce();
  });

  it('purchasing shows progress without another purchase button', () => {
    show({ kind: 'purchasing', price: '$9.99' });
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(screen.queryByRole('button', { name: BUY })).toBeNull();
  });

  it.each<[string, PassSectionState, string[]]>([
    ['pending', { kind: 'pendingStore' }, [en.clubPassPendingStore, `[${en.clubPassRetry}]`]],
    ['not applied', { kind: 'notApplied' }, [en.clubPassNotApplied, `[${en.clubPassRetry}]`]],
    [
      'store unavailable',
      { kind: 'storeUnavailable' },
      [en.clubPassStoreUnavailable, `[${en.clubPassRetry}]`],
    ],
    [
      'apply failed',
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
      [en.clubErr_generic, en.clubPassSaved, `[${en.clubPassRetry}]`],
    ],
    [
      'unsupported',
      { kind: 'unsupported', saved: true },
      [en.clubVersionMismatch, en.clubPassSaved],
    ],
  ])('purchase outcome unknown shows exactly the row of its line: %s', (_case, line, expected) => {
    const { container } = show({
      kind: 'purchaseUnknown',
      line: line as Extract<PassSectionState, { kind: 'pendingStore' }>,
    });
    expect(drawn(container)).toEqual(expected);
    expect(screen.queryByRole('button', { name: BUY })).toBeNull();
    expect(screen.queryByText(en.clubLoading)).toBeNull();
  });
});

describe('the confirmation card', () => {
  it.each([7, 30])('keeps %i days when a week is added before the paid end', (priorGraceDays) => {
    const selected = show(
      { kind: 'confirming', term: 'week', price: '$0.99' },
      { plan: 'basic', priorGraceDays },
    );
    expect(drawn(selected.container)).toContain(en.clubGraceStack);
    expect(drawn(selected.container)).toContain(fill(en.clubGraceInfo, { days: priorGraceDays }));
    expect(drawn(selected.container)).not.toContain(en.clubWeekGrace);
  });
  it('resets to one day after expiry and does not backdate an already elapsed week', () => {
    const selected = show(
      { kind: 'confirming', term: 'week', price: '$0.99' },
      { plan: 'basic', priorGraceDays: 30, lapsedBasic: true, inGrace: true, lateWeek: true },
    );
    expect(drawn(selected.container)).toContain(en.clubWeekGrace);
    expect(drawn(selected.container)).toContain(en.clubLateWeek);
    expect(drawn(selected.container)).not.toContain(en.clubWeekAdds);
    expect(drawn(selected.container)).not.toContain(en.clubGraceStack);
  });
  it('shows the two store prices, and only seven days of grace on the short card', async () => {
    const shortBuy = '30-day pass €0.99';
    const choices = show({ kind: 'ready', salesEnded: false, shortPrice: '€0.99', price: '$9.99' });
    await userEvent.setup().click(screen.getByRole('button', { name: PICKER }));
    expect(screen.getByRole('button', { name: ANNUAL })).toBeEnabled();
    await userEvent.setup().click(screen.getByRole('button', { name: shortBuy }));
    expect(choices.pass.openConfirm).toHaveBeenCalledWith('short');
    choices.unmount();
    const selected = show({ kind: 'confirming', price: '€0.99', term: 'short' });
    expect(drawn(selected.container)).toContain(fill(en.clubGraceInfo, { days: 7 }));
    expect(drawn(selected.container)).toContain(en.clubShortOnce);
    expect(drawn(selected.container)).not.toContain(TITLE);
  });
  const card = (plan: 'trial' | 'basic', lapsedBasic: boolean) =>
    show({ kind: 'confirming', price: '$9.99' }, { plan, lapsedBasic });

  it.each<[string, 'trial' | 'basic', boolean, boolean]>([
    ['a Trial', 'trial', false, false],
    ['an active Basic', 'basic', false, true],
    ['a lapsed Basic', 'basic', true, false],
  ])('in order, for %s', (_case, plan, lapsedBasic, adds) => {
    const { container } = card(plan, lapsedBasic);
    expect(drawn(container)).toEqual([
      TITLE,
      fill(en.clubPassWhat, { clubs: 3, members: 50 }),
      fill(en.clubPassOnce, { months: 12 }),
      ...(adds ? [ADDS] : []),
      fill(en.clubGraceInfo, { days: 30 }),
      en.clubPassMembers,
      fill(en.clubPassAfter, { members: 10 }),
      en.clubPassTermsNote,
      `[${core.termsOfUse}]`,
      `[${core.privacyPolicy}]`,
      `[${BUY}]`,
      `[${core.cancel}]`,
    ]);
    const section = container.querySelector('section.club-managed-card');
    expect(section).not.toBeNull();
    expect(screen.getByRole('region', { name: TITLE })).toBe(section);
  });

  it('the Terms and Privacy buttons open those pages', async () => {
    card('trial', false);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: core.termsOfUse }));
    await user.click(screen.getByRole('button', { name: core.privacyPolicy }));
    expect(vi.mocked(openExternal).mock.calls).toEqual([[TERMS_URL], [PRIVACY_URL]]);
  });

  it('Buy and Cancel call the hook', async () => {
    const { pass } = card('trial', false);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: BUY }));
    expect(pass.buy).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: core.cancel }));
    expect(pass.cancelConfirm).toHaveBeenCalledOnce();
  });
});

describe('focus', () => {
  /** A section whose actions move between the ready, confirming and purchasing states. */
  function Moving() {
    const { t } = useSettings();
    const [state, setState] = useState<PassSectionState>({
      kind: 'ready',
      salesEnded: false,
      price: '$9.99',
    });
    const pass = {
      ...makePass(state),
      openConfirm: () => setState({ kind: 'confirming', price: '$9.99' }),
      cancelConfirm: () => setState({ kind: 'ready', salesEnded: false, price: '$9.99' }),
      buy: () => setState({ kind: 'checking' }),
    };
    return <ManagedPassSection pass={pass} plan="trial" lapsedBasic={false} t={t} />;
  }

  it('opening moves to the heading, Cancel back to the chosen term, Buy to the section', async () => {
    const { container } = render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Moving />
      </SettingsProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: PICKER }));
    await user.click(screen.getByRole('button', { name: ANNUAL }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: TITLE }));
    await user.click(screen.getByRole('button', { name: core.cancel }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: ANNUAL }));
    await user.click(screen.getByRole('button', { name: ANNUAL }));
    await user.click(screen.getByRole('button', { name: BUY }));
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(document.activeElement).toBe(container.firstElementChild);
  });

  /** A section on the choice whose Buy here moves to the purchase's status line. */
  function Choosing() {
    const { t } = useSettings();
    const [state, setState] = useState<PassSectionState>({ kind: 'choice', canBuyHere: true });
    const pass = { ...makePass(state), buyHere: () => setState({ kind: 'checking' }) };
    return <ManagedPassSection pass={pass} plan="trial" lapsedBasic={false} t={t} />;
  }

  it('Buy here moves focus to the section', async () => {
    const { container } = render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Choosing />
      </SettingsProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: en.clubPassBuyHere }));
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(document.activeElement).toBe(container.firstElementChild);
  });

  it('focus moves once, not again on a later render', async () => {
    const tree = (
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Moving />
      </SettingsProvider>
    );
    const { rerender } = render(tree);
    await userEvent.setup().click(screen.getByRole('button', { name: PICKER }));
    await userEvent.setup().click(screen.getByRole('button', { name: ANNUAL }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: TITLE }));
    const terms = screen.getByRole('button', { name: core.termsOfUse });
    act(() => terms.focus());
    rerender(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Moving />
      </SettingsProvider>,
    );
    expect(document.activeElement).toBe(terms);
  });
});

describe('every button waits while the section is busy', () => {
  it.each<[string, PassSectionState]>([
    ['ready', { kind: 'ready', salesEnded: false, price: '$9.99' }],
    ['confirming', { kind: 'confirming', price: '$9.99' }],
    ['loadFailed', { kind: 'loadFailed', code: 'internal_error' }],
    ['applyFailed', { kind: 'applyFailed', code: 'internal_error', unapplied: true }],
    ['pending', { kind: 'pendingStore' }],
    ['not applied', { kind: 'notApplied' }],
    ['store unavailable', { kind: 'storeUnavailable' }],
    ['purchase outcome unknown', { kind: 'purchaseUnknown', line: { kind: 'pendingStore' } }],
    ['choice', { kind: 'choice', canBuyHere: true }],
  ])('%s', (_case, state) => {
    show(state, { busy: true });
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expect(button).toBeDisabled();
  });
});

const EARLIER_PURCHASE_KEYS = [
  'clubPassCheck',
  'clubPassRestoreNote',
  'clubPassElsewhereCheckNote',
  'clubPassRestoreConfirm',
  'clubPassRestoreReplace',
  'clubPassRestoreAction',
  'clubPassNotFound',
  'clubPassRevoked',
  'clubPassRecoverLimited',
  'clubPassProofStale',
  'clubPassRecoverUnavailable',
] as const;

const CHECK = en.clubPassCheck;
const ISSUE = en.clubPassRestoreAction;
const RETRY = en.clubPassRetry;

/** The view the hook hands over for a result line. */
const lineView = (line: RecoverLine, entry = false): RecoverView => ({
  kind: 'line',
  line,
  retry: line.kind === 'temporary' || line.kind === 'pendingStore',
  entry,
});

describe('the earlier purchase check is drawn only from pass.recover', () => {
  it('with recover none, no state draws any of its lines', () => {
    const states: PassSectionState[] = [
      { kind: 'ready', salesEnded: false, price: '$9.99' },
      { kind: 'ready', salesEnded: true, price: null },
      { kind: 'confirming', price: '$9.99' },
      { kind: 'choice', canBuyHere: true },
      { kind: 'choice', canBuyHere: false },
      { kind: 'loadFailed', code: 'internal_error' },
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
      { kind: 'unsupported', saved: true },
      { kind: 'pendingStore' },
      { kind: 'notApplied' },
      { kind: 'storeUnavailable' },
      { kind: 'purchaseUnknown', line: { kind: 'notApplied' } },
      { kind: 'recovering' },
    ];
    for (const state of states) {
      for (const plan of ['trial', 'basic'] as const) {
        const { container, unmount } = show(state, { plan });
        const text = container.textContent ?? '';
        for (const key of EARLIER_PURCHASE_KEYS) expect(text).not.toContain(en[key]);
        unmount();
      }
    }
  });

  it('the choice with an entry: Elsewhere, CheckNote, BuyNote; buttons Check, Buy here, Cancel', async () => {
    const may = show({ kind: 'choice', canBuyHere: true }, { recover: { kind: 'entry' } });
    expect(drawn(may.container)).toEqual([
      en.clubPassElsewhere,
      en.clubPassElsewhereCheckNote,
      en.clubPassElsewhereBuyNote,
      `[${CHECK}]`,
      `[${en.clubPassBuyHere}]`,
      `[${core.cancel}]`,
    ]);
    // The three buttons are one row of actions.
    expect(screen.getByRole('button', { name: CHECK }).parentElement).toBe(
      screen.getByRole('button', { name: core.cancel }).parentElement,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: CHECK }));
    expect(may.pass.openRecover).toHaveBeenCalledOnce();
    // Checking does not close the choice.
    expect(may.pass.cancelChoice).not.toHaveBeenCalled();
    expect(may.pass.buyHere).not.toHaveBeenCalled();
    may.unmount();
    const mayNot = show({ kind: 'choice', canBuyHere: false }, { recover: { kind: 'entry' } });
    expect(drawn(mayNot.container)).toEqual([
      en.clubPassElsewhere,
      en.clubPassElsewhereCheckNote,
      `[${CHECK}]`,
      `[${core.cancel}]`,
    ]);
  });

  it('the notApplied row with an entry: Check beside Try again', async () => {
    const { container, pass } = show({ kind: 'notApplied' }, { recover: { kind: 'entry' } });
    expect(drawn(container)).toEqual([en.clubPassNotApplied, `[${CHECK}]`, `[${RETRY}]`]);
    expect(screen.getByRole('button', { name: CHECK }).parentElement).toBe(
      screen.getByRole('button', { name: RETRY }).parentElement,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: RETRY }));
    // The row's Try again sends the purchase again; it is not the recover's.
    expect(pass.retry).toHaveBeenCalledOnce();
    expect(pass.retryRecover).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: CHECK }));
    expect(pass.openRecover).toHaveBeenCalledOnce();
  });

  it('the general entry: Check after the collapsed options', async () => {
    const { container, pass, unmount } = show(
      { kind: 'ready', salesEnded: false, price: '$9.99' },
      { recover: { kind: 'entry' } },
    );
    expect(drawn(container)).toEqual([CAPACITY, `[${CHECK}]`]);
    await userEvent.setup().click(screen.getByRole('button', { name: CHECK }));
    expect(pass.openRecover).toHaveBeenCalledOnce();
    expect(pass.openConfirm).not.toHaveBeenCalled();
    unmount();
    // Below any other row, and alone when the section has no row of its own.
    const ended = show(
      { kind: 'ready', salesEnded: true, price: null },
      { recover: { kind: 'entry' } },
    );
    expect(drawn(ended.container)).toEqual([en.clubPassSalesEnded, `[${CHECK}]`]);
    ended.unmount();
    const alone = show({ kind: 'hidden' }, { recover: { kind: 'entry' } });
    expect(drawn(alone.container)).toEqual([`[${CHECK}]`]);
  });

  /** A section whose recover view follows its own actions, as the hook's does. */
  function Recovering(props: { state: PassSectionState; recover: RecoverView }) {
    const { t } = useSettings();
    const [state, setState] = useState(props.state);
    const [recover, setRecover] = useState(props.recover);
    const pass = {
      ...makePass(state, false, recover),
      openRecover: () => setRecover({ kind: 'confirming', replace: false }),
      // From the entry under a line, the line does not come back: the general entry shows.
      cancelRecover: () => setRecover({ kind: 'entry' }),
      startRecover: () => {
        setState({ kind: 'recovering' });
        setRecover({ kind: 'recovering' });
      },
    };
    return <ManagedPassSection pass={pass} plan="trial" lapsedBasic={false} t={t} />;
  }
  const renderRecovering = (state: PassSectionState, recover: RecoverView) =>
    render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Recovering state={state} recover={recover} />
      </SettingsProvider>,
    );

  it('the confirmation: RestoreConfirm, RestoreReplace only with replace, Issue a new key and Cancel; focus moves to the card and back to Check', async () => {
    const ready: PassSectionState = { kind: 'ready', salesEnded: false, price: '$9.99' };
    // [the replace sentence shown]
    for (const replace of [false, true]) {
      const { container, pass, unmount } = show(ready, {
        recover: { kind: 'confirming', replace },
      });
      // The confirmation takes the body's place: no Buy row under it.
      expect(drawn(container)).toEqual([
        en.clubPassRestoreConfirm,
        ...(replace ? [en.clubPassRestoreReplace] : []),
        `[${ISSUE}]`,
        `[${core.cancel}]`,
      ]);
      const card = container.querySelector('section.club-managed-card');
      expect(card).not.toBeNull();
      expect(screen.getByRole('region', { name: en.clubPassRestoreConfirm })).toBe(card);
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: ISSUE }));
      expect(pass.startRecover).toHaveBeenCalledOnce();
      await user.click(screen.getByRole('button', { name: core.cancel }));
      expect(pass.cancelRecover).toHaveBeenCalledOnce();
      expect(pass.buy).not.toHaveBeenCalled();
      expect(pass.cancelConfirm).not.toHaveBeenCalled();
      unmount();
    }

    // The general entry: Check → the card, Cancel → Check, Issue a new key → the section.
    const general = renderRecovering(ready, { kind: 'entry' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: CHECK }));
    expect(document.activeElement).toBe(
      screen.getByRole('region', { name: en.clubPassRestoreConfirm }),
    );
    await user.click(screen.getByRole('button', { name: core.cancel }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: CHECK }));
    await user.click(screen.getByRole('button', { name: CHECK }));
    await user.click(screen.getByRole('button', { name: ISSUE }));
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(document.activeElement).toBe(general.container.firstElementChild);
    general.unmount();

    // Check inside the choice: back to that same button.
    renderRecovering({ kind: 'choice', canBuyHere: true }, { kind: 'entry' });
    await user.click(screen.getByRole('button', { name: CHECK }));
    expect(document.activeElement).toBe(
      screen.getByRole('region', { name: en.clubPassRestoreConfirm }),
    );
    await user.click(screen.getByRole('button', { name: core.cancel }));
    const inRow = screen.getByRole('button', { name: CHECK });
    expect(inRow.parentElement).toBe(
      screen.getByRole('button', { name: en.clubPassBuyHere }).parentElement,
    );
    expect(document.activeElement).toBe(inRow);
  });

  it.each<[string, RecoverLine, string[], 'alert' | 'status' | null]>([
    ['notFound', { kind: 'notFound' }, [en.clubPassNotFound], null],
    ['revoked', { kind: 'revoked' }, [en.clubPassRevoked], null],
    ['limited', { kind: 'limited' }, [en.clubPassRecoverLimited], null],
    ['proofStale', { kind: 'proofStale' }, [en.clubPassProofStale], null],
    ['unavailable', { kind: 'unavailable' }, [en.clubPassRecoverUnavailable], null],
    ['the version line', { kind: 'unsupported' }, [en.clubVersionMismatch], 'alert'],
    ['pendingStore', { kind: 'pendingStore' }, [en.clubPassPendingStore, `[${RETRY}]`], 'status'],
    [
      'temporary',
      { kind: 'temporary', code: 'internal_error' },
      [en.clubErr_generic, `[${RETRY}]`],
      'alert',
    ],
    [
      'temporary, rate limited',
      { kind: 'temporary', code: 'rate_limited' },
      [en.clubErr_rate_limited, `[${RETRY}]`],
      'alert',
    ],
  ])(
    "each line's text; Try again only on temporary and pendingStore; none on the version line: %s",
    async (_case, line, expected, role) => {
      const { container, pass } = show({ kind: 'hidden' }, { recover: lineView(line) });
      expect(drawn(container)).toEqual(expected);
      if (role) expect(screen.getByRole(role)).toHaveTextContent(expected[0]!);
      else {
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
      }
      const retry = screen.queryByRole('button', { name: RETRY });
      if (retry) {
        await userEvent.setup().click(retry);
        expect(pass.retryRecover).toHaveBeenCalledOnce();
        // The recover's Try again, not the section's.
        expect(pass.retry).not.toHaveBeenCalled();
      }
    },
  );

  it('a line with entry true draws RestoreNote and Check under it; Check moves focus to the card', async () => {
    const ready: PassSectionState = { kind: 'ready', salesEnded: false, price: '$9.99' };
    const shown = show(ready, { recover: lineView({ kind: 'notFound' }, true) });
    // The line above the section's own row, the entry right under the line.
    expect(drawn(shown.container)).toEqual([
      en.clubPassNotFound,
      en.clubPassRestoreNote,
      `[${CHECK}]`,
      CAPACITY,
    ]);
    expect(screen.getAllByRole('button', { name: CHECK })).toHaveLength(1);
    shown.unmount();
    const hidden = show({ kind: 'hidden' }, { recover: lineView({ kind: 'revoked' }, true) });
    expect(drawn(hidden.container)).toEqual([
      en.clubPassRevoked,
      en.clubPassRestoreNote,
      `[${CHECK}]`,
    ]);
    hidden.unmount();
    renderRecovering({ kind: 'hidden' }, lineView({ kind: 'limited' }, true));
    await userEvent.setup().click(screen.getByRole('button', { name: CHECK }));
    expect(document.activeElement).toBe(
      screen.getByRole('region', { name: en.clubPassRestoreConfirm }),
    );
  });

  it('a line with entry true over the choice or the notApplied row draws Check only inside that row', () => {
    const choice = show(
      { kind: 'choice', canBuyHere: true },
      { recover: lineView({ kind: 'notFound' }, true) },
    );
    expect(drawn(choice.container)).toEqual([
      en.clubPassNotFound,
      en.clubPassElsewhere,
      en.clubPassElsewhereCheckNote,
      en.clubPassElsewhereBuyNote,
      `[${CHECK}]`,
      `[${en.clubPassBuyHere}]`,
      `[${core.cancel}]`,
    ]);
    choice.unmount();
    const notApplied = show(
      { kind: 'notApplied' },
      { recover: lineView({ kind: 'proofStale' }, true) },
    );
    expect(drawn(notApplied.container)).toEqual([
      en.clubPassProofStale,
      en.clubPassNotApplied,
      `[${CHECK}]`,
      `[${RETRY}]`,
    ]);
  });

  it('recovering draws clubLoading and no Buy', () => {
    const { container } = show({ kind: 'recovering' }, { recover: { kind: 'recovering' } });
    expect(drawn(container)).toEqual([en.clubLoading]);
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it("recoverBusy disables Check, Issue a new key and the line's Try again, not Cancel", () => {
    const ready: PassSectionState = { kind: 'ready', salesEnded: false, price: '$9.99' };
    const entry = show(ready, { recover: { kind: 'entry' }, recoverBusy: true });
    expect(screen.getByRole('button', { name: CHECK })).toBeDisabled();
    // Only the recover's buttons follow recoverBusy.
    expect(screen.getByRole('button', { name: PICKER })).toBeEnabled();
    entry.unmount();

    const confirm = show(ready, {
      recover: { kind: 'confirming', replace: true },
      recoverBusy: true,
    });
    expect(screen.getByRole('button', { name: ISSUE })).toBeDisabled();
    expect(screen.getByRole('button', { name: core.cancel })).toBeEnabled();
    confirm.unmount();

    const line = show(
      { kind: 'hidden' },
      { recover: lineView({ kind: 'temporary', code: 'internal_error' }), recoverBusy: true },
    );
    expect(screen.getByRole('button', { name: RETRY })).toBeDisabled();
    line.unmount();

    const under = show(
      { kind: 'hidden' },
      { recover: lineView({ kind: 'notFound' }, true), recoverBusy: true },
    );
    expect(screen.getByRole('button', { name: CHECK })).toBeDisabled();
    under.unmount();

    const choice = show(
      { kind: 'choice', canBuyHere: true },
      { recover: { kind: 'entry' }, recoverBusy: true },
    );
    expect(screen.getByRole('button', { name: CHECK })).toBeDisabled();
    expect(screen.getByRole('button', { name: en.clubPassBuyHere })).toBeEnabled();
    expect(screen.getByRole('button', { name: core.cancel })).toBeEnabled();
    choice.unmount();

    show({ kind: 'notApplied' }, { recover: { kind: 'entry' }, recoverBusy: true });
    expect(screen.getByRole('button', { name: CHECK })).toBeDisabled();
    expect(screen.getByRole('button', { name: RETRY })).toBeEnabled();
  });
});

describe('focus around the earlier purchase check', () => {
  type Action = 'openRecover' | 'cancelRecover' | 'startRecover' | 'retryRecover';
  /**
   * The pass section, or the part a screen with no owner space shows, whose recover view
   * moves as each pressed action says; `drive` sets the view from outside, as the hook
   * does when a flight ends. A field after the part holds focus elsewhere.
   */
  function Driven(props: {
    keyLess: boolean;
    recover: RecoverView;
    on: Partial<Record<Action, RecoverView>>;
    drive: RefObject<((next: RecoverView) => void) | null>;
  }) {
    const { t } = useSettings();
    const [recover, setRecover] = useState(props.recover);
    const { drive } = props;
    useEffect(() => {
      drive.current = setRecover;
    }, [drive]);
    const pass = makePass({ kind: 'ready', salesEnded: false, price: '$9.99' }, false, recover);
    for (const action of Object.keys(props.on) as Action[]) {
      const next = props.on[action]!;
      pass[action] = () => setRecover(next);
    }
    return (
      <>
        {props.keyLess ? (
          <ManagedPassRecover pass={pass} t={t} />
        ) : (
          <ManagedPassSection pass={pass} plan="trial" lapsedBasic={false} t={t} />
        )}
        <input aria-label="Elsewhere" />
      </>
    );
  }
  function renderDriven(
    keyLess: boolean,
    recover: RecoverView,
    on: Partial<Record<Action, RecoverView>>,
  ) {
    const drive: RefObject<((next: RecoverView) => void) | null> = { current: null };
    const view = render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Driven keyLess={keyLess} recover={recover} on={on} drive={drive} />
      </SettingsProvider>,
    );
    return { ...view, drive: (next: RecoverView) => act(() => drive.current!(next)) };
  }
  const confirmCard = () => screen.getByRole('region', { name: en.clubPassRestoreConfirm });
  const where = [
    ['the pass section', false],
    ['a screen with no owner space', true],
  ] as const;

  it('a screen with no owner space: Check moves to the card, Cancel back to Check, Issue a new key to the part', async () => {
    const { container } = renderDriven(
      true,
      { kind: 'entry' },
      {
        openRecover: { kind: 'confirming', replace: false },
        cancelRecover: { kind: 'entry' },
        startRecover: { kind: 'recovering' },
      },
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: CHECK }));
    expect(document.activeElement).toBe(confirmCard());
    await user.click(screen.getByRole('button', { name: core.cancel }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: CHECK }));
    await user.click(screen.getByRole('button', { name: CHECK }));
    await user.click(screen.getByRole('button', { name: ISSUE }));
    expect(screen.getByRole('status')).toHaveTextContent(en.clubLoading);
    expect(document.activeElement).toBe(container.firstElementChild);
  });

  it.each(where)(
    'Try again on a line that opens the confirmation moves focus to the card: %s',
    async (_case, keyLess) => {
      renderDriven(keyLess, lineView({ kind: 'temporary', code: 'internal_error' }), {
        retryRecover: { kind: 'confirming', replace: true },
      });
      await userEvent.setup().click(screen.getByRole('button', { name: RETRY }));
      expect(document.activeElement).toBe(confirmCard());
    },
  );

  it.each(where)(
    'Try again that starts a recover at once moves no focus, and leaves none pending for a card drawn later: %s',
    async (_case, keyLess) => {
      const { drive } = renderDriven(
        keyLess,
        lineView({ kind: 'temporary', code: 'internal_error' }),
        { retryRecover: { kind: 'recovering' } },
      );
      await userEvent.setup().click(screen.getByRole('button', { name: RETRY }));
      expect(screen.queryByRole('button', { name: RETRY })).toBeNull();
      expect(document.activeElement).toBe(document.body);
      // The recover then stops for a confirmation the owner did not press here.
      drive({ kind: 'confirming', replace: true });
      expect(confirmCard()).toBeInTheDocument();
      expect(document.activeElement).toBe(document.body);
    },
  );

  it.each(where)(
    'Cancel that leaves no Check drawn does not pull focus to Check when it comes back later: %s',
    async (_case, keyLess) => {
      const { drive } = renderDriven(
        keyLess,
        { kind: 'confirming', replace: false },
        // The screen is busy: no entry is drawn after Cancel.
        { cancelRecover: { kind: 'none' } },
      );
      await userEvent.setup().click(screen.getByRole('button', { name: core.cancel }));
      expect(screen.queryByRole('button', { name: CHECK })).toBeNull();
      const elsewhere = screen.getByLabelText('Elsewhere');
      act(() => elsewhere.focus());
      // The screen is free again: the entry comes back.
      drive({ kind: 'entry' });
      expect(screen.getByRole('button', { name: CHECK })).toBeInTheDocument();
      expect(document.activeElement).toBe(elsewhere);
    },
  );
});

describe('who names the earlier purchase check', () => {
  it('its keys are named only by ManagedPassRecover.tsx and ManagedPassSection.tsx (catalogs aside), and recoverFromStore only by useManagedPass.ts and src/club/pass/native/', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = resolve(here, '..', '..');
    const club = resolve(src, 'club');
    const catalogDir = resolve(club, 'i18n');
    const nativeDir = resolve(club, 'pass', 'native');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(path);
      }
    };
    walk(club);
    expect(files).toContain(resolve(here, 'ManagedPassSection.tsx'));
    expect(files).toContain(resolve(here, 'useManagedPass.ts'));
    expect(files).toContain(resolve(here, 'ManagedPassRecover.tsx'));
    const named = (text: string) =>
      [...EARLIER_PURCHASE_KEYS, 'recoverFromStore'].filter((word) => text.includes(word));
    // The native code defines the store call; the section's hook is its one caller. The
    // two owner screen parts that draw the check are the only ones that name its keys.
    const hookFile = resolve(here, 'useManagedPass.ts');
    const drawers = [
      resolve(here, 'ManagedPassRecover.tsx'),
      resolve(here, 'ManagedPassSection.tsx'),
    ];
    const allowed = (path: string, word: string) =>
      word === 'recoverFromStore'
        ? path === hookFile || path.startsWith(nativeDir + sep)
        : drawers.includes(path);
    const offenders = files
      .filter((path) => dirname(path) !== catalogDir)
      .flatMap((path) =>
        named(readFileSync(path, 'utf8'))
          .filter((word) => !allowed(path, word))
          .map((word) => `${relative(src, path).split(sep).join('/')}: ${word}`),
      );
    expect(offenders).toEqual([]);
    // Not blind: the store call is where the native code lives.
    expect(readFileSync(resolve(nativeDir, 'recover.ts'), 'utf8')).toContain('recoverFromStore');
    // The check sees what it looks for: the English catalog names them all.
    expect(named(readFileSync(resolve(catalogDir, 'en.ts'), 'utf8'))).toHaveLength(
      EARLIER_PURCHASE_KEYS.length,
    );
  });
});
