# Native purchase plugin patch

`@capgo__native-purchases@8.6.4.patch` changes two things in the purchase SDK and nothing
else.

## 1. No purchase credentials in the SDK's logs (Android and iOS)

The SDK's own native logs no longer print purchase credentials or identifiers. Android
previously logged the complete `Purchase`, purchase tokens, order IDs and offer tokens during
purchase, acknowledgment, restore/query and consumption. iOS logged the complete StoreKit
purchase result and a transaction ID. Operation names, purchase states, response codes and
acknowledgment status remain useful.

## 2. The Club House pass is acknowledged only when the app asks (Android)

A purchase that contains the product `club_pass_12m` is never acknowledged or consumed by the
plugin on its own. The app acknowledges it with an explicit `acknowledgePurchase()` once the
Club House server has applied it (`docs/architecture/managed-clubs.md` §9: on Android the
purchase is acknowledged only after that answer). Google Play refunds a purchase that is never
acknowledged, so holding the acknowledgement back is what returns the money when the server
never applies the purchase.

Unpatched, the plugin acknowledges without being asked in two places. The
`autoAcknowledgePurchases: false` option of `purchaseProduct()` covers only the billing
client that call itself opened:

- `handlePurchase()`, the purchase listener of whichever billing client is open. A client
  opened by another call (`getPurchases()`, `getProduct()`, `restorePurchases()`)
  acknowledges a purchase update that arrives on it.
- `handlePurchases()`, the callback of `restorePurchases()`, acknowledges every
  unacknowledged purchase it finds. Settings' "Restore purchase" calls it.

The patch adds one check to each (`requiresExplicitAck`). What does not change:

- Every other product. `remove_ads` is acknowledged on the same paths as before; the only
  difference a non-pass purchase sees is the extra product check.
- The explicit `acknowledgePurchase()` and `consumePurchase()` plugin methods.
- The transaction data returned to the app, for every product including the pass.
- iOS, apart from the log lines above.

## What keeps the patch in place

The exact version and patch hash are recorded in `pnpm-workspace.yaml` and `pnpm-lock.yaml`.
Normal CI/local `pnpm install --frozen-lockfile` applies the patch before Capacitor
synchronization; a failed or unused patch must stop installation. Do not edit `node_modules`
directly or enable unused-patch tolerance.

The installed copy's directory name contains the patch hash, and two generated native files
point at that directory by name: `apps/simple-games/android/capacitor.settings.gradle` and
`apps/simple-games/ios/App/CapApp-SPM/Package.swift`. To change the patch:

1. `pnpm patch @capgo/native-purchases@8.6.4`, edit the extracted copy, `pnpm patch-commit`.
2. In `apps/simple-games`: `pnpm build`, then `pnpm exec cap sync`.
3. Commit the patch, `pnpm-lock.yaml` and both native files together.

`apps/simple-games/src/test/purchasePluginPatch.test.ts` fails when these drift apart, and
when the patch adds or removes a line that is not a log line, a comment, or one of the lines
listed there. The pull request's Android artifact build compiles the patched Java.

## On an SDK upgrade

A new plugin version needs a new patch. Read again, in the new version:

1. Every native log line that could print a credential or an identifier.
2. Every place that acknowledges or consumes a purchase without the app asking. In 8.6.4
   these are the two above.
3. That a purchase which cannot open its sheet still ends. In 8.6.4 the plugin only logs
   the result of `launchBillingFlow`; the call is rejected because Play Billing 8.3.0 also
   reports a failed launch to the purchase listener. This was read in the library's bytecode,
   not observed on a device, and it is the reason the patch does not touch that path.

## Logs outside the SDK

Capacitor's bridge logging is a separate mechanism and defaults to debug-only. Do not
enable production payload logging or capture unfiltered debug device logs while testing
real purchases. Release tests should record only status, floor/balance and timing, never
the purchase token, receipt, JWS or complete provider response.
