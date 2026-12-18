import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiRequest, REQUEST_TIMEOUT_MS } from '../../api/client';
import { ClubApiError } from '../../api/errors';
import {
  activate,
  PASS_REQUEST_TIMEOUT_MS,
  recover,
  type ActivateRequest,
  type PassProof,
} from './activateApi';
import {
  activateApplied,
  activatePending,
  ANDROID_TOKEN,
  boundElsewhereBody,
  errorBody,
  IOS_JWS,
  ORIGIN,
  OWNER_TOKEN,
  PASS_ERROR_STATUS,
  recovered,
  RECOVERED_TOKEN,
} from './__fixtures__/wire';

function reply(
  status: number,
  body: unknown,
  headers: Record<string, string> = { 'X-Club-Api': '1' },
) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}
type FetchMock = typeof fetch & ReturnType<typeof vi.fn>;
const answering = (response: Response) => vi.fn().mockResolvedValue(response) as FetchMock;
const IOS: PassProof = { platform: 'ios', signedTransaction: IOS_JWS };
const ANDROID: PassProof = { platform: 'android', purchaseToken: ANDROID_TOKEN };
const activateWith = (status: number, body: unknown, request: ActivateRequest = ANDROID) =>
  activate(ORIGIN, OWNER_TOKEN, request, answering(reply(status, body)));
const recoverWith = (status: number, body: unknown, proof: PassProof = IOS) =>
  recover(ORIGIN, proof, answering(reply(status, body)));
