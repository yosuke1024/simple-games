import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOG_CAP,
  LOG_STORAGE_KEY,
  LOG_STORED_MAX_CHARS,
  SEQ_STORAGE_KEY,
  OTHER_PRODUCT_ID,
  PASS_PRODUCT_ID,
  append,
  assertPassToken,
  clearLog,
  decodeJws,
  errorToJson,
  beginFlight,
  endFlight,
  forgetLogMemoryForTesting,
  formatLog,
  formatLogLimited,
  getEntries,
  getFlight,
  getPersistState,
  resetFlightForTesting,
  passTargets,
  subscribe,
  summarizeTransaction,
  type TxLike,
} from './lab';

function b64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const HEADER = { alg: 'ES256', x5c: ['cert-a', 'cert-b', 'cert-c'] };
const PAYLOAD = { productId: PASS_PRODUCT_ID, note: '結び付け ✓', appAccountToken: 'x' };
const JWS = `${b64url(JSON.stringify(HEADER))}.${b64url(JSON.stringify(PAYLOAD))}.c2lnbmF0dXJl`;

const passTx: TxLike & Record<string, unknown> = {
  productIdentifier: PASS_PRODUCT_ID,
  transactionId: 'PASS-TOKEN-0123456789',
  purchaseToken: 'PASS-TOKEN-0123456789',
  receipt: 'UkVDRUlQVC1CT0RZ',
  jwsRepresentation: JWS,
  purchaseDate: '2026-12-04T00:00:00Z',
  purchaseState: '1',
  isAcknowledged: false,
  orderId: 'GPA.0000-0000',
  environment: 'Sandbox',
};

const otherTx: TxLike & Record<string, unknown> = {
  productIdentifier: OTHER_PRODUCT_ID,
  transactionId: 'SECRET-OTHER-TOKEN-abcdef',
  purchaseToken: 'SECRET-OTHER-TOKEN-abcdef',
  receipt: 'U0VDUkVULVJFQ0VJUFQ=',
  jwsRepresentation: 'SECRET.OTHER.JWS',
  orderId: 'GPA.SECRET-ORDER',
  appAccountToken: 'SECRET-ACCOUNT',
  productType: 'inapp',
  purchaseDate: '2025-01-01T00:00:00Z',
  purchaseState: '1',
  isAcknowledged: true,
};

describe('decodeJws', () => {
  it('decodes header and a UTF-8 payload, keeping only the chain length', () => {
    const decoded = decodeJws(JWS);
    expect(decoded).toEqual({
      ok: true,
      header: { alg: 'ES256', x5cCount: 3 },
      payload: PAYLOAD,
    });
    expect(JSON.stringify(decoded)).not.toContain('cert-a');
  });

  it('rejects a wrong segment count without throwing', () => {
    expect(decodeJws('a.b')).toMatchObject({ ok: false });
    expect(decodeJws('a.b.c.d')).toMatchObject({ ok: false });
    expect(decodeJws('')).toMatchObject({ ok: false });
  });

  it('rejects bad base64', () => {
    expect(decodeJws(`@@@.${b64url('{}')}.x`)).toMatchObject({ ok: false });
    expect(decodeJws(`${b64url('{}')}.a.x`)).toMatchObject({ ok: false });
  });

  it('rejects non-JSON segments', () => {
    expect(decodeJws(`${b64url('not json')}.${b64url('{}')}.x`)).toMatchObject({ ok: false });
    expect(decodeJws(`${b64url('{}')}.${b64url('{oops')}.x`)).toMatchObject({ ok: false });
  });

  it('never throws on a non-string', () => {
    expect(decodeJws(undefined as unknown as string)).toMatchObject({ ok: false });
  });
});

describe('summarizeTransaction', () => {
  it('keeps token and JWS of the pass, drops the receipt for its length', () => {
    const summary = summarizeTransaction(passTx);
    expect(summary).not.toHaveProperty('receipt');
    expect(summary.receiptLength).toBe(String(passTx.receipt).length);
    expect(summary.purchaseToken).toBe(passTx.purchaseToken);
    expect(summary.jwsRepresentation).toBe(JWS);
    expect(summary.jwsLength).toBe(JWS.length);
    expect(summary.jwsDecoded).toMatchObject({ ok: true, payload: PAYLOAD });
    expect(summary.orderId).toBe(passTx.orderId);
    expect(summary.environment).toBe('Sandbox');
  });

  it('keeps only the short allow-list for any other product', () => {
    const summary = summarizeTransaction(otherTx);
    expect(Object.keys(summary).sort()).toEqual(
      [
        'idTail',
        'isAcknowledged',
        'productIdentifier',
        'productType',
        'purchaseDate',
        'purchaseState',
        'revocationDate',
      ].sort(),
    );
    expect(summary.idTail).toBe('abcdef');
    const text = JSON.stringify(summary);
    expect(text).not.toContain('SECRET');
    expect(text).not.toContain(String(otherTx.transactionId));
  });
});

