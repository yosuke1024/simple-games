# Club House online API (development contract)

This is the approved Club House boundary. Deployment observations are recorded separately. Games and chat remain
direct P2P. Membership, match admission, credits, and agreed results use short server calls.
The Core application never bootstraps an online account on launch.

Wire types: `src/onlineTypes.ts`. Responses are JSON with `Cache-Control: no-store`.
Errors use `{error: code}`. All client calls retain the existing native-origin CORS allowlist.

## Identity and balance

- `POST /v2/online/account` `{installationKey: <64 hex random secret>, timeZone: <IANA name>}`
  returns `AccountResponse`. Persist the installation key before sending, so retries do not
  create accounts. It identifies an anonymous installation, not a unique human.
- `GET /v2/online/balance`, `Authorization: Bearer <accountToken>` returns `{v:1, account}`.
- `POST /v2/online/session`, accountToken bearer, body
  `{clubEndpoint, memberToken, consentVersion: 1}` returns `OnlineSessionResponse`.
  The server verifies the member against an explicitly allowed Club deployment. The membership
  is linked to the account. A membership already linked to a different account returns
  `identity-conflict` (409); it does not copy or merge balances or overwrite the link.
- `GET /v2/online/rankings`, club accessToken bearer, returns `OnlineLeaderboard` (up to 50).
- `DELETE /v2/online/membership`, club accessToken bearer, revokes the online membership
  link's current sessions. It does not delete its account balance or reset its rating.

Account tokens have no time expiry (signing-secret rotation invalidates them); access tokens expire after 5 minutes and must be
refreshed through session verification. The public participant token carries only club/member
identity and expiry, never account credentials or a member token. Tokens stay out of URLs.
The installation-key lookup uses a fixed domain-separated hash of the 256-bit random key,
independent of the rotating signing secret. Re-bootstrap after rotation restores the same
account, membership, balance and rating; it does not allocate a new account.
The account's IANA zone is validated once (invalid values use UTC) and cannot be changed by
subsequent bootstrap or balance requests. Server time determines the local calendar date.
When that date advances, balance becomes `max(balance, dailyFloor)`: normally 3, or 5 for
the verified Remove Ads purchase benefit below. It is never additive. The floor and
every reward/debit are serialized atomically in the ledger. There is no separate free balance.
All timestamps are epoch milliseconds. `membership.clubId` is a stable 32-hex hash of the
verified endpoint and native Club ID; it is not the native `c_...` identifier. The native
member ID stays stable. A restored private backup containing the same installation key
bootstraps the same account and reads its server balance; it does not import credit values.
New accounts have a separate beta admission budget of 200/hour, 1,000/day and 12/IP/hour;
existing-key bootstrap never consumes that new-account budget. Bootstrap also uses the
existing 4/IP/minute short request quota. These are service cost ceilings, not proof of a human.

## Verified Remove Ads purchase benefit

`POST /v2/online/purchases/verify`, account bearer, accepts exactly one of:

```json
{"platform":"ios","signedTransaction":"<StoreKit2 JWS>"}
{"platform":"android","purchaseToken":"<Google Play purchase token>"}
```

The response is `{v:1,account}`. `account.dailyFloor` is 3 or 5; older servers omit it and
clients use 3. The route allows 34,000 body bytes (JWS at most 32,768 characters; Android
token at most 8,192); other online routes retain their existing 12,000-byte limit. Neither
`purchased:true`, local `sg.iap`, banner fail-safe suppression nor Managed-owner privileges
are purchase proof. The purchase remains banner-only; optional rewarded ads still add five
matches and are not removed by this benefit.

