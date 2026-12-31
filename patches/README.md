# Native purchase plugin patch

`@capgo__native-purchases@8.6.4.patch` changes three things in the purchase SDK and nothing
else.

## 1. No purchase credentials in the SDK's logs (Android and iOS)

The SDK's own native logs no longer print purchase credentials or identifiers. Android
previously logged the complete `Purchase`, purchase tokens, order IDs and offer tokens during
purchase, acknowledgment, restore/query and consumption. iOS logged the complete StoreKit
purchase result and a transaction ID. Operation names, purchase states, response codes and
acknowledgment status remain useful.

## 2. The Club House pass is acknowledged only when the app asks (Android)

A purchase that contains the product `club_pass_12m`, `club_pass_30d` or `club_pass_7d` is never acknowledged or consumed by the
plugin on its own. The app acknowledges it with an explicit `acknowledgePurchase()` once the
Club House server has applied it (`docs/architecture/managed-clubs.md` §9: on Android the
purchase is acknowledged only after that answer). Google Play refunds a purchase that is never
acknowledged, so holding the acknowledgement back is what returns the money when the server
never applies the purchase.

Unpatched, the plugin acknowledges without being asked in two places. `purchaseProduct()`
has an `autoAcknowledgePurchases: false` option, but it reaches only the purchase listener of
the billing client that call itself opened:

- `handlePurchase()`, the purchase listener. The plugin installs it on every billing client
  it opens and reads the option from the call that opened the client. A purchase update that
  arrives while the client of any other plugin call is open (a query, a restore, a billing
  support check, an explicit acknowledge or consume) is acknowledged there, whatever the
  `purchaseProduct()` call asked for.
- `handlePurchases()`, the callback of `restorePurchases()`, starts an acknowledge for every
  unacknowledged purchase it finds and has no such option. Settings' "Restore purchase"
  calls it.

The patch adds one check to each (`requiresExplicitAck`). What does not change:

- Every other product. `remove_ads` is acknowledged on the same paths as before; the only
  difference a non-pass purchase sees is the extra product check.
- The explicit `acknowledgePurchase()` and `consumePurchase()` plugin methods.
- The transaction data returned to the app, for every product including the pass.
- iOS, apart from the log lines above.

The check matches that one product id. A second product that has to wait for the server
needs the patch and its gate changed first; until then the plugin would acknowledge it on its
own.

## 3. A purchase query that failed says so (Android)

`getPurchases()` asks Google Play with one query per product type: the in-app purchases, the
subscriptions, or both when the caller names no type (the Club House pass asks for the in-app
purchases only). Unpatched, when Play answers a query with a result that is not OK (or with no list),
the plugin only logs it; when reading an answer throws, it only logs that too. Either way the
call then resolves with the purchases it did gather, so a query that failed looks exactly like
a list that is empty.

The patch sets one flag in those four places, the failure branch and the catch of each query.
When the flag is set, the resolved object also carries `queryFailed: true`. Nothing else
changes: the call still resolves, `purchases` still holds what was gathered, and no log line
is added or changed. A billing client that cannot connect at all is not this case: the plugin
already rejects the call then.

The Club House pass reads its purchase list through this call, and treats an answer with
`queryFailed` as a list that could not be read: it never offers a purchase on the strength of
it. The ad removal does not read the field and behaves as before.

## What keeps the patch in place

`pnpm-workspace.yaml` registers the patch for the exact version, and `pnpm-lock.yaml` records
the patch's hash. Normal CI/local `pnpm install --frozen-lockfile` applies the patch before
Capacitor synchronization; a failed or unused patch must stop installation. Do not edit
`node_modules` directly or enable unused-patch tolerance.

The installed copy's directory name carries the start of the patch hash (after
`patch_hash=`), and two generated native files point at that directory by name: `apps/simple-games/android/capacitor.settings.gradle` and
`apps/simple-games/ios/App/CapApp-SPM/Package.swift`. To change the patch:

1. From the repository root, `pnpm patch @capgo/native-purchases@8.6.4`; edit the directory
   it prints; then `pnpm patch-commit <that directory>`.
2. In `apps/simple-games`: `pnpm build`, then `pnpm exec cap sync`.
3. Commit the patch, `pnpm-lock.yaml` and both native files together. If a line of code
   changed, the lists in the test below change in the same commit.

`apps/simple-games/src/test/purchasePluginPatch.test.ts` fails when these drift apart. It
also fails when the patch adds or removes a Java line that is not blank, a comment, a log
call (an added log call must carry a fixed message) or one of the lines listed in the test;
when `getPurchases()` does not set its failed-query flag in both failure branches and both
catches, adds `queryFailed` other than under that flag, or another file of the plugin names
it;
when the Swift lines it adds are not exactly the listed `print` lines, or a Swift line it
removes is not a `print` call; when the installed Java does not have the check where the
plugin decides and acts; and when the number of times the plugin file names
`acknowledgePurchase` or `consumeAsync` changes, or another Java or Kotlin source of the
plugin names either.

That test pins source text. No test runs the patched Java: the plugin has no unit tests, and
the pull request's Android artifact build only compiles it. That the pass really stays
unacknowledged until the app asks has to be confirmed on a device, with a sandbox purchase,
before the pass is sold. Likewise, no device has yet shown a failed query arriving with
`queryFailed`.

## On an SDK upgrade

A new plugin version needs a new patch. Read again, in the new version:

1. Every native log line that could print a credential or an identifier.
2. Every place that acknowledges or consumes a purchase without the app asking. In 8.6.4
   these are the two above.
3. How `getPurchases()` ends when a query fails: an answer that is not OK, an answer with no
   list, an answer that throws while it is read, and a billing client that cannot connect.
   In 8.6.4 the first three resolve with what was gathered (the patch adds `queryFailed`) and
   the last rejects the call. A call can also never settle: a `RuntimeException` thrown after
   the client connected is caught and logged without rejecting, and a query's callback may
   never come. The pass's own time limit on the read is what ends that wait; check that it
   is still there.
4. Whether a purchase that cannot open its sheet still ends. In 8.6.4 the plugin only logs
   the result of `launchBillingFlow`. Play Billing 8.3.0 normally also posts a failed launch
   to the purchase listener, which rejects the call ("Purchase is not purchased"). It does
   not post it when the library's worker thread has been interrupted (the library's own
   timeout, or the client being closed), and with no Activity `launchBillingFlow` throws on
   a library thread instead; in those cases the call never settles, and the app's store
   queue (`src/monetization/storeQueue.ts`) stops waiting for it after its backstop. This
   was read in the library's bytecode, not observed on a device, and it is the reason the
   patch does not touch that path.

## Logs outside the SDK

Capacitor's bridge logging is a separate mechanism and defaults to debug-only. Do not
enable production payload logging or capture unfiltered debug device logs while testing
real purchases. Release tests should record only status, floor/balance and timing, never
the purchase token, receipt, JWS or complete provider response.

## Native banner callbacks

The patch for `@capacitor-community/admob@8.0.0` limits its changes to the two banner
executors. An active view reports its local request ID, the numeric failure code and a
boolean for the native Google SDK's no-fill error. On iOS the upstream plugin reported
zero for every failure. Only a matching ID, a positive classification and the expected
code allow the in-slot ad. Older views cannot retire their successors. The request ID
stays on the device and never enters the network ad request.

After changing this patch, run `pnpm install`, then `pnpm build` and `pnpm exec cap sync`
in `apps/simple-games`. Check in the lockfile and both generated dependency paths together.
Exercise the no-fill, purchase, owner benefit, consent and offline cases in the banner and
slot tests. `src/test/bannerPluginPatch.test.ts` checks the two native paths, lockfile
and installed SDK error classification after synchronization. The upstream plugin uses
the [MIT license](../docs/licenses/capacitor-community-admob.txt).