const sentBody = (f: FetchMock): unknown => JSON.parse(f.mock.calls[0]![1].body as string);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
const clone = (value: unknown): Raw => JSON.parse(JSON.stringify(value)) as Raw;
/** Nothing in an outcome may carry the proof. */
const expectNoProof = (outcome: unknown): void => {
  const text = JSON.stringify(outcome);
  expect(text).not.toContain(ANDROID_TOKEN);
  expect(text).not.toContain(IOS_JWS);
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the requests (managed-clubs.md chapter 9 「パスの API」 購入証明)', () => {
  it('activate sends an iOS proof as exactly platform and signedTransaction, with the bearer', async () => {
    const f = answering(reply(200, activateApplied));
    await activate(ORIGIN, OWNER_TOKEN, IOS, f);
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${ORIGIN}/api/v1/managed/passes/activate`);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe(`Bearer ${OWNER_TOKEN}`);
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(sentBody(f)).toEqual({ platform: 'ios', signedTransaction: IOS_JWS });
  });
  it('activate sends an Android proof as exactly platform and purchaseToken', async () => {
    const f = answering(reply(200, activateApplied));
    await activate(ORIGIN, OWNER_TOKEN, ANDROID, f);
    expect(sentBody(f)).toEqual({ platform: 'android', purchaseToken: ANDROID_TOKEN });
  });
  it('activate adds preconsume: true only for an Android request that asks for it', async () => {
    const f = answering(reply(200, activateApplied));
    await activate(ORIGIN, OWNER_TOKEN, { ...ANDROID, preconsume: true }, f);
    expect(sentBody(f)).toEqual({
      platform: 'android',
      purchaseToken: ANDROID_TOKEN,
      preconsume: true,
    });
  });
  it('activate sends preconsume: true and nothing else the caller’s Android object carries', async () => {
    const f = answering(reply(200, activateApplied));
    const android = { ...ANDROID, preconsume: true, orderId: 'x' };
    await activate(ORIGIN, OWNER_TOKEN, android as unknown as ActivateRequest, f);
    expect(sentBody(f)).toEqual({
      platform: 'android',
      purchaseToken: ANDROID_TOKEN,
      preconsume: true,
    });
  });
  it.each<[string, ActivateRequest]>([
    ['preconsume: false', { platform: 'android', purchaseToken: ANDROID_TOKEN, preconsume: false }],
    ['preconsume absent', { platform: 'android', purchaseToken: ANDROID_TOKEN }],
  ])('activate with %s sends no preconsume key', async (_reason, request) => {
    const f = answering(reply(200, activateApplied));
    await activate(ORIGIN, OWNER_TOKEN, request, f);
    const body = sentBody(f) as Raw;
    expect(body).toEqual({ platform: 'android', purchaseToken: ANDROID_TOKEN });
    expect('preconsume' in body).toBe(false);
  });
  it('activate never sends a key the caller’s object carries beyond the proof', async () => {
    const f = answering(reply(200, activateApplied));
    const ios = { ...IOS, preconsume: true, transactionId: '1', extra: 'x' };
    await activate(ORIGIN, OWNER_TOKEN, ios as unknown as ActivateRequest, f);
    expect(sentBody(f)).toEqual({ platform: 'ios', signedTransaction: IOS_JWS });
    const g = answering(reply(200, activateApplied));
    const android = { ...ANDROID, orderId: 'x', preconsume: 'yes' };
    await activate(ORIGIN, OWNER_TOKEN, android as unknown as ActivateRequest, g);
    expect(sentBody(g)).toEqual({ platform: 'android', purchaseToken: ANDROID_TOKEN });
  });
  it.each<[string, PassProof]>([
    ['iOS', IOS],
    ['Android', ANDROID],
  ])('recover sends the %s proof with no Authorization header', async (_name, proof) => {
    const f = answering(reply(200, recovered));
    await recover(ORIGIN, proof, f);
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${ORIGIN}/api/v1/managed/passes/recover`);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBeUndefined();
    expect(sentBody(f)).toEqual(
      proof.platform === 'ios'
        ? { platform: 'ios', signedTransaction: IOS_JWS }
        : { platform: 'android', purchaseToken: ANDROID_TOKEN },
    );
  });
  it('recover handed an object carrying preconsume does not send it', async () => {
    const f = answering(reply(200, recovered));
    const handed = { ...ANDROID, preconsume: true, extra: 1 };
    await recover(ORIGIN, handed as unknown as PassProof, f);
    expect(sentBody(f)).toEqual({ platform: 'android', purchaseToken: ANDROID_TOKEN });
  });
  it.each(['https://club.example.com/', 'http://club.example.com', `${ORIGIN}/clubs/c_one`, ''])(
    'a bad origin %j throws invalid_request on both, with no request',
    async (origin) => {
      const f = vi.fn() as FetchMock;
      const calls: Array<() => Promise<unknown>> = [
        () => activate(origin, OWNER_TOKEN, ANDROID, f),
        () => recover(origin, IOS, f),
      ];
      for (const call of calls) {
        const outcome = await Promise.resolve()
          .then(call)
          .then(
            (value) => value,
            (e: unknown) => e,
          );
        expect(outcome).toBeInstanceOf(ClubApiError);
        expect(outcome).toMatchObject({ code: 'invalid_request', status: 0 });
      }
      expect(f).not.toHaveBeenCalled();
    },
  );
});