For the fixed `com.pixapps.simplegames` app and `remove_ads` product, the server checks
Apple's signed certificate chain and transaction, then fetches and verifies the current App
Store Server API transaction. Google tokens are checked against the purchases.productsv2
API with a dedicated read-only purchase credential. Apple nonconsumable `PURCHASED` ownership
is required; Family Sharing, local/Xcode transactions, a different app/product, pending,
refunded/revoked or consumed purchases do not qualify. Old signed purchase dates are valid
when the live provider still confirms ownership; an arbitrary recent-JWS requirement would
exclude legitimate existing buyers.

Verification promotes the shared balance to at least five once on that account's current day.
Every future daily promotion and reward/debit remains atomic. Repeat verification, restore,
refund/reactivation or switching store proofs on the same day does not refill it again.
One verified purchase binds to one online account at a time. Restoring on a new installation
transfers the benefit, preserving both accounts' already earned balances. The purchase also
records its last promotion day in the first claim's fixed IANA time zone, preventing repeated
same-day refills by reinstalling or transferring across time zones. A transfer after that
purchase's daily promotion can therefore show `dailyFloor:5` without refilling the new
installation again that day. A private backup of the same installation key needs no transfer.

Provider I/O occurs outside the serialized ledger. A generation check rejects a stale refresh
that returns after transfer or erasure. Successful verification is fresh for 24 hours. Balance
reads refresh stale references at most hourly; unknown/provider failures keep the last verified
benefit only until seven days after the last success, without resetting promotion markers.
Definite revocation disables future five-match floors immediately, with no balance clawback.
Proof attempts are limited to six per account/hour and 3,000 per service/UTC day; cached fresh
ownership does not consume an attempt. Each provider fetch has a five-second timeout and
rejects redirects. No timers poll a store while the app is unused. Missing provider configuration
returns `purchase-unavailable` (503), never grants ownership. Invalid proof returns
`purchase-invalid` (400); throttling returns `rate` (429).

Store identity is hashed with platform/environment/app/product domain separation. The provider
lookup reference (Apple original transaction ID or Google token) is AES-GCM encrypted at rest,
bound to that hash, and never returned to a client or logged. The incoming Apple JWS is not
persisted. `SIGNING_SECRET` currently derives the encryption key; retain it on ordinary deploys.
A planned rotation must re-encrypt references first or clients must re-submit proofs; unreadable
references never extend the seven-day grace. Account erasure removes the reference and account
binding and retains only unlinked anti-duplicate metadata (purchase hash, grant date/timezone,
store/environment, deletion metadata). A Durable Object alarm schedules automatic deletion
after 48 hours, with bounded request cleanup as fallback. No ledger stores payment-card details.

`ALLOW_TEST_PURCHASES` defaults off. Only the dedicated internal beta may explicitly set it to
`1` for TestFlight/App Store sandbox and Play test purchases. Store-reported environment is
verified and included in the identity hash. Turning the flag off makes existing test bindings
ineligible for future floors too. Disable it and prove test receipts yield floor3 before the
public 1.9.x release. Setup and real-provider release gates: [PURCHASE_SETUP.md](PURCHASE_SETUP.md).

## Account erasure support

Finish recruitment and matches before requesting erasure. `POST /v2/online/account/deletion-request`
with the account bearer and `{}` returns `OnlineDeletionRequest`: `{v:1,requestCode,expires}`.
The random 256-bit hex code lasts 24 hours; generating another invalidates the previous code.
Only a domain-separated hash is stored. Generation does not erase data. The person sends only
this code to the published support contact, never their installation key, backup or account token.

Support uses the separate 32+ character `ONLINE_ERASURE_SECRET`, not a Club owner credential.
`POST /v2/online/support/erasure-preview` with that bearer and `{requestCode}` returns the scoped
account ID, affected counts and a ten-minute `confirmationToken`. Preview does not consume the
code. `POST /v2/online/support/erase` requires the same bearer, code and confirmation token.
Both use JSON bodies, never query strings. Unknown, expired, replaced and consumed codes share
the nonsensitive `request` error. No arbitrary account ID or SQL command is accepted.

