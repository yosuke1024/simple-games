# Purchase verification setup and release gates

This is preparation for the dedicated `simple-games-remote-beta` Worker only. No credential,
permission or production deployment is created by these instructions. Keep the existing
APNs/FCM keys and Club/site bindings unchanged. The app sends native proof only after explicit
Club House use, or a purchase/restore while an online account already exists.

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

The bundle ID and product are fixed in code (`com.pixapps.simplegames`, `remove_ads`). JWTs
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
Console. Start with the app-specific **View financial data** permission, which Google's permission
table identifies as access to purchases APIs. Do not grant release, edit, refund/cancel or order
management permissions preemptively; verify this exact read endpoint works. The generic billing
setup guide lists broader order permissions for management workflows, which this adapter does
not perform. If Google rejects the read-only role, record the exact permission error and review
the minimum additional access before changing it. Do not broaden the FCM notification account.

Save its JSON key as the single Worker Secret `PLAY_BILLING_SERVICE_ACCOUNT_JSON` using a secure
file/stdin flow. Code uses only `client_email` and `private_key`; OAuth scope is
`https://www.googleapis.com/auth/androidpublisher`. Token caching is bounded to 50 minutes.
Only `purchases.productsv2.getproductpurchasev2` for this fixed package is called; the service
does not consume, acknowledge, refund, cancel, publish or modify a product.

Sources: [Google Play API setup](https://developers.google.com/android-publisher/getting_started),
[permission table](https://support.google.com/googleplay/android-developer/answer/10019561),
[read endpoint](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2/getproductpurchasev2),
[purchase fields/status](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2),
[billing security](https://developer.android.com/google/play/billing/security).

## Deployment and verification

1. Run service typecheck, build and full tests; inspect source and bundle. Preserve all deployed
   ONLINE/PUSH flags, bindings and Secrets. The public release uses a 500ms Worker CPU limit
   to allow official certificate-verifier initialization; this is a ceiling, not reserved CPU.
   Keep the six/account/hour and 3,000/service/day verification budgets and 24-hour cache.
   Verify an uncached genuine proof within that ceiling; cached reads do not prove cold performance. No new route, hostname or database namespace
   is needed. The existing ledger creates additive purchase tables when it starts.
2. Provision the four Apple values and separate Google credential only after setup approval.
   Verify the app IDs and least-privilege access without printing keys, proof bodies or tokens.
3. The default `ALLOW_TEST_PURCHASES` is absent/off. For this dedicated internal beta only,
   explicitly set `ALLOW_TEST_PURCHASES=1` after approval to test actual TestFlight and Play test
   purchases. Environment-scoped identities prevent collisions with real purchases. No client
   flag can enable this behavior.
4. Test a successful existing purchase and a fresh purchase/restore on both native stores.
   Check balance below five → five, spent balance → repeated verification unchanged, floor rollover,
   shared clubs, earned balance above five preserved, restore transfer, and purchased banner removal
   while rewarded ads remain optional. A provider fixture or forged-signature rejection is **not**
   a substitute for a successful genuine Apple signed-proof check in Workers.
5. Test outage/freshness and a store-confirmed revocation using isolated test purchases, with no
   purchase token in logs. Verify provider timeout does not stall another account's matchmaking.
6. Before public **1.9.x**, disable/remove `ALLOW_TEST_PURCHASES` and check both new test proof and
   stored test binding no longer qualify (`dailyFloor:3`, earned balance retained). Confirm real
   production purchases still qualify. Record the audited deployment variables with secret values
   redacted. Never carry this beta allowance into a public release silently.

Current code/unit/local Worker checks do not establish credential readiness or actual store
purchase success. Both real-provider gates and native purchase/restore checks remain pending
until credentials are explicitly provisioned and the tests above pass.
