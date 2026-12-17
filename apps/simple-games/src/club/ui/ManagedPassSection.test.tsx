/**
 * The pass section draws each state of useManagedPass and nothing more
 * (docs/architecture/managed-clubs.md §9 「売るもの」): the rows in order, the
 * confirmation card, focus moves, the busy guard, and no entry of the earlier
 * purchase check, which this app version does not have.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useState } from 'react';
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
import { ManagedPassSection } from './ManagedPassSection';
import type { ManagedPass, PassSectionState } from './useManagedPass';

vi.mock('@/ui/openExternal', () => ({ openExternal: vi.fn() }));

const en = catalogs.en;
const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name]));
const BUY = fill(en.clubPassBuy, { price: '$9.99' });
const TITLE = fill(en.clubPassTitle, { months: 12 });
const ADDS = fill(en.clubPassAdds, { months: 12 });

function makePass(state: PassSectionState, busy = false): ManagedPass {
  return {
    state,
    busy,
    openConfirm: vi.fn(),
    cancelConfirm: vi.fn(),
    buy: vi.fn(),
    buyHere: vi.fn(),
    cancelChoice: vi.fn(),
    retry: vi.fn(),
    recover: { kind: 'none' },
    recoverBusy: false,
    openRecover: vi.fn(),
    cancelRecover: vi.fn(),
    startRecover: vi.fn(),
    retryRecover: vi.fn(),
  };
}

function Section(props: { pass: ManagedPass; plan: 'trial' | 'basic'; lapsedBasic: boolean }) {
  const { t } = useSettings();
  return <ManagedPassSection {...props} t={t} />;
}

function show(
  state: PassSectionState,
  { plan = 'trial', lapsedBasic = false, busy = false } = {} as {
    plan?: 'trial' | 'basic';
    lapsedBasic?: boolean;
    busy?: boolean;
  },
) {
  const pass = makePass(state, busy);
  const view = render(
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <Section pass={pass} plan={plan} lapsedBasic={lapsedBasic} />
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

  it.each<[string, 'trial' | 'basic', boolean, string[]]>([
    ['a Trial', 'trial', false, [TITLE, `[${BUY}]`]],
    ['a stopped Trial', 'trial', true, [TITLE, `[${BUY}]`]],
    ['an active Basic', 'basic', false, [ADDS, `[${BUY}]`]],
    ['a lapsed Basic', 'basic', true, [`[${BUY}]`]],
  ])('ready with a price, for %s', (_case, plan, lapsedBasic, expected) => {
    const { container } = show(
      { kind: 'ready', salesEnded: false, price: '$9.99' },
      { plan, lapsedBasic },
    );
    expect(drawn(container)).toEqual(expected);
    expect(screen.getByRole('button', { name: BUY })).toBeEnabled();
  });

  it('the store line’s Try again calls the hook', async () => {
    const { pass } = show({ kind: 'storeUnavailable' });
    await userEvent.setup().click(screen.getByRole('button', { name: en.clubPassRetry }));
    expect(pass.retry).toHaveBeenCalledOnce();
  });

  it('purchasing with a price keeps the row with its button disabled', () => {
    const { container } = show({ kind: 'purchasing', price: '$9.99' });
    expect(drawn(container)).toEqual([TITLE, `[${BUY}]`]);
    expect(screen.getByRole('button', { name: BUY })).toBeDisabled();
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
      en.clubPassMembers,
      fill(en.clubPassAfter, { members: 5 }),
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

  it('opening moves to the heading, Cancel back to Buy, Buy to the section', async () => {
    const { container } = render(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Moving />
      </SettingsProvider>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: BUY }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: TITLE }));
    await user.click(screen.getByRole('button', { name: core.cancel }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: BUY }));
    await user.click(screen.getByRole('button', { name: BUY }));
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
    await userEvent.setup().click(screen.getByRole('button', { name: BUY }));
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

describe('the earlier purchase check is not in this version', () => {
  it('no state draws any of its lines', () => {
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

  it('no Club House source names its keys, and only useManagedPass.ts and src/club/pass/native/ name recoverFromStore (catalogs aside)', () => {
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
    const named = (text: string) =>
      [...EARLIER_PURCHASE_KEYS, 'recoverFromStore'].filter((word) => text.includes(word));
    // The native code defines the store call; the section's hook is its one caller.
    const hookFile = resolve(here, 'useManagedPass.ts');
    const allowed = (path: string, word: string) =>
      word === 'recoverFromStore' && (path === hookFile || path.startsWith(nativeDir + sep));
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