Confirmation atomically deletes that online account, installation-key hash, balance/time zone,
all club links and ratings, reward preparations/transaction IDs, connection mappings and every
shared round containing the account. Other participants' balances and already-settled ratings
are unchanged; unsubmitted results of removed rounds cannot settle. Club service memberships
and shared solo records are separate and remain. Existing online credentials fail immediately;
directory/socket metadata follows its existing bounded expiry, and P2P copies on devices cannot
be remotely erased. The code is consumed in the same transaction. Reusing the installation key
later creates a new account, never restores the erased balance or rating. Pending signed ad
callbacks refer to erased nonces and cannot grant credit or recreate an account.
The affected-count response now includes `purchases`; purchase erasure/short anti-duplicate
retention follows the rules above. Provider lookup refreshes in flight cannot recreate the account.

The support CLI is `scripts/erase-online-account.mjs`. It reads the code and operator secret
from permission-restricted files, saves the preview privately, and requires the returned
account ID as a final explicit confirmation. Never include credentials or request codes in logs.

## Advertising

- `POST /v2/online/rewards`, accountToken bearer, `{platform:'android'|'ios'}` returns
  `RewardPreparation`. Set SDK SSV userId/customData from that response before showing an ad.
- `GET /v2/online/rewards/:rewardId`, accountToken bearer, returns
  `{v:1,status:'pending'|'granted'|'expired',account}`. Read on explicit completion/retry,
  with a bounded foreground retry window in the client; no permanent polling.
- Google callback: `GET /v2/online/rewards/admob/ssv?...`. It bypasses browser Origin checks
  but requires Google's ECDSA signature, an allowed configured ad unit, amount `5`, item
  `matches`, the prepared user/reward binding, and a unique transaction ID. Only this callback
  adds 5. The client completion event does not add credit. Duplicate callbacks return success
  without granting again. Preparation and SDK loading do not spend a match.

Production ad-unit IDs are environment configuration. Test ad units require the separate
test environment; there is no production test-grant route. Missing unit configuration means
reward preparation is unavailable, not an automatic grant.
Preparations expire after 24 hours and are limited to four per account per minute. Each
preparation is a fresh nonce. A callback timestamp must be within the preceding 24 hours
(up to five minutes of future clock skew) and within its preparation lifetime. Pending
callbacks therefore cannot be turned into an unlimited delayed grant. Key caching is six
hours; only Google's fixed verifier-key endpoint is fetched, with redirects rejected.
An unknown key ID triggers one refresh before rejection, limited to once per minute with
singleflight. A key-fetch failure returns retryable 503; an invalid signature returns 400.

## Recruitment and connection

`/v2/lobbies` mirrors `/v1/lobbies` request/response bodies. Every HTTP call carries the club
accessToken in Authorization. Calls requiring an existing lobby/reservation ticket carry that
ticket in `X-Lobby-Token`. WebSockets use `sg-lobby.v1` or the additive acknowledged
`sg-lobby.v2`, plus the existing ticket subprotocol (see `PUBLIC_API.md`); the signed ticket now
also binds the club and member. No anonymous v2 calls are allowed. Creation/search/reservation
all derive the club from the verified session, not a client-supplied club ID.

Search accepts `game:null` to find up to three supported-game rooms within that one club.
Only this v2 all-game search accepts the optional `supportedGames` array. Each item is
a unique game ID matching `^[a-z][a-z0-9-]{1,40}$` (at most 96 items). A client lists the
games available on its platform and release channel. An empty list matches no rooms.
The server intersects this list with the games it supports and the club's allowed games
before retaining candidates or applying the three-room limit. Unknown well-formed IDs
match nothing. With no list, restrict results to the 28 pre-preview games supported in
2.0.0. This keeps a single new room from invalidating an older client's entire response.
Deploy the directory before the new clients. Older servers reject the new field.
The two-player additions are `mini-golf`, `go-9x9`, `shogi` and `koi-koi`. The game
protocol stays at 7. Specific-game searches and the v1 API keep their existing shapes.
Optional `retainIds` revalidates at most three current candidates before filling vacancies.
Online searches exclude the caller's own hosted rooms; no client-supplied club ID can widen scope.
Directories are club-scoped; individual rooms and game-specific searches stay game-scoped.
Room creation records the authenticated host/guest/member/seat mapping for match admission.
Legacy anonymous creation is disabled when `ONLINE_ENABLED=1`; previously issued credentials
can only resume their existing bounded connection, not open new anonymous play.
In a stopped club (see "Stopped club" below), creating recruitment and reserving a seat return
`club-stopped` (403); search, existing reservations, rooms, parking and reconnects continue.

