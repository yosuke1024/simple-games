/**
 * Pass lab — pure helpers for the throwaway measurement screen (PassLab.tsx).
 *
 * This branch is never merged. It exists to observe, on real devices, the
 * store facts docs/plans/2026-12-03-managed-club-pass.md §7 lists as unknown.
 * No React, no plugin and no Capacitor import here: everything below is
 * testable in plain jsdom.
 *
 * Two rules are enforced in code, not by convention:
 * - the lab acts (acknowledge / consume) only on a `club_pass_12m` purchase
 *   (`assertPassToken`);
 * - the log never carries the token, JWS or receipt of any other product
 *   (`summarizeTransaction`).
 */

export const PASS_PRODUCT_ID = 'club_pass_12m';
export const OTHER_PRODUCT_ID = 'remove_ads';

/** Random test values. They carry no personal data. */
export const BINDING_UPPER = '7C0E3B5A-9D14-4F6B-8A21-5E3C9F0D2B74';
export const BINDING_LOWER = '2f9a6c1e-4b7d-4e83-9c05-b1d8e6a3f047';
export const BINDING_NOT_UUID = 'pass-lab-not-a-uuid';

export type BindingChoice = 'upper' | 'lower' | 'not-uuid' | 'none';

export const BINDING_CHOICES: readonly BindingChoice[] = ['upper', 'lower', 'not-uuid', 'none'];

export function bindingValue(choice: BindingChoice): string | undefined {
  switch (choice) {
    case 'upper':
      return BINDING_UPPER;
    case 'lower':
      return BINDING_LOWER;
    case 'not-uuid':
      return BINDING_NOT_UUID;
    case 'none':
      return undefined;
  }
}

/**
 * The fields of a plugin `Transaction` this file reads. The plugin's own type
 * is structurally assignable to it, so callers pass plugin values directly.
 */
export interface TxLike {
  readonly productIdentifier: string;
  readonly transactionId?: string;
  readonly purchaseToken?: string;
  readonly receipt?: string;
  readonly jwsRepresentation?: string;
  readonly productType?: string;
  readonly purchaseDate?: string;
  readonly purchaseState?: string;
  readonly isAcknowledged?: boolean;
  readonly revocationDate?: string;
  readonly appAccountToken?: string | null;
}

// ---------- JWS ----------

export type JwsDecoded =
  | {
      ok: true;
      header: { alg: string | null; x5cCount: number };
      payload: unknown;
    }
  | { ok: false; error: string };

function base64UrlToText(segment: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(segment)) throw new Error('not base64url');
  const b64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const rem = b64.length % 4;
  if (rem === 1) throw new Error('bad base64url length');
  const padded = rem === 0 ? b64 : b64 + (rem === 2 ? '==' : '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function messageOf(e: unknown): string {
  try {
    return e instanceof Error ? e.message : String(e);
  } catch {
    return 'unknown error';
  }
}

/** Decodes a compact JWS without verifying it. Never throws. */
export function decodeJws(jws: string): JwsDecoded {
  try {
    if (typeof jws !== 'string') return { ok: false, error: 'not a string' };
    const parts = jws.split('.');
    if (parts.length !== 3) return { ok: false, error: `expected 3 segments, got ${parts.length}` };
    let header: unknown;
    let payload: unknown;
    try {
      header = JSON.parse(base64UrlToText(parts[0]!));
    } catch (e) {
      return { ok: false, error: `header: ${messageOf(e)}` };
    }
    try {
      payload = JSON.parse(base64UrlToText(parts[1]!));
    } catch (e) {
      return { ok: false, error: `payload: ${messageOf(e)}` };
    }
    if (header === null || typeof header !== 'object' || Array.isArray(header)) {
      return { ok: false, error: 'header: not an object' };
    }
    const h = header as { alg?: unknown; x5c?: unknown };
    return {
      ok: true,
      // Only the certificate chain's length: the chain itself is public but long.
      header: {
        alg: typeof h.alg === 'string' ? h.alg : null,
        x5cCount: Array.isArray(h.x5c) ? h.x5c.length : 0,
      },
      payload,
    };
  } catch (e) {
    return { ok: false, error: messageOf(e) };
  }
}

