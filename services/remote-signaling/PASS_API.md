# Club pass lookup API (server-to-server contract)

This is the contract the Club House server is to be written against; its side is a later change
and does not exist yet. The club asks whether a store purchase of the Club pass
(`club_pass_12m`, `club_pass_30d` or `club_pass_7d`) is genuine and what state the store reports for it.
It is a lookup-only window: the answer carries the purchase's identity and current store state.
This service holds no pass contract, no expiry and no ledger of passes, and it stores nothing
about a pass except one anonymous counter per UTC day and call kind (see "Budget").

Code: `src/passRoutes.ts` (HTTP), `src/passVerification.ts` (store rules), `src/passBudget.ts`
(budget). The rules below were exercised against stubbed providers only; see "Not confirmed".

## Request

`POST /v1/store/pass-verifications`

| Header          | Value                                                   |
| --------------- | ------------------------------------------------------- |
| `Authorization` | `Bearer <PASS_VERIFICATION_SECRET>`                     |
| `Content-Type`  | `application/json`                                      |
| `Origin`        | must be absent; any `Origin` header is refused with 403 |

The route is server-to-server. It sends no CORS headers and answers no preflight. It is checked
before the native-client Origin allow-list, `SERVICE_ENABLED` and the per-IP edge rate limit,
and it does not depend on `ONLINE_ENABLED`. The club is expected to call it over a service
binding; the route is also reachable at the Worker's public address, so the key check always
applies. No query string is accepted. The body is at most 34,000 bytes.

Every request has `v: 1` and a `kind`. Keys are exact; an unknown or missing key is a `body` error.

```json
{"v":1,"kind":"activate","proof":{"platform":"ios","signedTransaction":"<StoreKit 2 JWS>"}}
{"v":1,"kind":"activate","proof":{"platform":"android","purchaseToken":"<Play purchase token>"}}
{"v":1,"kind":"recover","proof":{ ...same two shapes as activate... }}
{"v":1,"kind":"preconsume","proof":{"platform":"android","purchaseToken":"<Play purchase token>"}}
{"v":1,"kind":"recheck","lookup":{"platform":"ios","environment":"production","reference":"<transactionId>"}}
{"v":1,"kind":"recheck","lookup":{"platform":"android","environment":"test","reference":"<Play purchase token>"}}
```

- `signedTransaction`: three base64url parts, at most 32,768 characters.
- `purchaseToken` and an Android `reference`: 1–8,192 characters, no whitespace.
- An iOS `reference`: the `transactionId` (1–32 digits) that an earlier answer returned as
  `reference`.
- `environment`: `production` or `test`, as an earlier answer returned it.
- `preconsume` accepts an Android proof only.

The kind selects the budget only. The verification is the same for every kind.

## Response

200, exactly these ten keys in this order:

```json
{
  "id": "32 lower-case hex",
  "platform": "ios",
  "environment": "production",
  "productId": "club_pass_12m",
  "reference": "<iOS transactionId or Android purchase token>",
  "orderId": null,
  "binding": "XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX",
  "purchasedAt": "2026-01-01T00:00:00.000Z",
  "acknowledged": true,
  "state": "purchased"
}
```

| Field          | Meaning                                                                                                                                                                                                                                                                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | Hash of platform, environment, app, product and the purchase reference (Apple `originalTransactionId`, Android token). One purchase always yields the same `id`; it differs from any `remove_ads` identity.                                                                                                                                   |
| `platform`     | `ios` or `android`.                                                                                                                                                                                                                                                                                                                           |
| `environment`  | `production`, or `test` for Apple Sandbox/TestFlight and Play test purchases (`testPurchaseContext` present).                                                                                                                                                                                                                                 |
| `productId`    | Store-verified `club_pass_12m`, `club_pass_30d` or `club_pass_7d`.                                                                                                                                                                                                                                                                            |
| `reference`    | iOS: the purchase's `transactionId`. Android: the purchase token. Send it back in a `recheck` lookup.                                                                                                                                                                                                                                         |
| `orderId`      | Android: the Play order id of the purchase as the store returns it, or `null` when the store gives none (a pending purchase, a promo-code purchase) or when it is not a plain id (1–256 characters of `A-Z a-z 0-9 . _ -`, not `.` or `..`). iOS: always `null`. The caller needs it to find a purchase from the order number a buyer quotes. |
| `binding`      | Apple `appAccountToken` or Play `obfuscatedExternalAccountId`, upper-cased, when it is a UUID; otherwise `null`.                                                                                                                                                                                                                              |
| `purchasedAt`  | ISO 8601 UTC with milliseconds: Apple `purchaseDate`, Play `purchaseCompletionTime`; `null` when the store gives none.                                                                                                                                                                                                                        |
| `acknowledged` | Android: `acknowledgementState` is acknowledged. iOS: always `true` (no meaning there).                                                                                                                                                                                                                                                       |
| `state`        | See below.                                                                                                                                                                                                                                                                                                                                    |