### Leaving recruitment and returning

An authenticated online host may park its existing lobby without a notification registration.
`POST /v2/lobbies/{game}/{id}/park` accepts `{}` or the current
`{seats,humans,keepRooms}` snapshot and returns `{parked:true,expires}`. It uses the ordinary
club access token plus host ticket. A lost acknowledged v2 control socket also parks the lobby.
Backgrounding closes the control connection; the directory keeps the recruitment for at most
five minutes, bounded by its original ten-minute lifetime. A missed close/park signal falls back
to a lease bounded by the last observed presence plus five minutes, never repeated extensions.
An explicit stop, disband or started match closes admission instead of parking it. Legacy
anonymous lobbies retain their existing close-on-disconnect behavior.

Push registration remains optional and is required only to send APNs/FCM notifications. Missing,
revoked or invalid registrations must not delete the recruitment. Notifications have a TTL of
at most 120 seconds when both clients advertise the capability below, otherwise the existing
60 seconds. Both are capped by reservation and parked-lobby expiry. They do not start a match
or seat a participant without the normal authenticated admission flow.

New online hosts and guests opt in with `hostReturnWaitMs:120000` in both creation and reservation
requests. Only when both support it does a reservation last up to 150 seconds; a mixed-version
pair keeps the existing 90-second reservation. Each reservation is also bounded by lobby/park
expiry. New guests wait up to 120 seconds for host return, or the shorter actual reservation
expiry. The optional field accepts only `120000` and is stored with the lobby/reservation.
An idempotent reservation retry must retain the same guest keys, actor and capability; it does
not extend the original expiry. Legacy anonymous bodies and their 90-second reservations remain
unchanged. Deploy service support before distributing clients that send this additive field.

Interrupted initial connections retry the same reservation and room at most 12 times, including
the first attempt, with 3/6/12/15-second capped backoff and the original invitation deadline.
Foregrounding/manual retry does not reset the initial counter or expiry. The existing room
limits (six paired negotiations, 18 accepted sockets, 60 seconds per negotiation) remain in force;
rejected occupied-socket retries do not allocate a new room. Initial admission is not complete
merely because a DataChannel opens. Explicit cancellation and expiry release the seat and revoke
pending connection credentials. Established peer recovery retains its three-attempt/120-second
client limit.

Two-player clients preserve their logical Session and Delivery outbox across interrupted first
Channel/hello/admission exchanges. The online transport re-verifies the original room, seat,
host signing key, guest challenge identity and attempt-bound SDP before exposing connected/data
events. Only this authenticated online transport can establish continuation independently of
the inner HMAC. Clients still send an existing continuation HMAC for old-peer compatibility. Empty-session
and first-Delivery/resume ordering tolerance is limited to the original, not-yet-paired online
Session. Native/anonymous continuation HMAC checks are unchanged.