// ---------- transactions ----------

export function isPassPurchase(tx: Pick<TxLike, 'productIdentifier'>): boolean {
  return tx.productIdentifier === PASS_PRODUCT_ID;
}

function tail(value: unknown): string | null {
  return typeof value === 'string' ? value.slice(-6) : null;
}

/**
 * A JSON-safe view of one transaction for the log.
 *
 * The pass keeps everything the plugin returned (we need real proofs for the
 * server's tests), except the app receipt, which is replaced by its length.
 * Any other product keeps only a short list of non-secret fields: the
 * tester's account may own a real `remove_ads` purchase, and its token must
 * never reach a log that is copied out of the app.
 */
export function summarizeTransaction(
  tx: TxLike,
  options: { readonly keepJws?: boolean } = {},
): Record<string, unknown> {
  if (tx === null || typeof tx !== 'object') return { invalid: true, type: typeof tx };
  // A list repeats every pass transaction on each call; the full JWS (several
  // KB each) is kept only where it is new: a purchase result or an event.
  const keepJws = options.keepJws !== false;
  if (!isPassPurchase(tx)) {
    return {
      productIdentifier: tx.productIdentifier,
      productType: tx.productType,
      purchaseDate: tx.purchaseDate,
      purchaseState: tx.purchaseState,
      isAcknowledged: tx.isAcknowledged,
      revocationDate: tx.revocationDate,
      idTail: tail(tx.transactionId),
    };
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(tx)) {
    if (key === 'receipt') continue;
    if (key === 'jwsRepresentation' && !keepJws) continue;
    out[key] = (tx as unknown as Record<string, unknown>)[key];
  }
  if (typeof tx.receipt === 'string') out.receiptLength = tx.receipt.length;
  if (typeof tx.jwsRepresentation === 'string') {
    out.jwsLength = tx.jwsRepresentation.length;
    out.jwsTail = tx.jwsRepresentation.slice(-16);
    out.jwsDecoded = decodeJws(tx.jwsRepresentation);
  }
  return out;
}

/** Pass purchases that carry a token: the only valid acknowledge / consume targets. */
export function passTargets<T extends TxLike>(purchases: readonly T[]): T[] {
  return purchases.filter(
    (tx) => isPassPurchase(tx) && typeof tx.purchaseToken === 'string' && tx.purchaseToken !== '',
  );
}

/** Throws unless `token` belongs to a pass purchase in `purchases`. */
export function assertPassToken(purchases: readonly TxLike[], token: string): void {
  if (typeof token !== 'string' || token === '') throw new Error('pass-lab guard: empty token');
  const owner = purchases.find((tx) => tx.purchaseToken === token);
  if (!owner) throw new Error('pass-lab guard: token not in the last list');
  if (!isPassPurchase(owner)) {
    throw new Error(`pass-lab guard: token belongs to ${String(owner.productIdentifier)}`);
  }
}

// ---------- errors ----------

/** A JSON-safe description of anything thrown. Never throws. */
export function errorToJson(e: unknown): Record<string, unknown> {
  try {
    if (e !== null && typeof e === 'object') {
      const source = e as Record<string, unknown>;
      const out: Record<string, unknown> = {
        name: typeof source.name === 'string' ? source.name : null,
        message: typeof source.message === 'string' ? source.message : messageOf(e),
        code: source.code ?? null,
      };
      for (const key of Object.keys(source)) {
        const value = source[key];
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          out[key] = value;
        }
      }
      return out;
    }
    return { name: 'NonError', message: messageOf(e), code: null };
  } catch {
    return { name: 'Unknown', message: 'unreadable error', code: null };
  }
}

// ---------- log store ----------

export interface LogEntry {
  seq: number;
  at: string;
  action: string;
  input?: unknown;
  ok: boolean;
  ms?: number;
  result?: unknown;
  error?: unknown;
  note?: string;
}

export type LogInput = Omit<LogEntry, 'seq' | 'at'>;

