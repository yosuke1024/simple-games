# Purchase verification setup and release gates

This is preparation for the dedicated `simple-games-remote-beta` Worker only. No credential,
permission or production deployment is created by these instructions. Keep the existing
APNs/FCM keys and Club/site bindings unchanged. The app sends native proof only after explicit
Club House use, or a purchase/restore while an online account already exists.

The same store credentials also serve the Club pass lookup route for the Club service
(`POST /v1/store/pass-verifications`, contract in [PASS_API.md](PASS_API.md)). That route has
its own key and enable flag, described under "Deployment and verification".

## Apple

Use a dedicated **In-App Purchase** key from App Store Connect → Users and Access →
Integrations → In-App Purchase. This is distinct from an APNs notification key and an app
upload key. Creating/downloading the key is a separately approved setup action. Store it
directly in this Worker's Secrets, never in Git, shell arguments, logs or a browser-visible page:

| Binding                 | Kind     | Value                                                                            |
| ----------------------- | -------- | -------------------------------------------------------------------------------- |
| `APPLE_IAP_KEY_ID`      | Secret   | Key ID from the dedicated IAP key                                                |
| `APPLE_IAP_ISSUER_ID`   | Secret   | App Store Connect issuer UUID                                                    |
| `APPLE_IAP_PRIVATE_KEY` | Secret   | Complete downloaded PKCS#8 `.p8` content                                         |
| `APPLE_IAP_APP_ID`      | variable | Simple Games' numeric Apple app ID, verified against its App Store Connect entry |