Fixed-seat hosts retain a provisional reservation until the guest acknowledges the first current
room snapshot. Before that ACK, presence continues to include its reserved seat in `seats` and
excludes it from `humans`; the directory reservation itself prevents a second guest taking it.
The host must not withdraw that seat with an empty `keepRooms`, which would revoke admission.
Reaching capacity with a provisional last guest must not close the listing before that ACK.
After ACK, mark the peer joined first, then withdraw its seat while keeping its connected room.
A provisional reconnect must match the original authenticated public peer, invitation seat and
held participant identity/name; blocked/released peers cannot use this path. Confirmed group
continuation keeps its existing HMAC proof. Expiry/cancellation releases provisional state and
does not reopen a seat the host explicitly changed to CPU.
These bounded setup requests do not relay gameplay or chat and do not change API rate limits.

## Round admission and results

All routes below use a club accessToken. Members outside the exact round club/roster cannot
read or change a round. The server derives participant identities from the registered
signaling room IDs; it does not trust client member/account IDs.

- `POST /v2/online/rounds` body `OnlineRoundProposal`, returns `OnlineRoundStatus`.
  Host seat 0 has no roomId; each guest seat includes its connection roomId. Human seats and
  CPU seats must be unique, disjoint, and cover the game's fixed capacity. Idempotency is
  host + sessionId + round. The same pending body returns the same match; a changed body
  conflicts until the proposal is cancelled. A cancelled proposal can be recreated.
- `POST /v2/online/rounds/:matchId/ready` `{}` records only the caller's readiness.
- `POST /v2/online/rounds/:matchId/commit` `{}` is host-only and requires every human ready.
  One atomic transaction checks and subtracts 1 from every human account; insufficient
  balance fails without charging anyone. It returns a committed status and signed receipt.
  Repeated commit returns that receipt without a second charge.
  In a stopped club, the commit of a still pending round returns `club-stopped` (403) and debits
  no one; a repeated commit of a round committed before the stop still returns its receipt.
- `GET /v2/online/rounds/:matchId` returns status. A guest must verify the committed status
  before starting after a P2P receipt. P2P messages alone cannot authorize server credits.
- `POST /v2/online/rounds/:matchId/cancel` `{}` cancels an uncommitted proposal. There is no
  charge to refund before commit. Commit is the round-start boundary; arbitrary refunds after
  starting are not supported.
  Any human participant can cancel a pending proposal; the host cannot override this consent.
- `POST /v2/online/rounds/:matchId/result` body `OnlineRoundResult`, returns status. Every
  human must submit the same digest, ranking, and eligibility for the result to settle.
  Contradictions produce a disputed round with no rating change. Identical retries are safe.

A settled rated round includes only the authenticated caller's `ratingChange: {before, after}`.
These display-rounded integers are saved with the round in the same transaction as rating
settlement. Repeated result/status requests return that original change even after later
matches; they never recalculate it from the current rating. Other members' changes are not
returned. Pending, disputed, non-rated and older rounds without a stored change omit the field.
An absent change must not be displayed as zero. The app shows the confirmed change in the
result and as a local system notice in chat; peer messages cannot create that notice.
An earlier reporter can confirm settlement with at most five status reads within 30 seconds
while the match screen is foregrounded. Leaving cancels them; a later check is explicit.

All-human rounds with 2–4 participants use one rating per member per club, shared across games.
Initial rating 1000; pairwise Elo K=32 divided by opponent count. A game's official placements
are used when supplied. A sole-winner result puts the winner first and all non-winners tied;
raw scores never invent rankings. CPU rounds/substitutions are non-rated but human players
still use the same match balance. The ledger validates membership, roster, consent, duplicate
reports and result agreement; it is not an authoritative simulation and cannot prove that
colluding clients played honestly.
Blackjack and Spades are currently non-rated because their adapters do not provide an agreed
individual ordering. They remain playable with the same credit rule.

Pending proposals expire after 10 minutes (or earlier connection expiry). Committed results
can settle for two hours from commit. A missing/conflicting/late result is non-rated; no
automatic post-commit refund is issued, including a disconnect immediately after commit.
Expired connection mappings are removed in bounded batches. Round receipts expire from
storage after 90 days beyond their result window; reward nonces/transaction IDs after seven
days beyond their preparation window. Signature timestamp checks make replay after reward
retention invalid. Account balances and per-club ratings persist. No board, chat, input or
per-turn telemetry is stored.

