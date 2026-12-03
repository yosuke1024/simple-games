import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, capacitorMock, handles } = vi.hoisted(() => ({
  plugin: {
    isBillingSupported: vi.fn(),
    getPluginVersion: vi.fn(),
    getStorefront: vi.fn(),
    getProduct: vi.fn(),
    getProducts: vi.fn(),
    purchaseProduct: vi.fn(),
    getPurchases: vi.fn(),
    restorePurchases: vi.fn(),
    acknowledgePurchase: vi.fn(),
    consumePurchase: vi.fn(),
    addListener: vi.fn(),
  },
  capacitorMock: { platform: 'android' as string },
  handles: [] as { eventName: string; remove: ReturnType<typeof vi.fn> }[],
}));

vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => capacitorMock.platform },
}));

vi.mock('@capacitor/app', () => ({
  App: { getInfo: vi.fn(() => Promise.resolve({ version: 'test', build: '1' })) },
}));

const { saveBackupFile } = vi.hoisted(() => ({
  saveBackupFile: vi.fn((_name: string, _text: string) => Promise.resolve(true)),
}));

vi.mock('../backup/file', () => ({ saveBackupFile }));

import PassLab from './PassLab';
import {
  BINDING_UPPER,
  OTHER_PRODUCT_ID,
  PASS_PRODUCT_ID,
  append,
  forgetLogMemoryForTesting,
  getEntries,
  getFlight,
  resetFlightForTesting,
} from './lab';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function actionButtons(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-action]'));
}

function lastEntry() {
  const entries = getEntries();
  return entries[entries.length - 1]!;
}

function renderLab(platform: string) {
  capacitorMock.platform = platform;
  return render(<PassLab onBack={() => undefined} startGraceMs={0} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  handles.length = 0;
  localStorage.clear();
  forgetLogMemoryForTesting();
  resetFlightForTesting();
  plugin.addListener.mockImplementation((eventName: string) => {
    const handle = { eventName, remove: vi.fn(() => Promise.resolve()) };
    handles.push(handle);
    return Promise.resolve(handle);
  });
  plugin.purchaseProduct.mockResolvedValue({
    productIdentifier: PASS_PRODUCT_ID,
    transactionId: 'tx-1',
    purchaseDate: '2026-12-04T00:00:00Z',
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  forgetLogMemoryForTesting();
});

describe('purchase options', () => {
  it('Android with the box checked passes autoAcknowledgePurchases:false and the upper binding', async () => {
    renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    await waitFor(() => expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1));
    expect(plugin.purchaseProduct.mock.calls[0]![0]).toEqual({
      productIdentifier: PASS_PRODUCT_ID,
      productType: 'inapp',
      appAccountToken: BINDING_UPPER,
      autoAcknowledgePurchases: false,
    });
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'purchase', ok: true }));
  });

  it('Android with the box unchecked leaves the key out', async () => {
    renderLab('android');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    await waitFor(() => expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1));
    expect(plugin.purchaseProduct.mock.calls[0]![0]).not.toHaveProperty('autoAcknowledgePurchases');
  });

  it('iOS never carries the autoAcknowledgePurchases key, nor any key off the allow-list', async () => {
    renderLab('ios');
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    await waitFor(() => expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1));
    const options = plugin.purchaseProduct.mock.calls[0]![0] as Record<string, unknown>;
    expect(options).not.toHaveProperty('autoAcknowledgePurchases');
    expect(Object.keys(options).sort()).toEqual(
      ['appAccountToken', 'productIdentifier', 'productType'].sort(),
    );
    // The exact options object is what the log records as input.
    await waitFor(() => expect(lastEntry().action).toBe('purchase'));
    expect(lastEntry().input).not.toHaveProperty('autoAcknowledgePurchases');
  });

  it('binding "none" leaves appAccountToken out', async () => {
    renderLab('android');
    fireEvent.click(screen.getByRole('radio', { name: /渡さない/ }));
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    await waitFor(() => expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1));
    expect(plugin.purchaseProduct.mock.calls[0]![0]).not.toHaveProperty('appAccountToken');
    expect(screen.getByRole('button', { name: '一覧(結び付けの値で絞る)' })).toBeDisabled();
  });
});