| `state`     | Meaning                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `purchased` | The store reports a completed purchase of an allowed product and none of the refund rules below match.                                                             |
| `refunded`  | Apple: `revocationDate` or `revocationReason` is present. Android: purchase state `CANCELLED`, or a consumed `PURCHASED` purchase whose order state is `REFUNDED`. |
| `pending`   | Android only: purchase state `PENDING`, payment not complete. The order is not read.                                                                               |

## Errors

Errors are `{"error": code}` with `Cache-Control: no-store`. The checks run in this order.

| Status | Code                   | When                                                                                                                                                                                                                                                                                                      | Caller                                                       |
| ------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 503    | `disabled`             | The route is not configured (see "Configuration"). Answered for every method.                                                                                                                                                                                                                             | Temporary for the caller; an operator must enable the route. |
| 403    | `origin`               | An `Origin` header is present.                                                                                                                                                                                                                                                                            | Caller bug; do not retry.                                    |
| 405    | `method`               | Not `POST`.                                                                                                                                                                                                                                                                                               | Caller bug.                                                  |
| 400    | `query`                | The URL has a query string.                                                                                                                                                                                                                                                                               | Caller bug.                                                  |
| 401    | `credential`           | Missing or wrong bearer key.                                                                                                                                                                                                                                                                              | Configuration error; do not retry with the same key.         |
| 400    | `body`                 | Wrong content type, more than 34,000 bytes, or a body outside the shapes above.                                                                                                                                                                                                                           | Caller bug.                                                  |
| 400    | `purchase-invalid`     | Not this app or product, a different Apple type, Family Sharing or other non-`PURCHASED` ownership, a forged or substituted proof, or an Android `recheck` lookup whose environment does not match the store (an iOS lookup is read in the environment it names, and a mismatch is `purchase-not-found`). | Do not grant; do not retry the same input.                   |
| 404    | `purchase-not-found`   | The store says the purchase does not exist (see the platform rules).                                                                                                                                                                                                                                      | Do not grant. Not a refund.                                  |
| 429    | `budget`               | The daily budget of this kind is spent.                                                                                                                                                                                                                                                                   | Temporary; retry after 00:00 UTC.                            |
| 503    | `purchase-unavailable` | A provider failure, timeout, missing provider configuration, or a store answer this service cannot decide (see the platform rules).                                                                                                                                                                       | Temporary; keep the previous decision and retry later.       |

`purchase-not-found` shares status 404 with the generic `route` error of other paths. Branch on
the `error` code, not on the status.

## Android rules

The service reads `purchases.productsv2` for the token. For the pass:

- The purchase must have exactly one line item, for `club_pass_12m`, `club_pass_30d` or `club_pass_7d`. Otherwise `purchase-invalid`.
- `quantity` must be 1; an absent quantity counts as 1. Any other quantity is
  `purchase-unavailable`. Multi-quantity purchases are not supported for the pass.
- `CANCELLED` → `refunded`. `PENDING` → `pending`. Neither reads the order.
- `PURCHASED` and not yet consumed → `purchased`. The order is not read.
- `PURCHASED` and consumed → the order is read with `orders.get`, because Play turns a refunded
  purchase back to `PURCHASED` once it is consumed and only the order shows the refund:
  - order `REFUNDED` → `refunded`;
  - `PROCESSED`, `PENDING_REFUND`, `PARTIALLY_REFUNDED` → `purchased`;
  - `CANCELED`, order `PENDING`, an unspecified or unknown state, a failed order read, or a
    missing or malformed `orderId` → `purchase-unavailable`.
- Any other purchase or consumption state → `purchase-unavailable`.
- `orderId` is returned whenever the store gives a plain one, whether or not the order is read.
- Promo-code purchases have no `orderId`, so a consumed one can never be decided. Do not
  distribute the pass through promo codes.
