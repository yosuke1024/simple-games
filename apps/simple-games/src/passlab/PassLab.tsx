/**
 * Pass lab — a throwaway screen for one internal test build (branch
 * claude/club-pass-lab, never merged). The owner taps the buttons on real
 * devices with a sandbox / licence-tester account and sends back the log.
 *
 * Every plugin call goes through `run`: one at a time, raced against a
 * timeout (the plugin has paths that never settle), and logged as exactly one
 * entry — plus a `:late` entry if a timed-out call settles afterwards. The
 * log store and the in-flight call are module-level (lab.ts): a late result
 * still lands after this screen has gone, and coming back while a call is
 * still running natively keeps the buttons disabled. Leaving mid-call logs an
 * `:abandoned` entry. React state is never set after unmount.
 */
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE, type Transaction } from '@capgo/native-purchases';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { saveBackupFile } from '../backup/file';
import { IconBack } from '../ui/components/icons';
import {
  BINDING_CHOICES,
  OTHER_PRODUCT_ID,
  PASS_PRODUCT_ID,
  append,
  assertPassToken,
  beginFlight,
  bindingValue,
  clearLog,
  endFlight,
  errorToJson,
  formatLog,
  getEntries,
  getFlight,
  getPersistState,
  isPassPurchase,
  passTargets,
  subscribe,
  subscribeFlight,
  summarizeTransaction,
  type BindingChoice,
  type Flight,
  type LogEntry,
} from './lab';
import './passlab.css';

const PURCHASE_TIMEOUT_MS = 600_000;
const CALL_TIMEOUT_MS = 45_000;
const FLASH_MS = 3_000;
const CLEAR_ARM_MS = 4_000;
/** Android hands shared text over a Binder transaction (about 1 MB in all). */

const TIMEOUT = Symbol('timeout');

const BINDING_LABELS: Record<BindingChoice, string> = {
  upper: '大文字の UUID',
  lower: '小文字の UUID(別の値)',
  'not-uuid': 'UUID ではない文字列',
  none: '渡さない',
};

function idTail(value: string | undefined): string {
  return typeof value === 'string' ? value.slice(-6) : '-';
}

function cell(value: unknown): string {
  if (value === undefined || value === null || value === '') return '-';
  return String(value);
}

/**
 * Android's purchaseDate is device-local time with a literal `Z`, so the log
 * carries the offset needed to line it up with server times.
 */
function timeZoneInfo(): { tzOffsetMin: number; timeZone: string | null } {
  let timeZone: string | null;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    timeZone = null;
  }
  return { tzOffsetMin: new Date().getTimezoneOffset(), timeZone };
}

function flightAction(): string | null {
  return getFlight()?.action ?? null;
}

function latestLine(entry: LogEntry | undefined): string {
  if (!entry) return '最新: (なし)';
  const parts = [`最新: #${entry.seq} ${entry.action}`, entry.ok ? '成功' : '失敗'];
  if (entry.ms !== undefined) parts.push(`${entry.ms} ms`);
  const error = entry.error as { message?: unknown; code?: unknown } | undefined;
  if (error && typeof error === 'object') {
    if (error.code !== undefined && error.code !== null) parts.push(`code ${String(error.code)}`);
    if (typeof error.message === 'string') parts.push(error.message);
  }
  if (entry.note) parts.push(entry.note);
  return parts.join(' / ');
}

interface ActiveRun {
  readonly held: Flight;
  /** Called on unmount while the run is still waiting. */
  readonly leave: () => void;
}

function purchasesResult(purchases: readonly Transaction[]): Record<string, unknown> {
  return {
    count: purchases.length,
    purchases: purchases.map((tx) => summarizeTransaction(tx, { keepJws: false })),
  };
}

/**
 * Settings asks the store for the `remove_ads` price as it mounts, and the
 * plugin rebuilds its one Android billing client on every call: a lab call that
 * overlapped that request could cut it off, or be cut off by it, and the log
 * would show a failure the store never produced. The lab is opened from
 * Settings, so its buttons stay off for a moment first.
 */