describe('the 35 s deadline', () => {
  it('is longer than the default', () => {
    expect(PASS_REQUEST_TIMEOUT_MS).toBe(35_000);
    expect(PASS_REQUEST_TIMEOUT_MS).toBeGreaterThan(REQUEST_TIMEOUT_MS);
  });
  it.each(['activate', 'recover'] as const)(
    '%s is pending at 10 s and at 34,999 ms, temporary unreachable at 35 s, one request',
    async (which) => {
      vi.useFakeTimers();
      let signal: AbortSignal | undefined;
      const f = vi.fn((_url: string, init: RequestInit) => {
        signal = init.signal ?? undefined;
        return new Promise<Response>(() => {});
      }) as unknown as FetchMock;
      let outcome: unknown = 'pending';
      const call =
        which === 'activate' ? activate(ORIGIN, OWNER_TOKEN, ANDROID, f) : recover(ORIGIN, IOS, f);
      call.then(
        (value) => (outcome = value),
        (e: unknown) => (outcome = e),
      );
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
      expect(outcome).toBe('pending');
      await vi.advanceTimersByTimeAsync(PASS_REQUEST_TIMEOUT_MS - REQUEST_TIMEOUT_MS - 1);
      expect(outcome).toBe('pending');
      expect(signal?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(outcome).toEqual({ kind: 'temporary', code: 'unreachable' });
      expect(signal?.aborted).toBe(true);
      expect(f).toHaveBeenCalledTimes(1);
      // No retry and no timer of its own.
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});

describe('activate (「`POST /passes/activate`」)', () => {
  it('200 applied reads the owner space', async () => {
    const outcome = await activateWith(200, activateApplied);
    expect(outcome).toEqual({
      kind: 'applied',
      space: {
        owner: activateApplied.owner,
        limits: activateApplied.limits,
        clubs: activateApplied.clubs,
        benefits: activateApplied.benefits,
      },
    });
  });
  it('200 already-applied reads the owner space', async () => {
    const outcome = await activateWith(200, { ...activateApplied, result: 'already-applied' });
    expect(outcome).toMatchObject({
      kind: 'already-applied',
      space: { owner: activateApplied.owner },
    });
  });
  it.each<[string, (raw: Raw) => void]>([
    [
      'a club on another host',
      (r) => (r.clubs[0].endpoint = 'https://other.example.com/clubs/c_fixture1'),
    ],
    ['a wrong capacity', (r) => (r.limits.maxClubs = 1)],
    ['no owner', (r) => delete r.owner],
    ['a broken benefit', (r) => (r.benefits.adRemoval.memberCount = 6)],
  ])(
    'applied with a body the owner-space validator refuses (%s) is still applied, space null',
    async (_r, change) => {
      for (const result of ['applied', 'already-applied']) {
        const body = clone({ ...activateApplied, result });
        change(body);
        expect(await activateWith(200, body)).toEqual({ kind: result, space: null });
      }
    },
  );
  it('202 pending is pending', async () => {
    expect(await activateWith(202, activatePending)).toEqual({ kind: 'pending' });
  });
  it('a pending result with a 200 is pending too: the result decides, not the status', async () => {
    expect(await activateWith(200, activatePending)).toEqual({ kind: 'pending' });
  });
  it.each<[string, unknown]>([
    ['a body that is not an object', 'applied'],
    ['an array', [activatePending]],
    ['no v', { result: 'applied' }],
    ['v 2 with pending', { v: 2, result: 'pending' }],
    ['v 2 with applied', { ...activateApplied, v: 2 }],
    ['an unknown result', { ...activateApplied, result: 'recovered' }],
    ['no result', { v: 1 }],
    ['v as the text "1" with applied', { ...activateApplied, v: '1' }],
    ['v as the text "1" with pending', { v: '1', result: 'pending' }],
  ])('any other 2xx body (%s) is temporary malformed_response', async (_r, body) => {
    expect(await activateWith(200, body)).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it('a 200 whose body is not JSON is temporary malformed_response', async () => {
    const f = answering(new Response('<html>', { status: 200, headers: { 'X-Club-Api': '1' } }));
    expect(await activate(ORIGIN, OWNER_TOKEN, ANDROID, f)).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it('a 204 with no body is temporary malformed_response', async () => {
    const f = answering(new Response(null, { status: 204, headers: { 'X-Club-Api': '1' } }));
    expect(await activate(ORIGIN, OWNER_TOKEN, ANDROID, f)).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it('409 pass_revoked is revoked', async () => {
    expect(await activateWith(409, errorBody('pass_revoked'))).toEqual({ kind: 'revoked' });
  });
  it.each([true, false])('409 pass_bound_elsewhere carries appliedElsewhere %s', async (value) => {
    expect(await activateWith(409, boundElsewhereBody(value))).toEqual({
      kind: 'elsewhere',
      appliedElsewhere: value,
    });
  });
  it.each<[string, unknown]>([
    ['missing', errorBody('pass_bound_elsewhere')],
    [
      'the text "true"',
      { error: { code: 'pass_bound_elsewhere', message: 'x', appliedElsewhere: 'true' } },
    ],
    ['1', { error: { code: 'pass_bound_elsewhere', message: 'x', appliedElsewhere: 1 } }],
    ['null', { error: { code: 'pass_bound_elsewhere', message: 'x', appliedElsewhere: null } }],
  ])('an appliedElsewhere that is %s reads false (never leads to a consume)', async (_r, body) => {
    expect(await activateWith(409, body)).toEqual({ kind: 'elsewhere', appliedElsewhere: false });
  });
  it('409 pass_unbound is unbound', async () => {
    expect(await activateWith(409, errorBody('pass_unbound'))).toEqual({ kind: 'unbound' });
  });
  it.each<[number, string]>([
    [400, 'purchase_invalid'],
    [400, 'invalid_request'],
    [413, 'too_large'],
  ])('%i %s is invalid', async (status, code) => {
    expect(await activateWith(status, errorBody(code))).toEqual({ kind: 'invalid' });
  });
  it.each<[number, string]>([
    [404, 'passes_disabled'],
    [404, 'not_found'],
  ])('%i %s is disabled', async (status, code) => {
    expect(await activateWith(status, errorBody(code))).toEqual({ kind: 'disabled' });
  });
  it('401 unauthorized is unauthorized', async () => {
    expect(await activateWith(401, errorBody('unauthorized'))).toEqual({ kind: 'unauthorized' });
  });
  it.each<[number, string, string]>([
    [429, 'rate_limited', 'rate_limited'],
    [500, 'internal_error', 'internal_error'],
    [503, 'pass_verification_unavailable', 'pass_verification_unavailable'],
    [403, 'forbidden', 'forbidden'],
    [409, 'force_required', 'internal_error'],
    [418, 'teapot', 'internal_error'],
    // Codes of the recover route, should they ever answer here.
    [409, 'pass_proof_stale', 'pass_proof_stale'],
    [404, 'pass_not_found', 'pass_not_found'],
    [429, 'recover_limited', 'recover_limited'],
    // The pass routes never answer it; a code a route does not answer reads as temporary.
    [501, 'unsupported_version', 'unsupported_version'],
  ])('%i %s is temporary %s', async (status, code, expected) => {
    expect(await activateWith(status, errorBody(code))).toEqual({
      kind: 'temporary',
      code: expected,
    });
  });
  it('no response is temporary unreachable', async () => {
    const f = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as FetchMock;
    expect(await activate(ORIGIN, OWNER_TOKEN, ANDROID, f)).toEqual({
      kind: 'temporary',
      code: 'unreachable',
    });
  });
  it('a platform page without X-Club-Api is temporary unreachable', async () => {
    expect(
      await activate(
        ORIGIN,
        OWNER_TOKEN,
        ANDROID,
        answering(reply(404, errorBody('not_found'), {})),
      ),
    ).toEqual({ kind: 'temporary', code: 'unreachable' });
  });
  it('an unknown X-Club-Api is unsupported, not temporary (club.md §10)', async () => {
    expect(
      await activate(
        ORIGIN,
        OWNER_TOKEN,
        ANDROID,
        answering(reply(200, activateApplied, { 'X-Club-Api': '2' })),
      ),
    ).toEqual({ kind: 'unsupported' });
  });
  it('rethrows anything that is not a ClubApiError', async () => {
    const boom = new RangeError('boom');
    const f = vi.fn(() => {
      throw boom;
    });
    vi.stubGlobal('navigator', {
      get onLine(): boolean {
        throw boom;
      },
    });
    await expect(activate(ORIGIN, OWNER_TOKEN, ANDROID, f as unknown as typeof fetch)).rejects.toBe(
      boom,
    );
    await expect(recover(ORIGIN, IOS, f as unknown as typeof fetch)).rejects.toBe(boom);
  });
});

describe('recover (「`POST /passes/recover`」)', () => {
  it('200 recovered returns the new key', async () => {
    expect(await recoverWith(200, recovered)).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
  });
  it('reads only result and the key: no v and a broken owner are still recovered', async () => {
    const body = {
      result: 'recovered',
      ownerToken: RECOVERED_TOKEN,
      owner: { plan: 'x' },
      applied: 'maybe',
    };
    expect(await recoverWith(200, body)).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
    expect(await recoverWith(200, { ...recovered, v: 2, owner: null })).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
  });
  it.each([16, 128])('a key of %i characters is recovered', async (length) => {
    const ownerToken = 'k'.repeat(length);
    expect(await recoverWith(200, { ...recovered, ownerToken })).toEqual({
      kind: 'recovered',
      ownerToken,
    });
  });
  it('a key of the punctuation a header can carry comes back byte for byte', async () => {
    const ownerToken = '!#$%&+-./:=?@_~' + 'Aa0'.repeat(3);
    expect(ownerToken).toHaveLength(24);
    expect(await recoverWith(200, { ...recovered, ownerToken })).toEqual({
      kind: 'recovered',
      ownerToken,
    });
  });
  it.each<[string, string]>([
    ['a space first', ' ' + 'k'.repeat(16)],
    ['a space last', 'k'.repeat(16) + ' '],
    ['a line break first', '\n' + 'k'.repeat(16)],
    ['a line break last', 'k'.repeat(16) + '\n'],
    ['a line break inside', 'k'.repeat(8) + '\n' + 'k'.repeat(8)],
    ['a tab first', '\t' + 'k'.repeat(16)],
    ['a tab last', 'k'.repeat(16) + '\t'],
    ['U+007F (DEL) last', 'k'.repeat(16) + '\u007f'],
    ['U+00E9 first', '\u00e9' + 'k'.repeat(16)],
    ['U+00E9 last', 'k'.repeat(16) + '\u00e9'],
    ['U+3042 first', '\u3042' + 'k'.repeat(16)],
    ['U+3042 last', 'k'.repeat(16) + '\u3042'],
  ])('a key holding %s is temporary malformed_response', async (_r, ownerToken) => {
    expect(await recoverWith(200, { ...recovered, ownerToken })).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it.each<[string, unknown]>([
    ['15 characters', 'k'.repeat(15)],
    ['129 characters', 'k'.repeat(129)],
    ['a number', 1234567890123456],
    ['null', null],
    ['missing', undefined],
  ])('a key of %s is temporary malformed_response', async (_r, ownerToken) => {
    expect(await recoverWith(200, { ...recovered, ownerToken })).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it.each<[string, unknown]>([
    ['a body that is not an object', RECOVERED_TOKEN],
    ['JSON null', null],
    ['an array', [recovered]],
    ['another result', { ...recovered, result: 'applied' }],
    ['no result', { ownerToken: RECOVERED_TOKEN }],
  ])('any other 2xx body (%s) is temporary malformed_response', async (_r, body) => {
    expect(await recoverWith(200, body)).toEqual({ kind: 'temporary', code: 'malformed_response' });
  });
  it.each<[number, string]>([
    [400, 'invalid_request'],
    [400, 'purchase_invalid'],
    [413, 'too_large'],
    [404, 'pass_not_found'],
  ])('%i %s moves to the next proof, not revoked', async (status, code) => {
    expect(await recoverWith(status, errorBody(code))).toEqual({ kind: 'next', revoked: false });
  });
  it('409 pass_revoked moves to the next proof, revoked', async () => {
    expect(await recoverWith(409, errorBody('pass_revoked'))).toEqual({
      kind: 'next',
      revoked: true,
    });
  });
  it.each<[number, string]>([
    [404, 'passes_disabled'],
    [404, 'not_found'],
  ])('%i %s is unavailable', async (status, code) => {
    expect(await recoverWith(status, errorBody(code))).toEqual({ kind: 'unavailable' });
  });
  it('409 pass_proof_stale is stale', async () => {
    expect(await recoverWith(409, errorBody('pass_proof_stale'))).toEqual({ kind: 'stale' });
  });
  it('429 recover_limited is limited', async () => {
    expect(await recoverWith(429, errorBody('recover_limited'))).toEqual({ kind: 'limited' });
  });
  it.each<[number, string, string]>([
    [401, 'unauthorized', 'unauthorized'],
    [429, 'rate_limited', 'rate_limited'],
    [500, 'internal_error', 'internal_error'],
    [503, 'pass_verification_unavailable', 'pass_verification_unavailable'],
    [403, 'forbidden', 'forbidden'],
    [409, 'pass_unbound', 'pass_unbound'],
    [409, 'pass_bound_elsewhere', 'pass_bound_elsewhere'],
    [418, 'teapot', 'internal_error'],
    // The pass routes never answer it; a code a route does not answer reads as temporary.
    [501, 'unsupported_version', 'unsupported_version'],
  ])('%i %s is temporary %s', async (status, code, expected) => {
    expect(await recoverWith(status, errorBody(code))).toEqual({
      kind: 'temporary',
      code: expected,
    });
  });
  it('an unknown X-Club-Api is unsupported, not temporary (club.md §10)', async () => {
    expect(
      await recover(ORIGIN, IOS, answering(reply(200, recovered, { 'X-Club-Api': '2' }))),
    ).toEqual({ kind: 'unsupported' });
  });
  it('a 200 whose body is not JSON is temporary malformed_response', async () => {
    const f = answering(new Response('<html>', { status: 200, headers: { 'X-Club-Api': '1' } }));
    expect(await recover(ORIGIN, IOS, f)).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it('a 204 with no body is temporary malformed_response', async () => {
    const f = answering(new Response(null, { status: 204, headers: { 'X-Club-Api': '1' } }));
    expect(await recover(ORIGIN, IOS, f)).toEqual({
      kind: 'temporary',
      code: 'malformed_response',
    });
  });
  it('no response and a platform page are temporary unreachable', async () => {
    const f = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as FetchMock;
    expect(await recover(ORIGIN, IOS, f)).toEqual({ kind: 'temporary', code: 'unreachable' });
    expect(await recover(ORIGIN, IOS, answering(reply(502, 'Bad gateway', {})))).toEqual({
      kind: 'temporary',
      code: 'unreachable',
    });
  });
});

describe('the fixture and the proof', () => {
  it('every pass code of the fixture is a code the client knows, and its status comes through unchanged', async () => {
    for (const [code, status] of Object.entries(PASS_ERROR_STATUS)) {
      const send = createApiRequest(ORIGIN, OWNER_TOKEN, answering(reply(status, errorBody(code))));
      const error = await send('POST', '/managed/passes/activate', {}).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error, code).toBeInstanceOf(ClubApiError);
      expect(error, code).toMatchObject({ code, status });
    }
  });
  it('the recovered fixture has exactly five keys and a key in the reissued shape', () => {
    expect(Object.keys(recovered).sort()).toEqual([
      'applied',
      'owner',
      'ownerToken',
      'result',
      'v',
    ]);
    expect(RECOVERED_TOKEN).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('no outcome of either call contains the proof', async () => {
    const answers: Array<[number, unknown]> = [
      [200, activateApplied],
      [200, { ...activateApplied, result: 'already-applied' }],
      [202, activatePending],
      [200, recovered],
      [200, { v: 1, result: 'odd', echo: ANDROID_TOKEN, jws: IOS_JWS }],
      [409, boundElsewhereBody(true)],
      [409, { error: { code: 'pass_revoked', message: ANDROID_TOKEN + IOS_JWS } }],
      [400, { error: { code: 'purchase_invalid', message: IOS_JWS } }],
      ...Object.entries(PASS_ERROR_STATUS).map(([code, status]): [number, unknown] => [
        status,
        errorBody(code, `${ANDROID_TOKEN} ${IOS_JWS}`),
      ]),
      [500, { error: { code: 'internal_error', message: ANDROID_TOKEN } }],
    ];
    for (const [status, body] of answers) {
      for (const proof of [IOS, ANDROID]) {
        expectNoProof(await activateWith(status, body, proof));
        expectNoProof(await recoverWith(status, body, proof));
      }
    }
  });
});