export const LOG_STORAGE_KEY = 'sg.passlab.log.v1';
/**
 * The next `seq`, written only when the log itself could not be stored, so a
 * relaunch does not reuse numbers already exported from the stale snapshot.
 */
export const SEQ_STORAGE_KEY = 'sg.passlab.seq.v1';
export const LOG_CAP = 400;
/**
 * Byte budget for the stored copy (UTF-16 chars of the JSON). WKWebView gives
 * an origin about 5 MB; iOS list entries carry whole JWS strings, so a count
 * cap alone can overflow it.
 */
export const LOG_STORED_MAX_CHARS = 1_500_000;

/** How the last save went. `stored` < in-memory count means the oldest were left out. */
export interface PersistState {
  ok: boolean;
  stored: number;
}

let entries: readonly LogEntry[] | null = null;
let nextSeq = 1;
let persist: PersistState = { ok: true, stored: 0 };
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isEntry(value: unknown): value is LogEntry {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v.seq === 'number' && typeof v.action === 'string' && typeof v.ok === 'boolean';
}

function load(): readonly LogEntry[] {
  if (entries) return entries;
  let loaded: LogEntry[] = [];
  let storedSeq = 0;
  try {
    const store = storage();
    const raw = store?.getItem(LOG_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) loaded = parsed.filter(isEntry);
    }
    const seqRaw = Number(store?.getItem(SEQ_STORAGE_KEY));
    if (Number.isFinite(seqRaw) && seqRaw > 0) storedSeq = Math.floor(seqRaw);
  } catch {
    loaded = [];
  }
  loaded = loaded.slice(-LOG_CAP);
  let max = Math.max(nextSeq - 1, storedSeq - 1);
  for (const entry of loaded) if (entry.seq > max) max = entry.seq;
  nextSeq = max + 1;
  entries = loaded;
  persist = { ok: true, stored: loaded.length };
  return entries;
}

function saveSeq(store: Storage): void {
  try {
    store.setItem(SEQ_STORAGE_KEY, String(nextSeq));
  } catch {
    // The log's own maximum is the fallback.
  }
}

/**
 * Stores the newest entries that fit: first under the byte budget, then, while
 * `setItem` throws, dropping the oldest quarter (at least one) until it fits
 * or nothing is left. Records the outcome in `persist`; never throws.
 */
function save(list: readonly LogEntry[]): void {
  const store = storage();
  if (!store) {
    persist = { ok: false, stored: 0 };
    return;
  }
  let kept = list;
  let text: string;
  try {
    text = JSON.stringify(kept);
    while (text.length > LOG_STORED_MAX_CHARS && kept.length > 0) {
      kept = kept.slice(Math.max(1, Math.floor(kept.length / 4)));
      text = JSON.stringify(kept);
    }
  } catch {
    persist = { ok: false, stored: 0 };
    saveSeq(store);
    return;
  }
  for (;;) {
    try {
      store.setItem(LOG_STORAGE_KEY, text);
      persist = { ok: true, stored: kept.length };
      // Also on success: after a clear the stored log is empty and holds no
      // maximum, so a restart would hand out `seq` 1 again.
      saveSeq(store);
      return;
    } catch {
      // Full, or unavailable.
    }
    if (kept.length === 0) {
      persist = { ok: false, stored: 0 };
      // The stored log is now an older snapshot; keep `seq` from going back to it.
      saveSeq(store);
      return;
    }
    kept = kept.slice(Math.max(1, Math.floor(kept.length / 4)));
    text = JSON.stringify(kept);
  }
}

/** Whether the last save stored the whole in-memory log. */
export function getPersistState(): PersistState {
  return persist;
}

function jsonSafe(value: unknown): unknown {
  if (value === undefined) return undefined;
  try {
    const text = JSON.stringify(value);
    return text === undefined ? undefined : (JSON.parse(text) as unknown);
  } catch (e) {
    return { unserializable: true, reason: messageOf(e) };
  }
}

export function getEntries(): readonly LogEntry[] {
  return load();
}

