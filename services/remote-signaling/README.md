# Simple Games remote signaling beta

Dedicated Cloudflare Worker + SQLite Durable Objects for connection setup/recovery.
The intended beta origin is `https://simple-games-remote-beta.snapmeal.workers.dev`.
It shares no routes, resources or migrations with `simple-games-club`, the PixApps
site or any Snapmeal Worker. Two dedicated keys cross the boundary with the Club
service, each for one purpose: `CLUB_VERIFICATION_SECRET` (this service asks the club
about online membership) and `PASS_VERIFICATION_SECRET` (the club asks this service
whether a store purchase of the Club pass is genuine). The second opens a lookup-only
window, `POST /v1/store/pass-verifications`: it answers the purchase's identity and
current store state, holds no contract, expiry or ledger of passes, and stores nothing
about them except a per-day, per-kind read counter. The club is expected to call it over
a service binding with its dedicated key; the route is also reachable at the public
address, so the key check always applies. That call has not yet been made from a real
club deployment. The `.snapmeal.workers.dev` suffix is the existing Cloudflare account's
namespace, not a dependency on that app.

The [API contract](API.md) is agreed with the native client. This service exchanges
at most one encrypted offer and answer per pair attempt. It never accepts gameplay,
chat, history or ongoing-relay message types. It cannot decrypt or inspect the
encrypted bundle; its one-message/role limit, role ordering and short deadline are
the enforcement boundary. Optional verified purchase benefits use Apple's official server
library; their separate credentials and release gates are in [PURCHASE_SETUP.md](PURCHASE_SETUP.md).
The Club pass lookup contract for the Club service is in [PASS_API.md](PASS_API.md).

[Public waiting rooms](PUBLIC_API.md) add foreground-only recruiting, indexed search
for at most three candidates, and atomic 90-second seat reservations. Invitations are
end-to-end encrypted to a reserving guest; connection credentials also require that
guest's signing key. Recruiting closes before play or on backgrounding. Only
controller-joined peers retain their existing finite recovery rooms.

## Development and checks

This package deliberately sits outside the app pnpm workspace. Use its own npm lock.

```sh
cd services/remote-signaling
npm ci
npm run typecheck
npm test
WRANGLER_SEND_METRICS=false WRANGLER_LOG_PATH=/tmp/sg-remote-build.log npm run build
```

Tests use real localhost HTTP and WebSocket clients against Miniflare/workerd,
including full process restart with persisted lifecycle metadata, hibernation,
authentication/role isolation, cancellation, malformed/duplicate/oversized frames,
creation/attempt caps and an actual 60-second alarm. Expect roughly 70 seconds.
The Node test client's TCP close wait is bounded to 1 second. A received server Close
frame is still required for each expected code; missing Close frames fail with 1006.
This does not certify native WebView close timing or cross-network connectivity.

For the local UI, create an ignored `.dev.vars` with a fresh development-only
`SIGNING_SECRET` (at least 32 random bytes). Do not copy the deployed secret.
`npm run dev -- --port 8792` serves `/invite` and `/health`. The static invitation
page never opens the API, has no remote resources, and moves the URL fragment only
when the user explicitly opens the app or copies the link.

`wrangler.toml` `[vars]` hold production's values (see "Deployment and isolation") and
apply to `wrangler dev` as well. A value in `.dev.vars` overrides the file's locally;
`.dev.vars.example` turns Club House online and push off that way. Do not edit
`wrangler.toml` for a local run.

## Deployment and isolation

Deployment must be coordinated with the release owner. The checked-in account ID
was verified read-only against the existing account, and the dedicated Worker name
must remain `simple-games-remote-beta`. Do not point this config at the Club Worker,
edit its migrations, add a zone route, or copy its secrets. No DNS/site change is
needed for this workers.dev beta. The namespace ID for edge rate limits is dedicated.

`wrangler.toml` is the record of what production runs with. A deployment replaces the
running plain variables with the file's `[vars]` and deletes every plain variable that is
not in the file; Worker Secrets are kept. So the file lists every plain variable production
needs, each with production's value, and a setting is changed there, in a reviewed commit.
Never change one with `--var`, `--keep-vars` or the dashboard: the next deployment would
put the file's value back without saying so.