## Stopped club

The Club service's `POST /api/v1/online-membership/status` answer may carry `club.stopped: true`
inside its existing `club` object. Only the JSON value `true` means stopped; an absent mark,
`false` or any other value means not stopped. A stopped club still answers membership, so its
members stay members. The mark is read from the membership answer of each request and never
stored.

While the mark is set, only operations that start something new are refused, with
`403 {"error":"club-stopped"}`:

- `POST /v2/online/rounds` (propose a match);
- `POST /v2/lobbies` (open recruitment);
- `POST /v2/lobbies/:game/:id/reservations` (reserve a seat);
- `POST /v2/online/rounds/:matchId/commit` for a round that is still pending.

The commit refusal is raised inside the ledger, after the replay of a round that is already
committed and before any balance is debited. A commit that succeeded before the stop and is
retried afterwards answers 200 with the same receipt and unchanged balances. A round that is not
pending and has no receipt (for example a cancelled one) keeps answering `round-state` (409).

No count is spent by a refusal: propose is refused before the ledger is called, recruitment and
reservations before their per-IP admission quota, and commit before the match debit.

Never refused: `ready` and `cancel`, `result` of rounds already started, round status reads,
`GET /v2/online/rankings`, `POST /v2/online/session`, balance, leaving the membership, push
registration, lobby search, closing recruitment, and every reconnect path (lobby control
socket, `park`, `poll`, `release`, `room`, `fulfill`, and the room WebSocket).

A deployment of this service that predates the mark ignores it, so the Club service and this
service can be deployed in either order. The end-to-end path with the real Club service is not
yet verified; this service's side is covered by tests with a stubbed Club.

## Deployment prerequisites

`wrangler.toml` commits `ONLINE_ENABLED = "1"`, the value production runs with (it was `"0"`
while the rollout was pending). A deployment replaces the running value with the checked-in
one, so deploy only with `npm run deploy:beta`, which compares the two first (see
[README.md](README.md), "Deployment and isolation"). An environment that does not serve online
play sets `"0"` in its own configuration. The
`OnlineLedger` SQLite Durable Object migration must be installed before opting in. `CLUB_VERIFICATION_SECRET` on this Worker
must equal `CLUB_ONLINE_VERIFICATION_SECRET` on the allowlisted Club service (32+ random
characters). The Club service exposes authenticated `GET /api/v1/online-membership` and
secret-authenticated `POST /api/v1/online-membership/status` with at most 50 explicit IDs.
Every access operation checks active membership, and commit/result check the entire roster.
Member tokens are only exchanged for verification and are never persisted in the ledger.

Production uses `ADMOB_ANDROID_REWARDED_UNIT` and `ADMOB_IOS_REWARDED_UNIT`; only the separate
`ONLINE_ENVIRONMENT=test` uses `ADMOB_TEST_ANDROID_REWARDED_UNIT` / `ADMOB_TEST_IOS_REWARDED_UNIT`.
Use an isolated Worker/namespace for tests. SSV callback configuration is the deployment's
HTTPS origin plus `/v2/online/rewards/admob/ssv`, reward amount 5 and reward item `matches`.
There is no client grant route, privileged owner bypass or production test-reward switch.

The AdMob console's URL verifier was observed on 2026-12-01 to send synthetic
`ad_unit=1234567890` and `transaction_id=123456789`, even when verifying a production unit.
Only that exact pair receives a configuration-check response, and only after the ordinary
Google signature, 5 `matches`, timestamp and opaque-field validation. It never calls the
ledger and never grants credits; the synthetic unit is not added to the production grant
allowlist. A successful console check proves signed configuration connectivity, not an
actual rewarded-ad grant. The latter remains an internal-build device check.