describe('passTargets / assertPassToken', () => {
  const list = [otherTx, passTx, { productIdentifier: PASS_PRODUCT_ID, purchaseToken: '' }];

  it('offers only pass purchases that carry a token', () => {
    expect(passTargets(list)).toEqual([passTx]);
  });

  it('accepts a pass token', () => {
    expect(() => assertPassToken(list, String(passTx.purchaseToken))).not.toThrow();
  });

  it('throws for the other product token and for an unknown token', () => {
    expect(() => assertPassToken(list, String(otherTx.purchaseToken))).toThrow(/remove_ads/);
    expect(() => assertPassToken(list, 'UNKNOWN')).toThrow();
    expect(() => assertPassToken(list, '')).toThrow();
  });
});

describe('errorToJson', () => {
  it('keeps name, message, code and primitive own props', () => {
    const error = Object.assign(new Error('boom'), {
      code: 'E1',
      errorMessage: 'native',
      nested: {},
    });
    const json = errorToJson(error);
    expect(json).toMatchObject({
      name: 'Error',
      message: 'boom',
      code: 'E1',
      errorMessage: 'native',
    });
    expect(json).not.toHaveProperty('nested');
  });

  it('handles non-Error values', () => {
    expect(errorToJson('plain')).toMatchObject({ message: 'plain' });
    expect(errorToJson(null)).toMatchObject({ message: 'null' });
    const hostile = {
      get name(): string {
        throw new Error('no');
      },
    };
    expect(() => errorToJson(hostile)).not.toThrow();
  });
});

describe('log store', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetLogMemoryForTesting();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    forgetLogMemoryForTesting();
  });

  it('numbers entries monotonically and notifies subscribers', () => {
    const cb = vi.fn();
    const stop = subscribe(cb);
    const a = append({ action: 'a', ok: true });
    const b = append({ action: 'b', ok: false });
    stop();
    append({ action: 'c', ok: true });
    expect(b.seq).toBe(a.seq + 1);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(getEntries().map((e) => e.action)).toEqual(['a', 'b', 'c']);
  });

  it(`keeps the newest ${LOG_CAP}`, () => {
    for (let i = 0; i < LOG_CAP + 25; i++) append({ action: `a${i}`, ok: true });
    const entries = getEntries();
    expect(entries).toHaveLength(LOG_CAP);
    expect(entries[0]!.action).toBe('a25');
    expect(entries[LOG_CAP - 1]!.action).toBe(`a${LOG_CAP + 24}`);
  });

  it('survives a reload and continues seq from the stored maximum', () => {
    append({ action: 'first', ok: true });
    const second = append({ action: 'second', ok: true });
    forgetLogMemoryForTesting();
    expect(getEntries().map((e) => e.action)).toEqual(['first', 'second']);
    const third = append({ action: 'third', ok: true });
    expect(third.seq).toBe(second.seq + 1);
    expect(JSON.parse(localStorage.getItem(LOG_STORAGE_KEY)!)).toHaveLength(3);
  });

  it('keeps seq counting after clearLog', () => {
    const a = append({ action: 'a', ok: true });
    clearLog();
    expect(getEntries()).toEqual([]);
    expect(append({ action: 'b', ok: true }).seq).toBe(a.seq + 1);
  });

  it('keeps seq counting when the log is cleared and the app is relaunched', () => {
    append({ action: 'a', ok: true });
    const b = append({ action: 'b', ok: true });
    clearLog();
    expect(JSON.parse(localStorage.getItem(LOG_STORAGE_KEY)!)).toEqual([]);
    expect(localStorage.getItem(SEQ_STORAGE_KEY)).toBe(String(b.seq + 1));
    forgetLogMemoryForTesting();
    expect(getEntries()).toEqual([]);
    expect(append({ action: 'after-relaunch', ok: true }).seq).toBe(b.seq + 1);
  });

  it('retries once without the oldest quarter when setItem throws', () => {
    for (let i = 0; i < 8; i++) append({ action: `a${i}`, ok: true });
    const original = Storage.prototype.setItem;
    let calls = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      // The seq key is written after every save; count the log's own writes.
      if (key === LOG_STORAGE_KEY) calls++;
      if (key === LOG_STORAGE_KEY && calls === 1) throw new Error('QuotaExceededError');
      original.call(this, key, value);
    });
    append({ action: 'a8', ok: true });
    expect(calls).toBe(2);
    const stored = JSON.parse(localStorage.getItem(LOG_STORAGE_KEY)!) as { action: string }[];
    expect(stored).toHaveLength(7);
    expect(stored[0]!.action).toBe('a2');
    expect(getEntries()).toHaveLength(9);
  });

  it('tolerates setItem always throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('unavailable');
    });
    expect(() => append({ action: 'a', ok: true })).not.toThrow();
    expect(getEntries()).toHaveLength(1);
  });

  it('reports a total save failure and never reuses seq after a relaunch', () => {
    const first = append({ action: 'stored', ok: true });
    expect(getPersistState()).toEqual({ ok: true, stored: 1 });
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      // The log no longer fits at all; the small seq key still does.
      if (key === LOG_STORAGE_KEY) throw new Error('QuotaExceededError');
      original.call(this, key, value);
    });
    const lost = append({ action: 'lost', ok: true });
    expect(getPersistState().ok).toBe(false);
    expect(localStorage.getItem(SEQ_STORAGE_KEY)).toBe(String(lost.seq + 1));
    vi.restoreAllMocks();
    forgetLogMemoryForTesting();
    expect(getEntries().map((e) => e.action)).toEqual(['stored']);
    const next = append({ action: 'after-relaunch', ok: true });
    expect(next.seq).toBeGreaterThan(lost.seq);
    expect(first.seq).toBeLessThan(lost.seq);
  });

  it('keeps dropping the oldest until the log fits', () => {
    for (let i = 0; i < 40; i++) append({ action: `a${i}`, ok: true });
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === LOG_STORAGE_KEY && (JSON.parse(value) as unknown[]).length > 10) {
        throw new Error('QuotaExceededError');
      }
      original.call(this, key, value);
    });
    append({ action: 'newest', ok: true });
    const stored = JSON.parse(localStorage.getItem(LOG_STORAGE_KEY)!) as { action: string }[];
    expect(stored.length).toBeLessThanOrEqual(10);
    expect(stored.length).toBeGreaterThan(0);
    expect(stored[stored.length - 1]!.action).toBe('newest');
    expect(getPersistState()).toEqual({ ok: true, stored: stored.length });
    expect(getEntries()).toHaveLength(41);
  });

  it('stores only the newest entries that fit the byte budget', () => {
    const big = 'x'.repeat(Math.ceil(LOG_STORED_MAX_CHARS / 20));
    for (let i = 0; i < 30; i++) append({ action: `big${i}`, ok: true, result: big });
    const raw = localStorage.getItem(LOG_STORAGE_KEY)!;
    expect(raw.length).toBeLessThanOrEqual(LOG_STORED_MAX_CHARS);
    const stored = JSON.parse(raw) as { action: string }[];
    expect(stored[stored.length - 1]!.action).toBe('big29');
    expect(getPersistState().stored).toBe(stored.length);
    expect(stored.length).toBeLessThan(30);
    expect(getEntries()).toHaveLength(30);
  });

  it('ignores a corrupt stored log', () => {
    localStorage.setItem(LOG_STORAGE_KEY, '{not json');
    expect(getEntries()).toEqual([]);
    expect(append({ action: 'a', ok: true }).seq).toBe(1);
  });

  it('makes input and result JSON-safe', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const entry = append({ action: 'x', ok: true, result: circular, input: { n: 1 } });
    expect(entry.input).toEqual({ n: 1 });
    expect(entry.result).toMatchObject({ unserializable: true });
  });
});