describe('acknowledge and consume', () => {
  it('offers only the pass purchase and sends only its token', async () => {
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        {
          productIdentifier: OTHER_PRODUCT_ID,
          transactionId: 'OTHER-SECRET-TOKEN',
          purchaseToken: 'OTHER-SECRET-TOKEN',
          purchaseState: '1',
          isAcknowledged: true,
        },
        {
          productIdentifier: PASS_PRODUCT_ID,
          transactionId: 'PASS-TOKEN',
          purchaseToken: 'PASS-TOKEN',
          purchaseState: '1',
          isAcknowledged: false,
        },
      ],
    });
    plugin.acknowledgePurchase.mockResolvedValue(undefined);
    plugin.consumePurchase.mockResolvedValue(undefined);
    renderLab('android');

    const acknowledge = screen.getByRole('button', { name: '承認する' });
    const consume = screen.getByRole('button', { name: '消費する' });
    expect(acknowledge).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '一覧(すべて)' }));
    await waitFor(() => expect(screen.getByText(/ほかの商品: 1 件/)).toBeInTheDocument());

    const targets = within('承認と消費の対象');
    expect(targets).toHaveLength(1);
    expect((targets[0] as HTMLInputElement).value).toBe('PASS-TOKEN');

    fireEvent.click(targets[0]!);
    expect(acknowledge).toBeEnabled();
    fireEvent.click(acknowledge);
    await waitFor(() => expect(plugin.acknowledgePurchase).toHaveBeenCalledTimes(1));
    expect(plugin.acknowledgePurchase).toHaveBeenCalledWith({ purchaseToken: 'PASS-TOKEN' });
    // The list is stale after a success: the target is cleared.
    await waitFor(() => expect(acknowledge).toBeDisabled());

    fireEvent.click(within('承認と消費の対象')[0]!);
    fireEvent.click(consume);
    await waitFor(() => expect(plugin.consumePurchase).toHaveBeenCalledTimes(1));
    expect(plugin.consumePurchase).toHaveBeenCalledWith({ purchaseToken: 'PASS-TOKEN' });

    const log = (screen.getByLabelText('ログ') as HTMLTextAreaElement).value;
    expect(log).not.toContain('OTHER-SECRET-TOKEN');
    expect(log).toContain('PASS-TOKEN');
  });
});

describe('acknowledge and consume guard', () => {
  it('drops the selected target when a refreshed list gives its token to another product', async () => {
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: PASS_PRODUCT_ID, transactionId: 'T', purchaseToken: 'TOKEN-1' },
      ],
    });
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: OTHER_PRODUCT_ID, transactionId: 'T', purchaseToken: 'TOKEN-1' },
      ],
    });
    renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '一覧(すべて)' }));
    await waitFor(() => expect(within('承認と消費の対象')).toHaveLength(1));
    fireEvent.click(within('承認と消費の対象')[0]!);
    const acknowledge = screen.getByRole('button', { name: '承認する' });
    expect(acknowledge).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: '一覧(すべて)' }));
    await waitFor(() => expect(screen.getByText(/ほかの商品: 1 件/)).toBeInTheDocument());
    expect(screen.queryByRole('radiogroup', { name: '承認と消費の対象' })).toBeNull();
    expect(acknowledge).toBeDisabled();
    fireEvent.click(acknowledge);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
  });

  it('refuses a token that another product in the list also carries', async () => {
    // The pass is offered (its own token), but the guard looks the token up
    // in the whole list and finds remove_ads first: nothing is sent.
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: OTHER_PRODUCT_ID, transactionId: 'O', purchaseToken: 'SHARED-TOKEN' },
        { productIdentifier: PASS_PRODUCT_ID, transactionId: 'P', purchaseToken: 'SHARED-TOKEN' },
      ],
    });
    renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '一覧(すべて)' }));
    await waitFor(() => expect(within('承認と消費の対象')).toHaveLength(1));
    fireEvent.click(within('承認と消費の対象')[0]!);
    fireEvent.click(screen.getByRole('button', { name: '承認する' }));
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'acknowledge', ok: false }));
    expect(String((lastEntry().error as { message: string }).message)).toMatch(/pass-lab guard/);
    fireEvent.click(within('承認と消費の対象')[0]!);
    fireEvent.click(screen.getByRole('button', { name: '消費する' }));
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'consume', ok: false }));
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });
});

