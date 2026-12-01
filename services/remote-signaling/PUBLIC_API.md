# Public waiting rooms v1

The private v2 invitation and recovery API remains unchanged. Public matchmaking uses
the same fixed origin, native Origin allowlist, and client-only invitation encryption.
The `protocol:7` field is the app Session wire version, separate from signaling v2.
`SIGNING_SECRET` is retained across this additive deployment. No game/chat relay is added.

`POST /v1/lobbies` JSON `{v:1,game,protocol:7,capacity:2|4,seats:[1,2,3],humans:1,chat:boolean,hostKey}`
returns `{id,hostToken,expires}`. Keys are base64url SEC1 uncompressed P-256 public keys
(87 characters). `seats` lists seats open to new human players, excluding the host.
The host has one control WebSocket at `/v1/lobbies/{game}/{id}` with protocols
`['sg-lobby.v1','sg-token.'+hostToken]`. No token is placed in a query string.

The host sends `{type:'presence',seats:[...],humans:1,keepRooms:[...]}` every 30 seconds while the waiting screen
is in the foreground, and on seat changes. Presence expires after 90 seconds; absolute
lobby lifetime is 10 minutes. Losing the control socket immediately closes recruiting.
The server removes pending reservations for seats that stop being open. Only controller-joined
rooms named in `keepRooms`, whose two signaling done messages have arrived, become confirmed.
A named joined room whose done messages are still arriving stays pending without revocation.
Close remains unsuccessful until that room can be preserved, so play cannot start early.
Final close's explicit `keepRooms` is authoritative.
Messages are bounded to 512 bytes, 8 per 10 seconds, 120 over the lobby's lifetime.

`POST /v1/lobbies/search` JSON `{v:1,game,protocol:7,chat:null|boolean}` returns
`{candidates:[{id,game,protocol,capacity,occupied,available,chat,hostKey,expires}]}`.
At most three candidates are returned. Greater occupied-seat counts come first,
ties are randomized. `occupied = humans`, the controller-joined human count including the host
(1..capacity-seats.length). CPUs and reservations are not counted as humans. Reservations
additionally reduce available seats. Search is only user-triggered, not a periodic refresh.
There is no public name, IP, credential, invitation secret or full-list endpoint.

`POST /v1/lobbies/{game}/{id}/reservations` JSON `{guestKey,exchangeKey}` atomically
reserves one seat for 90 seconds and returns `{id,reservationToken,seat,expires}`.
The host receives `{type:'reserved',reservation:{id,seat,guestKey,exchangeKey,expires}}`
on its control socket. `guestKey` is the guest's ECDSA verification key; `exchangeKey`
is a separate ECDH key. The same guest key cannot reserve multiple seats in one lobby.

Host `POST /v1/lobbies/{game}/{id}/reservations/{reservationId}/room` with its Bearer
hostToken creates one bound signaling room and returns the same fields as private
`POST /v1/rooms`. This is idempotent per reservation; `inviteExpires` is the reservation
deadline. Host credentials remain v2. Guest credentials are signed v3 and additionally
bind `guestKey`. Neither credential is returned by public search.

Host `POST /v1/lobbies/{game}/{id}/reservations/{reservationId}/fulfill` with Bearer
hostToken and `{envelope,exchangeKey}` supplies at most 8,192 base64url characters of
encrypted invitation. The host derives ECDH/HKDF-SHA256 (salt UTF-8 reservationId,
info `sg-public-invite-v1`) then AES-GCM. AAD is UTF-8
`sg-public-v1|lobbyId|reservationId|seat|guestKey|guestExchangeKey|hostKey`.
The envelope is base64url(iv12 + ciphertext/tag); plaintext is the encoded v2 invitation link.
The service never sees the invitation secret or host/guest private keys.

Guest `GET /v1/lobbies/{game}/{id}/reservations/{reservationId}` with Bearer reservationToken
returns `{state:'pending',seat,expires}` or `{state:'ready',envelope,exchangeKey,hostKey,seat,expires}`.
The guest polls every two seconds for at most 60 seconds, only in the foreground.
The guest decrypts and validates the invitation's host pin, game, seat and room lifetime.
`DELETE` at this path with the reservationToken (or hostToken) releases it, revokes any
associated signaling room and removes the encrypted envelope. Failures/expiry also free it.

The public guest connects at the existing signaling WebSocket route/protocol, but
first receives `{type:'challenge',challenge:32hex}` and must send
`{type:'auth',proof:base64url(raw64 ECDSA signature)}` within 10 seconds. The signed bytes
are UTF-8 `sg-public-v1|roomId|guest|challenge`. A fresh challenge binds every connection;
replayed signatures and credentials used without the guest private key are rejected.
Only after validation can the guest enter the ordinary ready/offer/answer/done protocol.
The original v2 private guests do not get this extra challenge.

Host `POST /v1/lobbies/{game}/{id}/close` with Bearer hostToken and `{keepRooms:[roomId...]}`
first makes the lobby unsearchable, then revokes all associated rooms except listed,
already connected rooms, and only then returns `{closed:true,kept:[...]}`. The client
stops local recruiting/invalidate pending work before this call; it begins play only
after success. `keepRooms` must contain only controller-joined peers. Empty seats can
then become CPUs without a late reservation gaining one. Background/cancel also close
recruiting; game/recovery rooms explicitly retained remain independent of the directory.
On a failed close request the listing stays closed and cleanup retries; the client
must not assume close succeeded. Closed/expired lobbies cannot be reopened with old tokens.

The per-game SQLite index holds at most 50 live lobbies; search reads only three rows
using its protocol/open/presence/available/occupancy index. No directory broadcast exists.
Creation shares the existing global 200/hour, 1,000/day and IP 12/hour budget (lobbies
and allocated rooms both count). Additional strict per-minute IP/global quotas are
create 4/30, search 12/300, reserve 6/100, reservation poll 40/2,000, host/control HTTP
60/2,000. The edge 120/IP/minute approximation remains a first guard. Directory metadata
and encrypted envelopes are removed at closure/expiry; nonpublic closed receipts and failed-cleanup references last at most 2 hours.
Only a signed host `POST /close` can use the original ticket after its 10-minute expiry,
until lobby creation + 2 hours, to read the authoritative `kept` receipt. No expired
ticket can reopen recruiting. Public room recovery horizons also end at that same
2-hour deadline. Room metadata/credentials retain
the existing 2-hour maximum, and admission pseudonyms expire at UTC day end.
