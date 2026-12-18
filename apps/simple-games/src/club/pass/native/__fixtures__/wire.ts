/**
 * The Club server's answers on the pass routes (managed-clubs.md chapter 9
 * 「パスの API」), shaped after the `simple-games-club` repository's tests at
 * commit 4352bd6, with made-up values. Where a server test asserts only part of
 * a body, the rest is filled in so the app's validators accept it, and the
 * comment says so. Copying again after a server change shows the difference as
 * a diff. Nothing here is real: the origin, the ids, the binding, the proofs
 * and the owner key are invented.
 */

export const ORIGIN = 'https://club.example.com';
export const PRODUCT = 'club_pass_12m';
export const OWNER_TOKEN = 'b'.repeat(64);
export const BINDING = '0F8D2C34-5A6B-4C7D-8E9F-0A1B2C3D4E5F';
export const OWNER_ID = 'o_fixture';
export const ANDROID_TOKEN = 'fake-purchase-token';
export const IOS_JWS = 'aaaa.bbbb.cccc';
/** A made-up 43-character base64url string in the shape of a reissued owner key. */
export const RECOVERED_TOKEN = 'Zm9vYmFyLWZha2Utb3duZXIta2V5LTAwMDAwMDAwMDA';
/** The expiry 12 UTC months after the server tests' clock (2026-09-09T09:00:00.000Z). */
export const PASS_END = '2027-09-09T09:00:00.000Z';

const TRIAL_OWNER = { id: OWNER_ID, plan: 'trial', validUntil: null, status: 'active' } as const;

// test/managed-pass-activate.test.ts:180-189 — `GET /passes` on a service without pass settings.
export const passesDisabled = {
  v: 1,
  enabled: false,
  sales: null,
  purchasable: false,
  products: null,
  binding: null,
  passes: [],
  owner: TRIAL_OWNER,
};

// test/managed-pass-activate.test.ts:201-210 — `GET /passes` enabled, Trial, sales open.
export const passesOpenTrial = {
  v: 1,
  enabled: true,
  sales: 'open',
  purchasable: true,
  products: { ios: PRODUCT, android: PRODUCT },
  binding: BINDING,
  passes: [],
  owner: TRIAL_OWNER,
};

// test/managed-pass-activate.test.ts:214-235 — the pass item, and the owner after the purchase.
export const appliedPassItem = {
  id: '0123456789abcdef0123456789abcdef',
  platform: 'android',
  environment: 'production',
  productId: PRODUCT,
  state: 'applied',
  purchasedAt: '2026-09-09T08:00:00.000Z',
  appliedAt: '2026-09-09T09:00:00.000Z',
  startsAt: '2026-09-09T09:00:00.000Z',
  endsAt: PASS_END,
};
export const basicOwner = {
  id: OWNER_ID,
  plan: 'basic',
  validUntil: PASS_END,
  status: 'active',
} as const;
// `GET /passes` after that purchase: the test asserts only `passes` and `owner`; the rest is
// filled in from the body above. The server's clock is then 12 months before the expiry, so the
// contract is still purchasable.
export const passesAfterPurchase = {
  ...passesOpenTrial,
  passes: [appliedPassItem],
  owner: basicOwner,
};

// test/managed-pass-activate.test.ts:279-280 — sales ended: still enabled, never purchasable.
// The test asserts only `enabled`, `sales`, `purchasable` and the binding; the rest is filled in.
export const passesSalesEnded = {
  ...passesOpenTrial,
  sales: 'ended',
  purchasable: false,
};

// test/managed-pass-activate.test.ts:315-327 (with :327 `clubs` of length 1) — `activate` 200
// `applied`: Trial turned Basic, one club of five members. The test asserts only part of the
// body: the club itself and `adRemoval`'s `active` and `validUntil` are filled in.
export const activateApplied = {
  v: 1,
  result: 'applied',
  owner: basicOwner,
  limits: { maxClubs: 3, maxMembersPerClub: 50 },
  clubs: [
    {
      id: 'c_fixture1',
      name: 'Friends',
      endpoint: `${ORIGIN}/clubs/c_fixture1`,
      createdAt: '2026-09-09T09:00:00.000Z',
      memberCount: 5,
      visibility: 'public',
      approvalRequired: false,
      allowedGameIds: null,
      status: 'ready',
    },
  ],
  benefits: {
    adRemoval: { requiredMembers: 50, memberCount: 5, active: false, validUntil: PASS_END },
  },
};

// test/managed-pass-activate.test.ts:1009-1011 — `activate` 202 for an Android purchase not yet paid.
export const activatePending = { v: 1, result: 'pending' };

// test/managed-pass-recover.test.ts:147-156 — `recover` 200: exactly these five keys. The test
// asserts only the owner's `id` and `status`; its `plan` and `validUntil` are filled in.
export const recovered = {
  v: 1,
  result: 'recovered',
  applied: false,
  ownerToken: RECOVERED_TOKEN,
  owner: basicOwner,
};

/**
 * The error envelope `{ error: { code, message } }` (club.md §5-1) and the HTTP
 * status the server answers each pass code with — the error constructors in
 * src/managed/passRoutes.ts, and src/managed/api.ts, which spreads an error's
 * details into `error`. `rate_limited` (429),
 * `unauthorized` (401), `invalid_request` (400), `not_found` (404) and
 * `too_large` (413) are the codes the pass routes share with the rest of the API.
 * No test compares these statuses with the server; they were copied by reading
 * its code.
 */
export const PASS_ERROR_STATUS = {
  passes_disabled: 404,
  purchase_invalid: 400,
  pass_bound_elsewhere: 409,
  pass_unbound: 409,
  pass_revoked: 409,
  pass_proof_stale: 409,
  pass_not_found: 404,
  recover_limited: 429,
  pass_verification_unavailable: 503,
} as const;
export type PassErrorCode = keyof typeof PASS_ERROR_STATUS;

export const errorBody = (code: string, message = 'fixture message') => ({
  error: { code, message },
});
/** The one error with a value beside `code` and `message`. */
export const boundElsewhereBody = (appliedElsewhere: boolean) => ({
  error: {
    code: 'pass_bound_elsewhere',
    message: 'the purchase belongs to another contract',
    appliedElsewhere,
  },
});