function within(groupLabel: string): HTMLElement[] {
  const group = screen.getByRole('radiogroup', { name: groupLabel });
  return Array.from(group.querySelectorAll<HTMLElement>('input[type="radio"]'));
}

describe('single flight', () => {
  it('disables every action button while a call is pending', async () => {
    const pending = deferred<{ product: { priceString: string } }>();
    plugin.getProduct.mockReturnValue(pending.promise);
    renderLab('web');
    const buttons = actionButtons();
    expect(buttons.length).toBeGreaterThanOrEqual(9);

    fireEvent.click(screen.getByRole('button', { name: '商品を取得' }));
    await waitFor(() => expect(actionButtons().every((b) => b.disabled)).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ product: { priceString: '¥1,200' } });
      await pending.promise;
    });
    await waitFor(() => expect(screen.getByText('価格: ¥1,200')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: '購入する' })).toBeEnabled();
  });

  it('logs a rejected call as ok:false with the message and re-enables the buttons', async () => {
    plugin.getProduct.mockRejectedValue(Object.assign(new Error('boom'), { code: 'UNAVAILABLE' }));
    renderLab('android');
    const enabledBefore = actionButtons().filter((b) => !b.disabled);
    expect(enabledBefore.length).toBeGreaterThan(5);
    fireEvent.click(screen.getByRole('button', { name: '商品を取得' }));
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'getProduct', ok: false }));
    expect(lastEntry().error).toMatchObject({ message: 'boom', code: 'UNAVAILABLE' });
    await waitFor(() => expect(enabledBefore.every((b) => !b.disabled)).toBe(true));
    expect(screen.getByTestId('passlab-latest').textContent).toMatch(
      /getProduct \/ 失敗 .*code UNAVAILABLE \/ boom/,
    );
  });

  it('times out a call that never settles, then logs its late result', async () => {
    vi.useFakeTimers();
    const pending = deferred<{ product: { priceString: string } }>();
    plugin.getProduct.mockReturnValue(pending.promise);
    renderLab('android');
    const baseline = vi.getTimerCount();
    fireEvent.click(screen.getByRole('button', { name: '商品を取得' }));
    expect(screen.getByRole('button', { name: '購入する' })).toBeDisabled();
    expect(vi.getTimerCount()).toBe(baseline + 1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(lastEntry()).toMatchObject({
      action: 'getProduct',
      ok: false,
      error: { message: 'timeout: promise still pending' },
    });
    expect(screen.getByRole('button', { name: '購入する' })).toBeEnabled();

    await act(async () => {
      pending.resolve({ product: { priceString: '¥1' } });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(lastEntry()).toMatchObject({ action: 'getProduct:late', ok: true });
  });
});

describe('leaving mid-call', () => {
  it('logs the leave, keeps a remounted screen disabled, and logs the late result', async () => {
    const pending = deferred<{ product: { priceString: string } }>();
    plugin.getProduct.mockReturnValue(pending.promise);
    const first = renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '商品を取得' }));
    expect(plugin.getProduct).toHaveBeenCalledTimes(1);
    first.unmount();
    expect(lastEntry()).toMatchObject({
      action: 'getProduct:abandoned',
      ok: false,
      note: 'screen left while pending',
    });

    renderLab('android');
    expect(actionButtons().every((b) => b.disabled)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();

    await act(async () => {
      pending.resolve({ product: { priceString: '¥9' } });
      await pending.promise;
    });
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'getProduct:late', ok: true }));
    expect(getEntries().filter((e) => e.action === 'getProduct')).toHaveLength(0);
    await waitFor(() => expect(screen.getByRole('button', { name: '購入する' })).toBeEnabled());
  });

  it('a remounted screen releases a call that never settles at its deadline', async () => {
    vi.useFakeTimers();
    plugin.getProduct.mockReturnValue(new Promise(() => undefined));
    const first = renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '商品を取得' }));
    first.unmount();
    expect(getFlight()?.action).toBe('getProduct');

    const second = renderLab('android');
    expect(screen.getByRole('button', { name: '購入する' })).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(lastEntry()).toMatchObject({ action: 'getProduct:released', ok: false });
    expect(screen.getByRole('button', { name: '購入する' })).toBeEnabled();
    second.unmount();
    const count = getEntries().length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000);
    });
    expect(getEntries()).toHaveLength(count);
  });
});