describe('formatLog', () => {
  it('is a header, a meta line, then one JSON entry per line, oldest first', () => {
    const entries = [
      { seq: 1, at: '2026-12-04T00:00:00.000Z', action: 'a', ok: true },
      {
        seq: 2,
        at: '2026-12-04T00:00:01.000Z',
        action: 'b',
        ok: false,
        error: { message: 'x\ny' },
      },
    ];
    const lines = formatLog(entries, { platform: 'android', lab: 1 }).split('\n');
    expect(lines[0]).toBe('# pass-lab log v1');
    expect(JSON.parse(lines[1]!)).toEqual({ platform: 'android', lab: 1 });
    expect(lines).toHaveLength(4);
    expect(JSON.parse(lines[2]!)).toEqual(entries[0]);
    expect(JSON.parse(lines[3]!)).toEqual(entries[1]);
  });

  it('formatLogLimited keeps the newest entries under the limit and says so in the meta line', () => {
    const entries = Array.from({ length: 50 }, (_, i) => ({
      seq: i + 1,
      at: '2026-12-04T00:00:00.000Z',
      action: `a${i}`,
      ok: true,
      result: 'y'.repeat(200),
    }));
    const whole = formatLogLimited(entries, { lab: 1 }, 1_000_000);
    expect(whole).toMatchObject({ kept: 50, total: 50 });
    expect(whole.text).toBe(formatLog(entries, { lab: 1 }));

    const cut = formatLogLimited(entries, { lab: 1 }, 3_000);
    expect(cut.text.length).toBeLessThanOrEqual(3_000);
    expect(cut.kept).toBeGreaterThan(0);
    expect(cut.kept).toBeLessThan(50);
    const lines = cut.text.split('\n');
    expect(lines[0]).toBe('# pass-lab log v1');
    expect(JSON.parse(lines[1]!)).toEqual({ lab: 1, truncated: { kept: cut.kept, total: 50 } });
    expect(lines).toHaveLength(cut.kept + 2);
    expect((JSON.parse(lines[lines.length - 1]!) as { action: string }).action).toBe('a49');
  });
});

describe('single flight store', () => {
  afterEach(() => resetFlightForTesting());

  it('holds one flight at a time and releases only the holder', () => {
    const a = beginFlight('purchase', { x: 1 }, 1_000);
    expect(a).not.toBeNull();
    expect(beginFlight('consume', null, 1_000)).toBeNull();
    expect(getFlight()?.action).toBe('purchase');
    endFlight({ ...a! });
    expect(getFlight()).toBe(a);
    endFlight(a!);
    expect(getFlight()).toBeNull();
  });
});