export function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function emit(): void {
  for (const cb of Array.from(listeners)) {
    try {
      cb();
    } catch {
      // A listener's failure must not lose the next one.
    }
  }
}

export function append(partial: LogInput): LogEntry {
  const current = load();
  const entry: LogEntry = {
    seq: nextSeq++,
    at: new Date().toISOString(),
    action: partial.action,
    ok: partial.ok,
  };
  if (partial.input !== undefined) entry.input = jsonSafe(partial.input);
  if (partial.ms !== undefined) entry.ms = partial.ms;
  if (partial.result !== undefined) entry.result = jsonSafe(partial.result);
  if (partial.error !== undefined) entry.error = jsonSafe(partial.error);
  if (partial.note !== undefined) entry.note = partial.note;
  const next = current.concat(entry);
  entries = next.length > LOG_CAP ? next.slice(next.length - LOG_CAP) : next;
  save(entries);
  emit();
  return entry;
}

/** Empties the log. `seq` keeps counting, so numbers stay unique. */
export function clearLog(): void {
  load();
  entries = [];
  save(entries);
  emit();
}

/** Tests only: forget the in-memory copy, as an app restart would. */
export function forgetLogMemoryForTesting(): void {
  entries = null;
  nextSeq = 1;
  persist = { ok: true, stored: 0 };
}

/** Header line, one meta line, then one JSON entry per line, oldest first. */
export function formatLog(list: readonly LogEntry[], meta: Record<string, unknown>): string {
  const lines = ['# pass-lab log v1', JSON.stringify(meta)];
  for (const entry of list) {
    try {
      lines.push(JSON.stringify(entry));
    } catch {
      lines.push(JSON.stringify({ seq: entry.seq, action: entry.action, note: 'unserializable' }));
    }
  }
  return lines.join('\n');
}

/**
 * `formatLog` cut to the newest entries that fit `maxChars` (Android passes a
 * shared text through a Binder transaction of about 1 MB). The meta line says
 * how many entries were left out. Copy still gives the whole log.
 */
export function formatLogLimited(
  list: readonly LogEntry[],
  meta: Record<string, unknown>,
  maxChars: number,
): { text: string; kept: number; total: number } {
  const full = formatLog(list, meta);
  if (full.length <= maxChars) return { text: full, kept: list.length, total: list.length };
  let kept = list.length;
  let text = full;
  while (kept > 0 && text.length > maxChars) {
    kept = Math.max(0, kept - Math.max(1, Math.floor(kept / 4)));
    text = formatLog(list.slice(list.length - kept), {
      ...meta,
      truncated: { kept, total: list.length },
    });
  }
  return { text, kept, total: list.length };
}

// ---------- single flight ----------

/**
 * The plugin call in progress, held at module level so leaving the screen and
 * coming back does not let a second purchase / acknowledge / consume start
 * while the first is still running natively.
 */
export interface Flight {
  readonly action: string;
  readonly input: unknown;
  readonly started: number;
  /** After this time (epoch ms) a new screen may stop waiting for it. */
  readonly deadline: number;
}

let flight: Flight | null = null;
const flightListeners = new Set<() => void>();

function emitFlight(): void {
  for (const cb of Array.from(flightListeners)) {
    try {
      cb();
    } catch {
      // Keep notifying the rest.
    }
  }
}

export function getFlight(): Flight | null {
  return flight;
}

export function subscribeFlight(cb: () => void): () => void {
  flightListeners.add(cb);
  return () => {
    flightListeners.delete(cb);
  };
}

/** Takes the flight; returns null when another call holds it. */
export function beginFlight(action: string, input: unknown, timeoutMs: number): Flight | null {
  if (flight !== null) return null;
  const started = Date.now();
  flight = { action, input, started, deadline: started + timeoutMs };
  emitFlight();
  return flight;
}

/** Releases `held` if it is still the current flight. */
export function endFlight(held: Flight): void {
  if (flight !== held) return;
  flight = null;
  emitFlight();
}

/** Tests only. */
export function resetFlightForTesting(): void {
  flight = null;
  emitFlight();
}