describe('timers', () => {
  it('releases a pending call timer on unmount', () => {
    plugin.purchaseProduct.mockReturnValue(new Promise(() => undefined));
    const setSpy = vi.spyOn(window, 'setTimeout');
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const view = renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '購入する' }));
    const index = setSpy.mock.calls.findIndex((call) => call[1] === 600_000);
    expect(index).toBeGreaterThan(-1);
    const id = setSpy.mock.results[index]!.value as number;
    expect(clearSpy).not.toHaveBeenCalledWith(id);
    view.unmount();
    expect(clearSpy).toHaveBeenCalledWith(id);
    setSpy.mockRestore();
    clearSpy.mockRestore();
  });
});

describe('iOS listeners', () => {
  it('removes both handles on unmount', async () => {
    const view = renderLab('ios');
    await waitFor(() => expect(handles).toHaveLength(2));
    // Let the handle promises resolve into the component.
    await act(async () => {
      await Promise.resolve();
    });
    view.unmount();
    expect(handles.map((h) => h.eventName).sort()).toEqual([
      'transactionUpdated',
      'transactionVerificationFailed',
    ]);
    for (const handle of handles) expect(handle.remove).toHaveBeenCalledTimes(1);
  });

  it('removes a handle that arrives after unmount', async () => {
    const late: { resolve: () => void; remove: ReturnType<typeof vi.fn> }[] = [];
    plugin.addListener.mockImplementation((eventName: string) => {
      const handle = { eventName, remove: vi.fn(() => Promise.resolve()) };
      const d = deferred<typeof handle>();
      late.push({ resolve: () => d.resolve(handle), remove: handle.remove });
      return d.promise;
    });
    const view = renderLab('ios');
    expect(late).toHaveLength(2);
    view.unmount();
    for (const entry of late) expect(entry.remove).not.toHaveBeenCalled();
    await act(async () => {
      for (const entry of late) entry.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    for (const entry of late) expect(entry.remove).toHaveBeenCalledTimes(1);
  });

  it('does not register listeners on Android', () => {
    renderLab('android');
    expect(plugin.addListener).not.toHaveBeenCalled();
  });

  it('logs a transactionUpdated event through the summary', async () => {
    const listeners: Record<string, (payload: unknown) => void> = {};
    plugin.addListener.mockImplementation((eventName: string, fn: (payload: unknown) => void) => {
      listeners[eventName] = fn;
      return Promise.resolve({ remove: vi.fn(() => Promise.resolve()) });
    });
    renderLab('ios');
    act(() => {
      listeners.transactionUpdated!({
        productIdentifier: OTHER_PRODUCT_ID,
        transactionId: 'OTHER-SECRET-ID-123456',
        jwsRepresentation: 'OTHER.SECRET.JWS',
      });
    });
    expect(lastEntry()).toMatchObject({ action: 'event:transactionUpdated', ok: true });
    expect(JSON.stringify(lastEntry())).not.toContain('SECRET');
    expect(screen.getByText('受け取ったイベント: 1 件')).toBeInTheDocument();
  });

  it('logs a transactionVerificationFailed event with the id tail only', () => {
    const listeners: Record<string, (payload: unknown) => void> = {};
    plugin.addListener.mockImplementation((eventName: string, fn: (payload: unknown) => void) => {
      listeners[eventName] = fn;
      return Promise.resolve({ remove: vi.fn(() => Promise.resolve()) });
    });
    renderLab('ios');
    const fullId = '2000000123456789FULLID';
    act(() => {
      listeners.transactionVerificationFailed!({ transactionId: fullId, error: 'bad signature' });
    });
    expect(lastEntry()).toMatchObject({
      action: 'event:transactionVerificationFailed',
      ok: true,
      result: { idTail: fullId.slice(-6), error: 'bad signature' },
    });
    expect(JSON.stringify(lastEntry())).not.toContain(fullId);
    expect((screen.getByLabelText('ログ') as HTMLTextAreaElement).value).not.toContain(fullId);
  });
});

describe('environment and time zone', () => {
  it('records the time zone offset in the env entry and in the log header', async () => {
    plugin.getPluginVersion.mockResolvedValue({ version: '8.6.4' });
    plugin.isBillingSupported.mockResolvedValue({ isBillingSupported: true });
    renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '環境を記録' }));
    await waitFor(() => expect(lastEntry()).toMatchObject({ action: 'env', ok: true }));
    const offset = new Date().getTimezoneOffset();
    expect(lastEntry().result).toMatchObject({ tzOffsetMin: offset });
    const header = (screen.getByLabelText('ログ') as HTMLTextAreaElement).value.split('\n')[1]!;
    expect(JSON.parse(header)).toMatchObject({ platform: 'android', lab: 1, tzOffsetMin: offset });
  });
});