`APPLE_IAP_APP_ID` is not a secret (it is the number in the app's App Store address), and it is
committed in `wrangler.toml` `[vars]` with the other plain variables: a plain variable that is
set on the Worker but missing from the file is deleted by the next deployment.

The bundle ID and products are fixed in code: `com.pixapps.simplegames`, with `remove_ads`
(type `Non-Consumable`) for the Remove Ads benefit and `club_pass_12m` (type `Non-Renewing
Subscription`) for the pass route. JWTs
use ES256, audience `appstoreconnect-v1`, bundle binding, and five-minute expiry. Only the
transaction-info read endpoint is called. A genuine old StoreKit2 transaction remains eligible
if the current server lookup confirms it, so existing buyers need not repurchase.

The official Apple Node library is pinned in the service npm lock. Public G2/G3 roots are pinned
in `src/appleRoots.ts`, downloaded from Apple's PKI site on 2026-12-02. They are public certificates,
not keys. The verifier loads inside a request because its ASN.1 dependency initializes randomness.
Current compatibility date `2026-11-01` enables Node compatibility by default. Preserve that
date/behavior during deployment. Certificate signature/chain checks alone do not establish refund
status; the separate authenticated Apple API read supplies current purchase status.

Sources: [Apple key setup](https://developer.apple.com/documentation/appstoreserverapi/creating-api-keys-to-authorize-api-requests),
[transaction lookup](https://developer.apple.com/documentation/appstoreserverapi/get-transaction-info),
[official server library](https://github.com/apple/app-store-server-library-node),
[Apple PKI](https://www.apple.com/certificateauthority/),
[Workers Node compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/).

## Google Play

Create a **separate purchase-verification service account**, subject to explicit setup approval.
Enable Android Publisher API in its project and grant access to **Simple Games only** in Play
Console. The account must be able to read **purchases and orders** for Simple Games: purchases
for both products, and orders for the pass route (see below). Start with the app-specific **View
financial data** permission, which Google's permission table identifies as access to purchases
APIs. Google's `orders.get` reference names only the OAuth scope, not the Play Console permission
it needs, and the order read has not been tried with the dedicated account. Verify both reads with
it; if Google rejects one, record the exact permission error and review the minimum additional
read access before changing it. Never grant release, edit, refund/cancel or other write
permissions. Do not broaden the FCM notification account.

Save its JSON key as the single Worker Secret `PLAY_BILLING_SERVICE_ACCOUNT_JSON` using a secure
file/stdin flow. Code uses only `client_email` and `private_key`; OAuth scope is
`https://www.googleapis.com/auth/androidpublisher`. Token caching is bounded to 50 minutes.
For this fixed package the service calls `purchases.productsv2.getproductpurchasev2`, and
`orders.get` only on the pass route, when a consumed pass purchase reads `PURCHASED` (Play shows
a refund of a consumed purchase only in the order). The Voided Purchases API is not read. The
service does not consume, acknowledge, refund, cancel, publish or modify a product.

The pass route requires quantity 1 and decides a consumed purchase only through its order. Promo
codes create no order ID, so a consumed promo-code pass can never be decided. Do not distribute
the pass through promo codes, and do not enable multi-quantity purchase for it.

Sources: [Google Play API setup](https://developers.google.com/android-publisher/getting_started),
[permission table](https://support.google.com/googleplay/android-developer/answer/10019561),
[read endpoint](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2/getproductpurchasev2),
[purchase fields/status](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2),
[order read](https://developers.google.com/android-publisher/api-ref/rest/v3/orders/get),
[billing security](https://developer.android.com/google/play/billing/security).

## Deployment and verification

1. Run service typecheck, build and full tests; inspect source and bundle. Preserve all deployed
   ONLINE/PUSH flags, bindings and Secrets: deploy only as step 8 describes, which compares the
   running variables with `wrangler.toml` first. The public release uses a 500ms Worker CPU limit
   to allow official certificate-verifier initialization; this is a ceiling, not reserved CPU.
   Keep the six/account/hour and 3,000/service/day verification budgets and 24-hour cache for
   Remove Ads. Verify an uncached genuine proof within that ceiling; cached reads do not prove
   cold performance. No hostname or database namespace is needed. The pass route is new; it adds
   the `store_pass_budget` table to the existing ledger, which creates additive tables when it
   starts. The pass has its own read budget per UTC day and call kind (`PASS_BUDGET` in
   `src/passBudget.ts`, launch values not yet tuned); an order read counts as a second read.
   Production CPU time of a cold pass verification has not been measured.
2. Provision the four Apple values and separate Google credential only after setup approval.
   Verify the app IDs and least-privilege access without printing keys, proof bodies or tokens.
3. `ALLOW_TEST_PURCHASES` is off: `wrangler.toml` commits `"0"`, the value production runs with,
   and an absent value is off as well. For this dedicated internal beta only, explicitly set
   `ALLOW_TEST_PURCHASES=1` after approval to test actual TestFlight and Play test
   purchases. Like every plain variable, it is changed in `wrangler.toml` (with its pin in
   `test/deployConfig.test.ts`) and deployed as step 8 describes, with
   `--allow-change ALLOW_TEST_PURCHASES`; never with `--var`. Environment-scoped identities
   prevent collisions with real purchases. No client
   flag can enable this behavior. `ALLOW_TEST_PURCHASES` affects Remove Ads only.
4. Test a successful existing purchase and a fresh purchase/restore on both native stores.
   Check balance below five → five, spent balance → repeated verification unchanged, floor rollover,
   shared clubs, earned balance above five preserved, restore transfer, and purchased banner removal
   while rewarded ads remain optional. A provider fixture or forged-signature rejection is **not**
   a substitute for a successful genuine Apple signed-proof check in Workers.
5. Test outage/freshness and a store-confirmed revocation using isolated test purchases, with no
   purchase token in logs. Verify provider timeout does not stall another account's matchmaking.
6. Remove Ads: before public **1.9.x**, set `ALLOW_TEST_PURCHASES` to `"0"` (the committed
   value) and check both new
   test proof and stored test binding no longer qualify (`dailyFloor:3`, earned balance retained).
   While the allowance is off, Remove Ads keeps refusing test purchases. Confirm real production
   purchases still qualify. Record the audited deployment variables with secret values redacted
   (`npm run deploy:check` prints the plain variables of the running version next to the file's).
   Never carry this beta allowance into a public release silently.

   Pass route: intentionally different, and not the beta allowance carried into a release. It
   always verifies Apple Sandbox/TestFlight and Play test purchases, whatever
   `ALLOW_TEST_PURCHASES` says, and returns them with `environment: "test"`. Whether a test pass
   is accepted is the Club service's decision.

7. Pass route: provision its dedicated key and its flag, both as Worker Secrets, only after
   approval. The route answers 503 `disabled` unless `PASS_VERIFICATION_ENABLED` is `1`,
   `PASS_VERIFICATION_SECRET` is 32–2,048 characters of `A-Z a-z 0-9 _ . -`, the key differs
   from `SIGNING_SECRET`, `CLUB_VERIFICATION_SECRET` and `ONLINE_ERASURE_SECRET`, and the
   `ONLINE` binding exists. It does not depend on `ONLINE_ENABLED` or `SERVICE_ENABLED`.

   ```sh
   key=$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')
   printf %s "$key" |
     WRANGLER_SEND_METRICS=false npm exec -- wrangler secret put PASS_VERIFICATION_SECRET
   # Same shell: give the Club service the same value under the Secret its setup names, then:
   unset key
   printf 1 | WRANGLER_SEND_METRICS=false npm exec -- wrangler secret put PASS_VERIFICATION_ENABLED
   ```

   The Club service's side of this route is a later change and does not exist yet. Provision
   the key only when it does: a Secret cannot be read back, so the key has to reach both
   Workers when it is generated. Hold it in a shell variable for the two `secret put` calls and
   unset it. Never print it, put it in a command argument or commit it. Until then the route
   answers 503 `disabled`, which is the intended state after deploying this change alone.

   The flag is a Secret and not a `[vars]` entry because a deployment replaces `[vars]` with
   the file's values, while, as the help of `wrangler deploy` puts it, "secrets are never
   deleted by deployments". To turn the route off, put `0`
   into `PASS_VERIFICATION_ENABLED` or delete it with `wrangler secret delete <key>`. After
   either change, read `/health`: `passVerificationEnabled` reports whether the route serves.
   The club's call over a service binding has not been made yet; check it when the Club
   service side is deployed.

8. **Deploy with `npm run deploy:check`, then `npm run deploy:beta`, and nothing else.** Both are
   described in [README.md](README.md), "Deployment and isolation". `wrangler.toml` `[vars]` hold
   the values production runs with, `ONLINE_ENABLED = "1"` and `PUSH_ENABLED = "1"` among them.
   `deploy:beta` reads the plain variables of the running version and refuses to deploy when
   they differ from the file in any name or value. After deploying it reads `/health` again
   and compares `enabled`, `onlineEnabled` and `passVerificationEnabled` with the values before.

   The reason: `wrangler deploy --help` says that without `--keep-vars` "Wrangler will delete
   all vars before setting those found in the Wrangler configuration". On 2026-12-18 the file
   still committed `ONLINE_ENABLED = "0"` and `PUSH_ENABLED = "0"`, and `ALLOW_TEST_PURCHASES`
   and `APPLE_IAP_APP_ID` were set on the Worker only. A plain deployment that day turned online
   play off (503 `disabled` on `/v2/online/*`), stopped match notifications and deleted the two
   variables, which stopped Apple purchase verification. This step only warned about it then.

   Do not carry a setting with `--var` or `--keep-vars`. Dry runs with Wrangler 4.169.1 on
   2026-12-05, when the file still held `ONLINE_ENABLED = "0"`, printed:

   | Command                                   | Printed for `ONLINE_ENABLED`      |
   | ----------------------------------------- | --------------------------------- |
   | `npm run build`                           | `env.ONLINE_ENABLED ("0")`        |
   | `npm run build -- --keep-vars`            | `env.ONLINE_ENABLED ("0")`        |
   | `npm run build -- --var ONLINE_ENABLED:1` | `env.ONLINE_ENABLED ("(hidden)")` |

   So `--keep-vars` alone still uploads the file's value, and a value given with `--var` is
   hidden in the dry run: nobody can read from it what would run, and the next deployment
   without the flag puts the file's value back. With production's values in the file,
   `npm run build` prints exactly what a deployment uploads. Wrangler's own `--strict` is not a
   substitute: in 4.169.1 it compares the remote configuration only when the Worker was last
   deployed from the dashboard (read in its source on 2026-12-18).

   `/health` reports only `enabled`, `onlineEnabled` and `passVerificationEnabled`. The other
   variables (`PUSH_ENABLED`, `ALLOW_TEST_PURCHASES`, `APPLE_IAP_APP_ID` and the rest) are
   covered by the comparison of variables, not by `/health`.

Current code/unit/local Worker checks do not establish credential readiness or actual store
purchase success. Both real-provider gates and native purchase/restore checks remain pending
until credentials are explicitly provisioned and the tests above pass.

The pass route was exercised with stubbed providers only. Still unverified: both reads (purchase
and order) with the dedicated Google account; Google's HTTP status for an unknown token (404 and
410 are treated as "does not exist" by assumption, Google does not document it); real order
states other than processed and refunded; Apple's real error bodies for an unknown transaction;
an Apple refund of a pass, which has not been observed on a device; a genuine production and a
Sandbox pass proof under the 500ms CPU limit; a deployment through `npm run deploy:beta` (its
comparison of variables ran against the running Worker with `npm run deploy:check` on
2026-12-18 and found no difference; the deployment step and the `/health` comparison after it
have run against fixtures only); and the club's call over a service binding.