1. Run the checks above. `npm run build` is dry-run only; it prints the variables a
   deployment would upload.
2. Read `wrangler whoami` and check the account ID against `wrangler.toml`.
3. Compare, then deploy:

   ```sh
   npm run deploy:check
   ```

   ```sh
   npm run deploy:beta
   ```

   `deploy:check` deploys nothing. It reads the plain variables of the running version
   (`wrangler deployments status` and `wrangler versions view`, both read-only), compares
   them with `wrangler.toml` name by name, and prints `/health`. `deploy:beta` makes the same
   comparison first and stops without deploying on any difference: a value that would
   change, a variable that exists only in the running version (a deployment would delete
   it), or one that exists only in the file. It also stops if it cannot read the running
   variables. Otherwise it deploys and reads `/health` again, and fails loudly if `enabled`,
   `onlineEnabled` or `passVerificationEnabled` is not what it was. The only exception is
   a flag whose own variable (`SERVICE_ENABLED`, `ONLINE_ENABLED`) was acknowledged as
   described next; that flag has to show the state the file asks for instead.

   When it stops on a difference, decide which side is right. If the running value is
   right, make `wrangler.toml` match it. If the file is right, because the change is
   intended and committed, acknowledge each changed name, for example
   `npm run deploy:beta -- --allow-change SERVICE_ENABLED`; the script prints the exact
   command. It refuses a name that does not differ, so the flag cannot be left in a
   copied command.

   Do not run `wrangler deploy` directly. It uploads the file's values without comparing
   them with anything. A Worker that has never been deployed has nothing to compare with;
   that first deployment is the only one made directly. Without `SIGNING_SECRET`,
   mutation/connection API requests fail closed with 503.

   Why this is strict: on 2026-12-18 `deploy:beta` was still a plain `wrangler deploy`,
   and `wrangler.toml` still held the pre-launch values `ONLINE_ENABLED = "0"` and
   `PUSH_ENABLED = "0"`, without `ALLOW_TEST_PURCHASES` and `APPLE_IAP_APP_ID`, which had
   been set on the Worker only. One deployment turned Club online play off (503 for about
   3 minutes 40 seconds) and match notifications and Apple purchase verification off for
   longer, until the Worker was redeployed with each value passed by hand. The warning
   that stood in this step did not prevent it; the comparison is there so that reading a
   warning is not what production depends on.

4. **First deployment only:** provision a new random signing secret directly through stdin; never print it,
   put it in a command argument, commit it, or reuse an app/invitation/Club secret:

   ```sh
   node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))' |
     WRANGLER_SEND_METRICS=false npm exec -- wrangler secret put SIGNING_SECRET
   ```

   For an update of this existing Worker, **skip this step and retain `SIGNING_SECRET`**.
   Rotating it would invalidate private invitations and in-progress recovery credentials.

   The Club pass lookup route is provisioned separately, with its own key and flag as
   Worker Secrets; see [PURCHASE_SETUP.md](PURCHASE_SETUP.md). Both survive deployments.

5. Verify `/health` and `/invite`, then run authenticated host/guest signaling smoke
   checks at the fixed HTTPS/WSS origin. Check rejected guest deletion, duplicate
   role, invalid frame, normal completion and same-room recovery. No tokens or SDP
   should be printed by these checks. Keep beta app URLs pinned to this one origin.
   Run `node scripts/smoke.mjs https://simple-games-remote-beta.snapmeal.workers.dev`.
   It admits one room, exercises three attempts, then revokes it; its test bundles
   are opaque random bytes, so it checks transport/authentication and not actual ICE.
6. Record Worker version, test outcome, and the rollout time in the release plan.
   API health is not proof of an iOS/Android DataChannel working on different networks.

For an additive public-room rollout, `node scripts/public-smoke.mjs prepare /tmp/<private-file>`
creates one old-v2 room before deployment and writes only its short-lived credentials
with mode 0600. After deployment, run the script with `verify` and the same path.
It checks old-room recovery plus one four-seat public fixture with three reservations,
client-side encrypted invitations, proof-bound setup, one cancellation, two retained
rooms and post-close recovery. It closes recruiting, revokes all fixture rooms, and
removes the credential file. It prints only check stages; never tokens or messages.
Run each mode from this package, and use a new temporary filename for every rollout.

