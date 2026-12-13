import { afterEach, describe, expect, it, vi } from 'vitest';
import { REQUEST_TIMEOUT_MS } from '../api/client';
import { ClubApiError } from '../api/errors';
import { fetchPasses, validatePasses } from './passesApi';
import {
  basicOwner,
  BINDING,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
  passesAfterPurchase,
  passesDisabled,
  passesOpenTrial,
  passesSalesEnded,
  PRODUCT,
} from './native/__fixtures__/wire';

function reply(
  status: number,
  body: unknown,
  headers: Record<string, string> = { 'X-Club-Api': '1' },
) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}
const fetching = (response: Response) =>
  vi.fn().mockResolvedValue(response) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const read = (body: unknown, status = 200) =>
  fetchPasses(ORIGIN, OWNER_TOKEN, fetching(reply(status, body)));
async function failure(promise: Promise<unknown>): Promise<ClubApiError> {
  const outcome = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(outcome).toBeInstanceOf(ClubApiError);
  return outcome as ClubApiError;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
const clone = (value: unknown): Raw => JSON.parse(JSON.stringify(value)) as Raw;
const changed = (base: unknown, change: (raw: Raw) => void): Raw => {
  const raw = clone(base);
  change(raw);
  return raw;
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('GET /managed/passes — "no pass here" (managed-clubs.md chapter 9 「パスの API」)', () => {
  it('200 enabled:false is unavailable', async () => {
    expect(await read(passesDisabled)).toEqual({ kind: 'unavailable' });
  });
  it('404 not_found (a service without the route) is unavailable', async () => {
    expect(await read(errorBody('not_found'), 404)).toEqual({ kind: 'unavailable' });
  });
  it('404 passes_disabled is unavailable', async () => {
    expect(await read(errorBody('passes_disabled'), 404)).toEqual({ kind: 'unavailable' });
  });
  it('enabled:false with a non-empty passes list is still unavailable', async () => {
    expect(await read({ ...passesDisabled, passes: [{ anything: true }] })).toEqual({
      kind: 'unavailable',
    });
  });
});

describe('GET /managed/passes — enabled', () => {
  it('reads a Trial with sales open', async () => {
    expect(await read(passesOpenTrial)).toEqual({
      kind: 'enabled',
      sales: 'open',
      purchasable: true,
      products: { ios: PRODUCT, android: PRODUCT },
      binding: passesOpenTrial.binding,
      owner: passesOpenTrial.owner,
    });
  });
  it('reads the contract after a purchase as enabled with the Basic owner', async () => {
    expect(await read(passesAfterPurchase)).toEqual({
      kind: 'enabled',
      sales: 'open',
      purchasable: true,
      products: { ios: PRODUCT, android: PRODUCT },
      binding: BINDING,
      owner: basicOwner,
    });
  });
  it('reads sales ended as not purchasable', async () => {
    expect(await read(passesSalesEnded)).toMatchObject({
      kind: 'enabled',
      sales: 'ended',
      purchasable: false,
    });
  });
  it('reads a contract that is not purchasable while sales are open', async () => {
    const body = { ...passesAfterPurchase, purchasable: false };
    expect(await read(body)).toMatchObject({ sales: 'open', purchasable: false });
  });
  it('returns fresh copies with only the known keys', async () => {
    const body = changed(passesOpenTrial, (r) => {
      r.products.web = 'x';
      r.owner.email = 'x';
      r.extra = 1;
    });
    const view = validatePasses(body);
    expect(view).toEqual(validatePasses(passesOpenTrial));
    if (view?.kind !== 'enabled') throw new Error('expected enabled');
    expect(view.products).not.toBe(body.products);
    expect(view.owner).not.toBe(body.owner);
    expect(Object.keys(view).sort()).toEqual(
      ['binding', 'kind', 'owner', 'products', 'purchasable', 'sales'].sort(),
    );
  });
  it('still reads passes whose elements carry unknown values', async () => {
    const body = changed(passesAfterPurchase, (r) => {
      r.passes.push({ id: 7, state: 'something-new', future: { nested: [1] } }, null, 'text');
    });
    expect(await read(body)).toMatchObject({ kind: 'enabled' });
  });
  it('reads purchasable while sales ended as not purchasable, not as malformed', async () => {
    const view = await read({ ...passesSalesEnded, purchasable: true });
    expect(view).toMatchObject({ kind: 'enabled', sales: 'ended', purchasable: false });
  });
  it('passes an expired Basic owner through unchanged', async () => {
    const owner = { ...basicOwner, status: 'expired' };
    const view = await read({ ...passesAfterPurchase, purchasable: false, owner });
    if (view.kind !== 'enabled') throw new Error('expected enabled');
    expect(view.owner).toEqual(owner);
  });
  it('accepts a product id of one character', async () => {
    const body = { ...passesOpenTrial, products: { ios: 'a', android: PRODUCT } };
    expect(await read(body)).toMatchObject({ products: { ios: 'a', android: PRODUCT } });
  });
  it('checks product ids for form only: another well-formed id is accepted', async () => {
    const body = { ...passesOpenTrial, products: { ios: 'com.example.other', android: 'other_1' } };
    expect(await read(body)).toMatchObject({
      products: { ios: 'com.example.other', android: 'other_1' },
    });
  });
});

describe('GET /managed/passes — the request', () => {
  it('GETs ${origin}/api/v1/managed/passes with the owner key as bearer and no body', async () => {
    const f = fetching(reply(200, passesOpenTrial));
    await fetchPasses(ORIGIN, OWNER_TOKEN, f);
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe(`${ORIGIN}/api/v1/managed/passes`);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe(`Bearer ${OWNER_TOKEN}`);
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.body).toBeUndefined();
  });
  it('uses the default 10 s deadline', async () => {
    vi.useFakeTimers();
    const f = vi.fn(() => new Promise<Response>(() => {}));
    let outcome: unknown = 'pending';
    fetchPasses(ORIGIN, OWNER_TOKEN, f as unknown as typeof fetch).then(
      () => (outcome = 'resolved'),
      (e: unknown) => (outcome = e),
    );
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    expect(outcome).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toMatchObject({ code: 'unreachable', status: null });
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each([
    'https://club.example.com/',
    'https://club.example.com/clubs/c_one',
    'http://club.example.com',
    'not a url',
  ])('throws invalid_request for the origin %j before any request', async (origin) => {
    const f = vi.fn();
    const error = await failure(
      Promise.resolve().then(() => fetchPasses(origin, OWNER_TOKEN, f as unknown as typeof fetch)),
    );
    expect(error).toMatchObject({ code: 'invalid_request', status: 0 });
    expect(f).not.toHaveBeenCalled();
  });
});

describe('GET /managed/passes — errors other than "no pass here" reach the caller unchanged', () => {
  it.each<[number, string]>([
    [401, 'unauthorized'],
    [429, 'rate_limited'],
    [500, 'internal_error'],
    [503, 'pass_verification_unavailable'],
    [400, 'invalid_request'],
    [409, 'pass_revoked'],
  ])('%i %s is rethrown', async (status, code) => {
    expect(await failure(read(errorBody(code), status))).toMatchObject({ code, status });
  });
  it('no response is rethrown as unreachable', async () => {
    const f = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(
      await failure(fetchPasses(ORIGIN, OWNER_TOKEN, f as unknown as typeof fetch)),
    ).toMatchObject({ code: 'unreachable', status: null });
  });
  it('a platform 404 page without X-Club-Api is unreachable, never unavailable', async () => {
    const f = fetching(reply(404, errorBody('not_found'), {}));
    expect(await failure(fetchPasses(ORIGIN, OWNER_TOKEN, f))).toMatchObject({
      code: 'unreachable',
      status: 404,
    });
  });
  it('a 200 with X-Club-Api 1 and a body that is not JSON is malformed_response, never unavailable', async () => {
    const f = fetching(new Response('<html>', { status: 200, headers: { 'X-Club-Api': '1' } }));
    expect(await failure(fetchPasses(ORIGIN, OWNER_TOKEN, f))).toMatchObject({
      code: 'malformed_response',
    });
  });
  it('a 204 is malformed_response', async () => {
    const f = fetching(new Response(null, { status: 204, headers: { 'X-Club-Api': '1' } }));
    expect(await failure(fetchPasses(ORIGIN, OWNER_TOKEN, f))).toMatchObject({
      code: 'malformed_response',
    });
  });
  it('an unknown X-Club-Api is unsupported_server', async () => {
    const f = fetching(reply(200, passesOpenTrial, { 'X-Club-Api': '2' }));
    expect(await failure(fetchPasses(ORIGIN, OWNER_TOKEN, f))).toMatchObject({
      code: 'unsupported_server',
    });
  });
});

describe('GET /managed/passes — each malformed answer is malformed_response', () => {
  const cases: Array<[string, unknown]> = [
    ['a body that is not an object', 'passes'],
    ['a null body', null],
    ['an array body', [passesOpenTrial]],
    ['no v', changed(passesOpenTrial, (r) => delete r.v)],
    ['v 2', { ...passesOpenTrial, v: 2 }],
    ['v as text', { ...passesOpenTrial, v: '1' }],
    ['enabled not a boolean', { ...passesOpenTrial, enabled: 'true' }],
    ['no enabled', changed(passesOpenTrial, (r) => delete r.enabled)],
    ['passes not a list', { ...passesOpenTrial, passes: {} }],
    ['no passes', changed(passesOpenTrial, (r) => delete r.passes)],
    ['no owner', changed(passesOpenTrial, (r) => delete r.owner)],
    [
      'an owner validateOwner refuses',
      { ...passesOpenTrial, owner: { ...basicOwner, validUntil: null } },
    ],
    ['an owner with an unknown status', changed(passesOpenTrial, (r) => (r.owner.status = 'x'))],
    // enabled: false
    ['disabled with sales', { ...passesDisabled, sales: 'open' }],
    ['disabled with products', { ...passesDisabled, products: { ios: PRODUCT, android: PRODUCT } }],
    ['disabled with a binding', { ...passesDisabled, binding: passesOpenTrial.binding }],
    ['disabled and purchasable', { ...passesDisabled, purchasable: true }],
    ['disabled without purchasable', changed(passesDisabled, (r) => delete r.purchasable)],
    ['disabled without sales', changed(passesDisabled, (r) => delete r.sales)],
    ['disabled without products', changed(passesDisabled, (r) => delete r.products)],
    ['disabled without a binding', changed(passesDisabled, (r) => delete r.binding)],
    [
      'disabled with an owner validateOwner refuses',
      { ...passesDisabled, owner: { ...basicOwner, validUntil: null } },
    ],
    // enabled: true
    ['an unknown sales', { ...passesOpenTrial, sales: 'closed' }],
    ['sales null', { ...passesOpenTrial, sales: null }],
    ['purchasable not a boolean', { ...passesOpenTrial, purchasable: 'yes' }],
    [
      'an unknown sales, not purchasable',
      { ...passesOpenTrial, sales: 'closed', purchasable: false },
    ],
    ['sales null, not purchasable', { ...passesOpenTrial, sales: null, purchasable: false }],
    [
      'a lower-case binding',
      { ...passesOpenTrial, binding: passesOpenTrial.binding.toLowerCase() },
    ],
    ['a binding that is not a UUID', { ...passesOpenTrial, binding: 'ABC' }],
    ['a binding with braces', { ...passesOpenTrial, binding: `{${passesOpenTrial.binding}}` }],
    ['a binding null', { ...passesOpenTrial, binding: null }],
    ['a binding in a one-element list', { ...passesOpenTrial, binding: [BINDING] }],
    ['a binding with one character before', { ...passesOpenTrial, binding: `x${BINDING}` }],
    ['a binding with one character after', { ...passesOpenTrial, binding: `${BINDING}x` }],
    ['a binding with G for a hex digit', { ...passesOpenTrial, binding: `G${BINDING.slice(1)}` }],
    ['a binding whose first group has 7 digits', { ...passesOpenTrial, binding: BINDING.slice(1) }],
    ['a binding whose first group has 9 digits', { ...passesOpenTrial, binding: `0${BINDING}` }],
    [
      'a binding whose second group has 3 digits',
      { ...passesOpenTrial, binding: BINDING.slice(0, 9) + BINDING.slice(10) },
    ],
    [
      'a binding whose last group has 11 digits',
      { ...passesOpenTrial, binding: BINDING.slice(0, -1) },
    ],
    ['a binding whose last group has 13 digits', { ...passesOpenTrial, binding: `${BINDING}0` }],
    [
      'a binding with _ for the first -',
      { ...passesOpenTrial, binding: BINDING.replace('-', '_') },
    ],
    ['a binding without the first -', { ...passesOpenTrial, binding: BINDING.replace('-', '') }],
    ['products null', { ...passesOpenTrial, products: null }],
    ['products a list', { ...passesOpenTrial, products: [PRODUCT, PRODUCT] }],
    ['no ios product', { ...passesOpenTrial, products: { android: PRODUCT } }],
    ['no android product', { ...passesOpenTrial, products: { ios: PRODUCT } }],
    [
      'an upper-case product id',
      { ...passesOpenTrial, products: { ios: 'Club', android: PRODUCT } },
    ],
    ['an empty product id', { ...passesOpenTrial, products: { ios: PRODUCT, android: '' } }],
    [
      'a product id with -',
      { ...passesOpenTrial, products: { ios: 'club-pass', android: PRODUCT } },
    ],
    [
      'a product id with a space',
      { ...passesOpenTrial, products: { ios: 'club pass', android: PRODUCT } },
    ],
    [
      'a product id with /',
      { ...passesOpenTrial, products: { ios: 'club/pass', android: PRODUCT } },
    ],
    [
      'a product id of 101 characters',
      { ...passesOpenTrial, products: { ios: 'a'.repeat(101), android: PRODUCT } },
    ],
    [
      'a product id that is a number',
      { ...passesOpenTrial, products: { ios: 1, android: PRODUCT } },
    ],
  ];
  it.each(cases)('%s', async (_reason, body) => {
    expect(validatePasses(body)).toBeNull();
    expect(await failure(read(body))).toMatchObject({ code: 'malformed_response', status: 0 });
  });
  it('products must be a plain object, not a list that happens to carry the two names', () => {
    const products = Object.assign([], { ios: PRODUCT, android: PRODUCT });
    expect(validatePasses({ ...passesOpenTrial, products })).toBeNull();
  });
  it('a product id of 100 characters is accepted', () => {
    const body = { ...passesOpenTrial, products: { ios: 'a'.repeat(100), android: PRODUCT } };
    expect(validatePasses(body)).toMatchObject({ kind: 'enabled' });
  });
});