const START_GRACE_MS = 3000;

export default function PassLab({
  onBack,
  startGraceMs = START_GRACE_MS,
}: {
  onBack: () => void;
  startGraceMs?: number;
}) {
  const [platform] = useState(() => Capacitor.getPlatform());
  const showAndroid = platform !== 'ios';
  const showIos = platform !== 'android';

  const entries = useSyncExternalStore(subscribe, getEntries);
  const persistState = getPersistState();
  const busy = useSyncExternalStore(subscribeFlight, flightAction);
  const active = useRef<ActiveRun | null>(null);
  const mounted = useRef(true);
  const timers = useRef(new Set<number>());

  const [price, setPrice] = useState<string | null>(null);
  const [binding, setBinding] = useState<BindingChoice>('upper');
  const [manualAck, setManualAck] = useState(true);
  const [lastList, setLastList] = useState<readonly Transaction[] | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [eventCount, setEventCount] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [clearArmed, setClearArmed] = useState(false);
  const statusTimer = useRef<number | null>(null);
  const clearTimer = useRef<number | null>(null);
  const logArea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    mounted.current = true;
    const owned = timers.current;
    return () => {
      mounted.current = false;
      // Log the leave before the run's timeout timer goes with the others.
      active.current?.leave();
      active.current = null;
      for (const id of Array.from(owned)) window.clearTimeout(id);
      owned.clear();
    };
  }, []);

  const startTimer = useCallback((fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  }, []);

  const stopTimer = useCallback((id: number | null) => {
    if (id === null) return;
    window.clearTimeout(id);
    timers.current.delete(id);
  }, []);

  const [ready, setReady] = useState(startGraceMs <= 0);
  useEffect(() => {
    if (startGraceMs <= 0) return;
    const id = startTimer(() => {
      if (mounted.current) setReady(true);
    }, startGraceMs);
    return () => stopTimer(id);
  }, [startGraceMs, startTimer, stopTimer]);

  // A call left running by an earlier visit holds the flight until it settles
  // (its `:late` entry releases it) or its own deadline passes.
  useEffect(() => {
    const left = getFlight();
    if (left === null) return;
    const id = startTimer(
      () => {
        if (getFlight() !== left) return;
        append({
          action: `${left.action}:released`,
          input: left.input,
          ok: false,
          ms: Date.now() - left.started,
          note: 'deadline passed after the screen was left; the native call may still be running',
        });
        endFlight(left);
      },
      Math.max(0, left.deadline - Date.now()),
    );
    return () => stopTimer(id);
  }, [startTimer, stopTimer]);

  useEffect(() => {
    const area = logArea.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [entries.length]);

  const disarmClear = useCallback(() => {
    stopTimer(clearTimer.current);
    clearTimer.current = null;
    if (mounted.current) setClearArmed(false);
  }, [stopTimer]);

  const flash = useCallback(
    (message: string) => {
      if (!mounted.current) return;
      stopTimer(statusTimer.current);
      setStatus(message);
      statusTimer.current = startTimer(() => {
        statusTimer.current = null;
        if (mounted.current) setStatus(null);
      }, FLASH_MS);
    },
    [startTimer, stopTimer],
  );

  /**
   * The one way a plugin call is made. Single flight, one log entry, a timeout
   * that never leaves the screen stuck, nothing thrown out.
   */
  const run = useCallback(
    async <T,>(
      action: string,
      input: unknown,
      fn: () => Promise<T>,
      timeoutMs: number,
      describe: (value: T) => unknown = (value) => value,
      onSuccess?: (value: T) => void,
    ): Promise<void> => {
      const held = beginFlight(action, input, timeoutMs);
      if (held === null) return;
      disarmClear();
      const started = held.started;
      const describeSafely = (value: T): unknown => {
        try {
          return describe(value);
        } catch (e) {
          return { describeFailed: errorToJson(e) };
        }
      };

      let promise: Promise<T>;
      try {
        promise = fn();
      } catch (e) {
        promise = Promise.reject(e);
      }
      const settled = promise.then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      );
      // Once nobody waits for the outcome (timeout or the screen left), it is
      // logged as `:late` whenever it comes, and releases the flight then.
      const watchLate = () => {
        void settled.then((late) => {
          const lateMs = Date.now() - started;
          if (late.ok) {
            append({
              action: `${action}:late`,
              input,
              ok: true,
              ms: lateMs,
              result: describeSafely(late.value),
            });
          } else {
            append({
              action: `${action}:late`,
              input,
              ok: false,
              ms: lateMs,
              error: errorToJson(late.error),
            });
          }
          endFlight(held);
        });
      };

      let abandoned = false;
      active.current = {
        held,
        leave: () => {
          abandoned = true;
          append({
            action: `${action}:abandoned`,
            input,
            ok: false,
            ms: Date.now() - started,
            note: 'screen left while pending',
          });
          watchLate();
        },
      };

      let timer: number | null = null;
      const timeout = new Promise<typeof TIMEOUT>((resolve) => {
        timer = startTimer(() => resolve(TIMEOUT), timeoutMs);
      });

      try {
        const outcome = await Promise.race([settled, timeout]);
        if (abandoned) return;
        const ms = Date.now() - started;
        if (outcome === TIMEOUT) {
          append({
            action,
            input,
            ok: false,
            ms,
            error: { message: 'timeout: promise still pending' },
          });
          watchLate();
        } else if (outcome.ok) {
          append({ action, input, ok: true, ms, result: describeSafely(outcome.value) });
          if (onSuccess && mounted.current) {
            try {
              onSuccess(outcome.value);
            } catch (e) {
              append({ action: `${action}:ui`, ok: false, error: errorToJson(e) });
            }
          }
        } else {
          append({ action, input, ok: false, ms, error: errorToJson(outcome.error) });
        }
      } catch (e) {
        if (!abandoned) {
          append({ action, input, ok: false, error: errorToJson(e), note: 'run failed' });
        }
      } finally {
        stopTimer(timer);
        if (active.current?.held === held) active.current = null;
        if (!abandoned) endFlight(held);
      }
    },
    [disarmClear, startTimer, stopTimer],
  );

  // iOS events. `addListener` hands back a Promise of the handle, so an
  // unmount that comes first removes the handle when it arrives.
  useEffect(() => {
    if (platform === 'android') return;
    let disposed = false;
    const handles: PluginListenerHandle[] = [];
    const keep = (name: string, register: () => Promise<PluginListenerHandle>) => {
      let pending: Promise<PluginListenerHandle>;
      try {
        pending = register();
      } catch (e) {
        pending = Promise.reject(e);
      }
      pending.then(
        (handle) => {
          if (disposed) void Promise.resolve(handle.remove()).catch(() => undefined);
          else handles.push(handle);
        },
        (e: unknown) => {
          append({ action: `listen:${name}`, ok: false, error: errorToJson(e) });
        },
      );
    };
    keep('transactionUpdated', () =>
      NativePurchases.addListener('transactionUpdated', (tx) => {
        if (disposed) return;
        append({ action: 'event:transactionUpdated', ok: true, result: summarizeTransaction(tx) });
        if (mounted.current) setEventCount((n) => n + 1);
      }),
    );
    keep('transactionVerificationFailed', () =>
      NativePurchases.addListener('transactionVerificationFailed', (payload) => {
        if (disposed) return;
        // The payload names no product, so the id is cut to its tail like any
        // product other than the pass (deliberate departure from logging it raw).
        const raw = payload as { transactionId?: unknown; error?: unknown } | null;
        append({
          action: 'event:transactionVerificationFailed',
          ok: true,
          result: {
            idTail: typeof raw?.transactionId === 'string' ? raw.transactionId.slice(-6) : null,
            error: typeof raw?.error === 'string' ? raw.error : null,
          },
        });
        if (mounted.current) setEventCount((n) => n + 1);
      }),
    );
    return () => {
      disposed = true;
      for (const handle of handles) void Promise.resolve(handle.remove()).catch(() => undefined);
      handles.length = 0;
    };
  }, [platform]);

  const selectedBinding = bindingValue(binding);
  const disabled = busy !== null || !ready;
  const passRows = useMemo(() => (lastList ?? []).filter(isPassPurchase), [lastList]);
  const otherCount = lastList ? lastList.length - passRows.length : 0;
  const targets = useMemo(() => passTargets(lastList ?? []), [lastList]);
  const [meta] = useState(() => ({ platform, lab: 1, ...timeZoneInfo() }));
  const logText = useMemo(() => formatLog(entries, meta), [entries, meta]);

  const settle = async (fn: () => Promise<unknown>): Promise<unknown> => {
    try {
      return await fn();
    } catch (e) {
      return { error: errorToJson(e) };
    }
  };

  const recordEnv = () =>
    void run(
      'env',
      null,
      async () => {
        const out: Record<string, unknown> = {
          platform,
          userAgent: typeof navigator === 'undefined' ? null : navigator.userAgent,
          ...timeZoneInfo(),
        };
        out.pluginVersion = await settle(() => NativePurchases.getPluginVersion());
        out.isBillingSupported = await settle(() => NativePurchases.isBillingSupported());
        if (platform === 'ios') {
          out.storefront = await settle(() => NativePurchases.getStorefront());
        }
        try {
          out.app = await CapacitorApp.getInfo();
        } catch {
          out.app = null;
        }
        return out;
      },
      CALL_TIMEOUT_MS,
    );

  const fetchProduct = () => {
    const input = { productIdentifier: PASS_PRODUCT_ID, productType: PURCHASE_TYPE.INAPP };
    void run(
      'getProduct',
      input,
      () => NativePurchases.getProduct(input),
      CALL_TIMEOUT_MS,
      undefined,
      (value) => setPrice(value.product?.priceString ?? null),
    );
  };

  const fetchProducts = () => {
    const input = {
      productIdentifiers: [PASS_PRODUCT_ID, OTHER_PRODUCT_ID],
      productType: PURCHASE_TYPE.INAPP,
    };
    void run(
      'getProducts',
      input,
      () => NativePurchases.getProducts(input),
      CALL_TIMEOUT_MS,
      undefined,
      (value) => {
        const pass = (value.products ?? []).find((p) => p.identifier === PASS_PRODUCT_ID);
        setPrice(pass?.priceString ?? null);
      },
    );
  };

  const purchase = () => {
    // On iOS the key must be absent: `false` there leaves the transaction
    // unfinished. Never `isConsumable`, `quantity` or `planIdentifier`.
    const options = {
      productIdentifier: PASS_PRODUCT_ID,
      productType: PURCHASE_TYPE.INAPP,
      ...(selectedBinding !== undefined ? { appAccountToken: selectedBinding } : {}),
      ...(platform === 'android' && manualAck ? { autoAcknowledgePurchases: false } : {}),
    };
    void run(
      'purchase',
      options,
      () => NativePurchases.purchaseProduct(options),
      PURCHASE_TIMEOUT_MS,
      summarizeTransaction,
    );
  };

  const listPurchases = (
    action: string,
    query: Parameters<typeof NativePurchases.getPurchases>[0],
  ) =>
    void run(
      action,
      query,
      () => NativePurchases.getPurchases(query),
      CALL_TIMEOUT_MS,
      (value) => purchasesResult(value.purchases ?? []),
      (value) => {
        setLastList(value.purchases ?? []);
        setTarget(null);
      },
    );

  const actOnTarget = (action: 'acknowledge' | 'consume') => {
    const token = target;
    const list = lastList ?? [];
    if (token === null) return;
    void run(
      action,
      { purchaseToken: token },
      () => {
        assertPassToken(list, token);
        return action === 'acknowledge'
          ? NativePurchases.acknowledgePurchase({ purchaseToken: token })
          : NativePurchases.consumePurchase({ purchaseToken: token });
      },
      CALL_TIMEOUT_MS,
      () => null,
      () => setTarget(null),
    );
  };

  const restore = () =>
    void run(
      'restore',
      null,
      () => NativePurchases.restorePurchases(),
      CALL_TIMEOUT_MS,
      () => null,
    );

  const copyLog = async () => {
    disarmClear();
    const text = logText;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const area = logArea.current;
      if (area && typeof document.execCommand === 'function') {
        try {
          area.focus();
          area.select();
          area.setSelectionRange(0, area.value.length);
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
      }
    }
    flash(
      copied ? 'コピーしました' : 'コピーできませんでした。下の欄を長押しして選択してください。',
    );
  };

  // The whole log leaves as a file through the same cache-and-share-sheet path
  // the backup export uses (verified on both platforms): AirDrop, a drive, a
  // mail to yourself. A file has no size limit worth worrying about here.
  const shareLog = async () => {
    disarmClear();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const saved = await saveBackupFile(`pass-lab-log-${platform}-${stamp}.jsonl`, logText);
    flash(
      saved
        ? 'ログのファイルを共有シートに渡しました'
        : 'ファイルを作れませんでした。コピーを使ってください。',
    );
  };

  const pressClear = () => {
    if (!clearArmed) {
      setClearArmed(true);
      stopTimer(clearTimer.current);
      clearTimer.current = startTimer(() => {
        clearTimer.current = null;
        if (mounted.current) setClearArmed(false);
      }, CLEAR_ARM_MS);
      return;
    }
    disarmClear();
    clearLog();
  };

  return (
    <div className="screen passlab-screen">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="戻る" onClick={onBack}>
          <IconBack />
        </button>
        <h1 className="passlab-title">Pass lab(計測用・内部テスト専用)</h1>
        <span className="icon-btn-placeholder" />
      </header>

      <div className="passlab-body">
        <p className="passlab-warning" role="note">
          この画面は計測用です。Android
          ではライセンステスターのアカウントでだけ購入してください。ほかのアカウントでは実際に請求されます。
        </p>
        <p className="passlab-note">
          操作が終わって「待機中」に戻るまで、この画面を離れないでください。Android
          では設定画面に戻ると、進行中の呼び出し(特に復元の直後)が終わらなくなることがあります。
        </p>
        <p className="passlab-status" role="status">
          {busy !== null ? `実行中: ${busy}` : ready ? '待機中' : '準備中(数秒お待ちください)'}
        </p>
        <p className="passlab-note passlab-latest" data-testid="passlab-latest">
          {latestLine(entries[entries.length - 1])}
        </p>

        <section className="passlab-section">
          <h2>1. 環境</h2>
          <div className="passlab-buttons">
            <button
              type="button"
              className="passlab-btn"
              data-action="env"
              disabled={disabled}
              onClick={recordEnv}
            >
              環境を記録
            </button>
          </div>
        </section>

        <section className="passlab-section">
          <h2>2. 商品</h2>
          <div className="passlab-buttons">
            <button
              type="button"
              className="passlab-btn"
              data-action="getProduct"
              disabled={disabled}
              onClick={fetchProduct}
            >
              商品を取得
            </button>
            <button
              type="button"
              className="passlab-btn"
              data-action="getProducts"
              disabled={disabled}
              onClick={fetchProducts}
            >
              2 商品を取得
            </button>
          </div>
          <p className="passlab-note">価格: {price ?? '(未取得)'}</p>
        </section>

        <section className="passlab-section">
          <h2>3. 結び付けの値</h2>
          <div className="passlab-radios" role="radiogroup" aria-label="結び付けの値">
            {BINDING_CHOICES.map((choice) => (
              <label key={choice} className="passlab-radio">
                <input
                  type="radio"
                  name="passlab-binding"
                  value={choice}
                  checked={binding === choice}
                  onChange={() => setBinding(choice)}
                />
                <span>
                  {BINDING_LABELS[choice]}
                  <code className="passlab-value">{bindingValue(choice) ?? '(なし)'}</code>
                </span>
              </label>
            ))}
          </div>
        </section>

        <section className="passlab-section">
          <h2>4. 購入</h2>
          {showAndroid ? (
            <label className="passlab-radio">
              <input
                type="checkbox"
                checked={manualAck}
                onChange={(event) => setManualAck(event.target.checked)}
              />
              <span>autoAcknowledgePurchases を false で渡す(計画どおり)</span>
            </label>
          ) : null}
          <div className="passlab-buttons">
            <button
              type="button"
              className="passlab-btn passlab-btn-primary"
              data-action="purchase"
              disabled={disabled}
              onClick={purchase}
            >
              購入する
            </button>
          </div>
          {showAndroid ? (
            <p className="passlab-note">
              Android: 購入の前から adb logcat -s NativePurchases
              を記録し、ログと一緒に送ってください。失敗の理由(すでに所有・キャンセル・エラー)は「Billing
              result: &lt;code&gt;」の行にしか出ません。
            </p>
          ) : null}
        </section>

        <section className="passlab-section">
          <h2>5. 購入の一覧</h2>
          <div className="passlab-buttons">
            <button
              type="button"
              className="passlab-btn"
              data-action="getPurchases"
              disabled={disabled}
              onClick={() => listPurchases('getPurchases', { productType: PURCHASE_TYPE.INAPP })}
            >
              一覧(すべて)
            </button>
            {showIos ? (
              <button
                type="button"
                className="passlab-btn"
                data-action="getPurchases:current"
                disabled={disabled}
                onClick={() =>
                  listPurchases('getPurchases:current', {
                    productType: PURCHASE_TYPE.INAPP,
                    onlyCurrentEntitlements: true,
                  })
                }
              >
                一覧(現在の権利だけ)
              </button>
            ) : null}
            <button
              type="button"
              className="passlab-btn"
              data-action="getPurchases:binding"
              disabled={disabled || selectedBinding === undefined}
              onClick={() => {
                if (selectedBinding === undefined) return;
                listPurchases('getPurchases:binding', {
                  productType: PURCHASE_TYPE.INAPP,
                  appAccountToken: selectedBinding,
                });
              }}
            >
              一覧(結び付けの値で絞る)
            </button>
          </div>
          {showAndroid ? (
            <p className="passlab-note">
              Android: 取得に失敗しても空の一覧が返ります。区別は adb logcat -s NativePurchases
              の「In-app purchases query result: &lt;code&gt;」の行で行います。
            </p>
          ) : null}
          {lastList ? (
            <>
              <div className="passlab-table-wrap">
                <table className="passlab-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>purchaseDate</th>
                      <th>purchaseState</th>
                      <th>isAcknowledged</th>
                      <th>appAccountToken</th>
                      <th>id</th>
                    </tr>
                  </thead>
                  <tbody>
                    {passRows.map((tx, index) => (
                      <tr key={`${index}-${tx.transactionId}`}>
                        <td>{index + 1}</td>
                        <td>{cell(tx.purchaseDate)}</td>
                        <td>{cell(tx.purchaseState)}</td>
                        <td>{cell(tx.isAcknowledged)}</td>
                        <td>{cell(tx.appAccountToken)}</td>
                        <td>{idTail(tx.transactionId)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="passlab-note">
                {passCountLabel(passRows.length)} / ほかの商品: {otherCount} 件
              </p>
            </>
          ) : null}
        </section>

        {showAndroid ? (
          <section className="passlab-section">
            <h2>6. 承認と消費(Android だけ)</h2>
            {targets.length === 0 ? (
              <p className="passlab-note">対象がありません(先に「一覧」を押してください)。</p>
            ) : (
              <div className="passlab-radios" role="radiogroup" aria-label="承認と消費の対象">
                {targets.map((tx, index) => (
                  <label key={tx.purchaseToken} className="passlab-radio">
                    <input
                      type="radio"
                      name="passlab-target"
                      value={tx.purchaseToken}
                      checked={target === tx.purchaseToken}
                      onChange={() => setTarget(tx.purchaseToken ?? null)}
                    />
                    <span>
                      {index + 1}. {cell(tx.purchaseDate)} / state {cell(tx.purchaseState)} / ack{' '}
                      {cell(tx.isAcknowledged)} / …{idTail(tx.purchaseToken)}
                    </span>
                  </label>
                ))}
              </div>
            )}
            <div className="passlab-buttons">
              <button
                type="button"
                className="passlab-btn"
                data-action="acknowledge"
                disabled={disabled || target === null}
                onClick={() => actOnTarget('acknowledge')}
              >
                承認する
              </button>
              <button
                type="button"
                className="passlab-btn"
                data-action="consume"
                disabled={disabled || target === null}
                onClick={() => actOnTarget('consume')}
              >
                消費する
              </button>
            </div>
          </section>
        ) : null}

        <section className="passlab-section">
          <h2>7. 復元</h2>
          <div className="passlab-buttons">
            <button
              type="button"
              className="passlab-btn"
              data-action="restore"
              disabled={disabled}
              onClick={restore}
            >
              restorePurchases() を呼ぶ
            </button>
          </div>
          <p className="passlab-note">
            Android
            ではこの呼び出しは処理が終わる前に戻ります。数秒待ってから「一覧」を押してください。
          </p>
          {showAndroid ? (
            <p className="passlab-note passlab-warning-inline">
              Android
              では未承認の購入をすべて(このパスも、ほかの商品も)裏で承認します。M-G8(明示の承認)と
              M-G10(保留があとで完了)の手順より前には押さないでください。M-G12
              の「パッチ前」の計測でだけ使います。
            </p>
          ) : null}
        </section>

        {showIos ? (
          <section className="passlab-section">
            <h2>8. イベント(iOS だけ)</h2>
            <p className="passlab-note">受け取ったイベント: {eventCount} 件</p>
            <p className="passlab-note">
              イベントはこの画面を開いている間だけ記録されます。M-A5(承認の依頼)では承認する間この画面を開いたままにしてください。再起動のあとは「一覧(すべて)」で届いたものを確かめます。
            </p>
          </section>
        ) : null}

        <section className="passlab-section">
          <h2>9. ログ</h2>
          <p className="passlab-note">{entries.length} 件</p>
          {!persistState.ok ? (
            <p className="passlab-note passlab-warning-inline" role="alert">
              ログの保存に失敗しています。アプリを終了する前にコピーしてください。
            </p>
          ) : persistState.stored < entries.length ? (
            <p className="passlab-note passlab-warning-inline" role="alert">
              保存できたのは新しい {persistState.stored}{' '}
              件だけです。アプリを終了する前にコピーしてください。
            </p>
          ) : null}
          <div className="passlab-buttons">
            <button type="button" className="passlab-btn" onClick={() => void copyLog()}>
              コピー
            </button>
            <button type="button" className="passlab-btn" onClick={() => void shareLog()}>
              共有
            </button>
            <button
              type="button"
              className={clearArmed ? 'passlab-btn passlab-btn-danger' : 'passlab-btn'}
              onClick={pressClear}
            >
              {clearArmed ? '本当に消去する' : '消去'}
            </button>
          </div>
          {status !== null ? (
            <p className="passlab-note passlab-flash" role="status">
              {status}
            </p>
          ) : null}
          <textarea
            ref={logArea}
            className="passlab-log"
            readOnly
            value={logText}
            aria-label="ログ"
            spellCheck={false}
          />
        </section>
      </div>
    </div>
  );
}

function passCountLabel(count: number): string {
  return `このパス: ${count} 件`;
}