- Google 404 or 410 on the purchase read → `purchase-not-found`. Every other non-2xx answer,
  including one from the order read, → `purchase-unavailable`.
- The Voided Purchases API is not read.

## Apple rules

The proof's JWS is verified against Apple's pinned roots, trying Production and then Sandbox.
The service then reads the App Store Server API transaction (`inApps/v1/transactions`) in the
proof's environment, or in the lookup's environment for `recheck`.

- Bundle `com.pixapps.simplegames`, product `club_pass_12m`, `club_pass_30d` or `club_pass_7d` (same on both signed copies), type `Non-Renewing Subscription`,
  ownership `PURCHASED`. Anything else → `purchase-invalid`.
- The re-read transaction must have the same environment and `transactionId`, and, for a proof,
  the same `originalTransactionId`. Otherwise `purchase-invalid`.
- `revocationDate` or `revocationReason` present → `refunded`; otherwise `purchased`. Apple never
  answers `pending`.
- Apple 404 with error code 4040010, or 400 with 4000006 → `purchase-not-found`. Apple documents
  that a transaction looked up in the other environment gets the same 404/4040010 (not
  confirmed, see below). Every other non-2xx answer → `purchase-unavailable`.

## Test purchases

The pass route always verifies Apple Sandbox/TestFlight and Play test purchases and returns them
with `environment: "test"`, whatever `ALLOW_TEST_PURCHASES` says (that variable governs
`remove_ads` only). Whether a test pass is accepted is the caller's decision.

## Budget

Each store API read spends one unit of the request's kind: the Play purchase read, the Play
order read and the Apple transaction read. OAuth token requests and local JWS checks are not
units. A verification that reads the order therefore costs two units. Budgets per UTC day:

| Kind         | Store reads per UTC day |
| ------------ | ----------------------- |
| `activate`   | 1,000                   |
| `recover`    | 200                     |
| `recheck`    | 1,000                   |
| `preconsume` | 500                     |

These are launch values and have not been tuned against real traffic. They live in one constant,
`PASS_BUDGET`. Kinds do not share units, and the pass budget is separate from the `remove_ads`
budgets. For each read the service first obtains the provider token, then charges a unit, then
reads. Missing or broken provider configuration answers 503 without charging. A forged proof is
rejected before any read and is not charged. A read that fails or finds nothing is charged. If the
second unit of an order read is refused, the answer is 429 although the first unit is spent.

The counter rows hold only the day, the kind and a count. Earlier days are deleted on the next
charge. The counter lives in the existing `OnlineLedger` Durable Object, so the route needs the
`ONLINE` binding but not `ONLINE_ENABLED`.

## Configuration

The route serves only when all of these hold; otherwise it answers 503 `disabled`:

- `PASS_VERIFICATION_ENABLED` is exactly `1`;
- `PASS_VERIFICATION_SECRET` is 32–2,048 characters of `A-Z a-z 0-9 _ . -` and differs from
  `SIGNING_SECRET`, `CLUB_VERIFICATION_SECRET` and `ONLINE_ERASURE_SECRET`;
- the `ONLINE` Durable Object binding exists.

`/health` reports the result as `passVerificationEnabled`. Provisioning, rotation and the store
credentials are in [PURCHASE_SETUP.md](PURCHASE_SETUP.md) and [README.md](README.md).

## Not confirmed

These rules were exercised with stubbed providers only. Not confirmed against the real stores
or the real deployment:

- Google does not document the HTTP status for an unknown token; 404 and 410 are treated as
  "does not exist" by assumption.
- The JSON type of Play's `quantity` is not documented; only the number 1 or an absent value is
  accepted.
- An Apple revocation of the pass has not been observed on a device.
- Apple's error answers (404/4040010 and 400/4000006 for an unknown transaction, and 404/4040010
  for a transaction looked up in the other environment) come from Apple's documentation; no real
  Apple error response has been read.
- Whether Play reports a pending purchase that was cancelled before payment as `CANCELLED` has
  not been observed. If it does, the answer is `refunded` although nothing was paid.
- That every real Play order id is a plain id as defined under `orderId`; one that is not would be
  answered as `null`, and a consumed purchase carrying one as `purchase-unavailable`.
- Real order states other than those named above, and the Play Console permission the service
  account needs for `orders.get`.
- Reads with the real service account and Apple key, production CPU time of a cold verification,
  and the club's call over a service binding.