Every deployment is a separate Worker version. Rolling back this dedicated Worker
does not roll back games or the Club/site. Credential secret rotation invalidates
pending setup/recovery credentials immediately; direct games already established
continue. Do not rotate casually during a beta test session.

Rotating `PASS_VERIFICATION_SECRET` makes every Club pass lookup answer 401 `credential`
until the Club service's copy holds the same new value. Change both in one planned step,
and expect pass activations and checks to fail for the time between the two updates.

## Shutdown, expiry and resource bounds

The operational kill switch is `SERVICE_ENABLED = "0"` in `wrangler.toml`, deployed with
`npm run deploy:beta -- --allow-change SERVICE_ENABLED` (the deployment reads the local
file; restore `"1"` the same way). This denies new signaling, online and public-room
requests. Existing setup
sockets still expire within their current deadline; direct matches are independent.
There is no live game relay to turn off. To stop an individual room, the host sends the
authenticated DELETE. `SERVICE_ENABLED` does not stop the Club pass lookup route: stop it
with `wrangler secret put PASS_VERIFICATION_ENABLED` and the value `0`, or by deleting
`PASS_VERIFICATION_ENABLED` or `PASS_VERIFICATION_SECRET` (`wrangler secret delete <key>`).
It then answers 503 `disabled`.
Never remove another service's Worker or namespace to disable this beta.

The API lists fixed limits. Admission is globally serialized and capped at 200 new
rooms/hour and 1,000/day, plus 12/source-IP/hour. Two live roles and at most 18 accepted
sockets / 6 paired attempts bound each room. A nonresponsive client's closing TCP
connection may outlast the logical attempt; it cannot exchange another bundle or
obtain another role, and the total accepted-socket cap remains in force. The separate
edge limit is approximate per Cloudflare location, not an account-wide cost guarantee.
Rejected requests and service attacks can still incur provider request charges.

Room lifecycle metadata is at most one record per admitted room and is deleted
after two hours; revocation keeps only a tombstone until that original expiry.
Admission stores bounded counts and rotating HMAC IP pseudonyms, expiring daily.
An initial invite never becomes a recovery credential unless both roles report their
authenticated direct connection opened. Reconnection carries no board or chat state.
No active timers prevent hibernation: waiting uses DO socket attachments and alarms.

## Privacy and operations

Club House v2 adds an opt-in account/credit/result ledger. Its exact routes, token lifetimes,
retention, membership verification and deployment gates are in [ONLINE_API.md](ONLINE_API.md).
Production runs with `ONLINE_ENABLED=1`, the value `wrangler.toml` commits (it was `0`
while the rollout was pending). The metadata-only retention below describes the
legacy signaling records, not the persistent Club balance and rating ledger. AdMob SSV is
the one signed server callback that necessarily carries Google callback fields in its URL;
application account/member credentials never go in URLs and request logging stays disabled.

Application logging is absent, Workers observability is disabled, and no analytics,
tail consumer, storage export, or request-body capture is configured. Do not enable
request/header/body logging or tail debugging against real invitations. Credentials
use HTTP Authorization / WebSocket subprotocol headers, never URL query parameters.
The E2E invitation secret and host private key stay client-side. Encrypted bundles
are forwarded only while both peers are present and are never durably stored.
Public reservation invitation envelopes are temporarily stored encrypted, for at
most 90 seconds in ordinary operation, then deleted on confirmation/cancel/expiry.
Closed receipts and bounded failed-cleanup references expire within two hours;
failed cleanup strips expired envelopes and retries no faster than ten seconds.
Public candidates never include credentials, names, IPs or invitation secrets.

Cloudflare necessarily handles request IPs and connection metadata as infrastructure;
this config is not a promise that the provider retains none. Provider policies and
account-level settings remain separate from application storage/logging controls.
Use provider aggregate counts for operational review; never add gameplay telemetry.

Implementation references:
[hibernating sockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/),
[DO state and alarms](https://developers.cloudflare.com/durable-objects/api/state/),
[rate limit accuracy](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/),
[WebSocket close semantics](https://developers.cloudflare.com/workers/runtime-apis/websockets/).