describe('log controls', () => {
  it('clears only on the second tap', () => {
    append({ action: 'seed', ok: true });
    renderLab('android');
    fireEvent.click(screen.getByRole('button', { name: '消去' }));
    expect(getEntries()).toHaveLength(1);
    expect(screen.getByRole('button', { name: '本当に消去する' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '本当に消去する' }));
    expect(screen.getByRole('button', { name: '消去' })).toBeInTheDocument();
    expect(getEntries()).toHaveLength(0);
  });
});

describe('start grace', () => {
  it('keeps every action button off until the grace has passed', () => {
    vi.useFakeTimers();
    try {
      capacitorMock.platform = 'android';
      render(<PassLab onBack={() => undefined} />);
      expect(actionButtons().length).toBeGreaterThan(0);
      expect(actionButtons().every((b) => b.disabled)).toBe(true);
      expect(screen.getByRole('status').textContent).toContain('準備中');
      act(() => {
        vi.advanceTimersByTime(2999);
      });
      expect(actionButtons().every((b) => b.disabled)).toBe(true);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(
        document.querySelector<HTMLButtonElement>('button[data-action="purchase"]')!.disabled,
      ).toBe(false);
      expect(screen.getByRole('status').textContent).toContain('待機中');
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('log export', () => {
  it('hands the whole log to the file export under a .jsonl name', async () => {
    append({ action: 'manual', ok: true, result: { marker: 'export-me' } });
    renderLab('ios');
    saveBackupFile.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '共有' }));
    await waitFor(() => expect(saveBackupFile).toHaveBeenCalledTimes(1));
    const [name, text] = saveBackupFile.mock.calls[0]!;
    expect(name).toMatch(/^pass-lab-log-ios-[0-9TZ-]+\.jsonl$/);
    expect(text).toContain('# pass-lab log v1');
    expect(text).toContain('export-me');
  });

  it('a list entry carries the decoded JWS but not its text, a purchase entry carries both', async () => {
    // base64url without padding, as StoreKit writes it.
    const b64url = (value: unknown) =>
      btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const jws = [
      b64url({ alg: 'ES256', x5c: ['a', 'b', 'c'] }),
      b64url({ type: 'Non-Renewing Subscription', transactionId: '2000001' }),
      'c2lnbmF0dXJlLXNpZ25hdHVyZQ',
    ].join('.');
    const tx = {
      productIdentifier: PASS_PRODUCT_ID,
      transactionId: '2000001',
      jwsRepresentation: jws,
    };
    plugin.getPurchases.mockResolvedValue({ purchases: [tx] });
    plugin.purchaseProduct.mockResolvedValue(tx);
    renderLab('ios');

    fireEvent.click(document.querySelector('button[data-action="getPurchases"]')!);
    await waitFor(() => expect(lastEntry().action).toBe('getPurchases'));
    const listed = (lastEntry().result as { purchases: Record<string, unknown>[] }).purchases[0]!;
    expect(listed).not.toHaveProperty('jwsRepresentation');
    expect(listed.jwsLength).toBe(jws.length);
    expect(listed.jwsTail).toBe(jws.slice(-16));
    expect(listed.jwsDecoded).toMatchObject({
      ok: true,
      payload: { type: 'Non-Renewing Subscription' },
    });

    fireEvent.click(document.querySelector('button[data-action="purchase"]')!);
    await waitFor(() => expect(lastEntry().action).toBe('purchase'));
    expect((lastEntry().result as Record<string, unknown>).jwsRepresentation).toBe(jws);
  });
});

describe('log persistence warning', () => {
  it('says so when the log can no longer be saved', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    renderLab('android');
    act(() => {
      append({ action: 'x', ok: true });
    });
    expect(screen.getByRole('alert').textContent).toContain('ログの保存に失敗しています');
    spy.mockRestore();
  });
});
