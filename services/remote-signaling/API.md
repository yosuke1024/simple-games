# Remote beta signaling v2

Public discovery/reservation is an additive API: [Public waiting rooms v1](PUBLIC_API.md).
The private v2 API and existing credentials remain supported.

One room joins the host to one guest seat (1–3). Four-player tables create three
independent rooms. This service has no game/chat route and does not store or decrypt
SDP. All timestamps are integer epoch milliseconds. TLS is mandatory in production.

## HTTP

`POST /v1/rooms`, JSON `{ "v": 2, "seat": 1 }`, returns status 201:

```json
{
  "v": 2,
  "id": "32 lower-case hex",
  "hostToken": "opaque",
  "guestToken": "opaque",
  "expires": 0,
  "inviteExpires": 0
}
```

The server sets `expires` to creation + 2 hours and `inviteExpires` to + 10 minutes.
Credentials are separately HMAC-signed and bind version, room, role, seat, creation
and expiration. Never put the host credential in a shared invite. The client creates
its own E2E secret and host signing key; neither secret is sent to this service.
An initial invite must complete within 10 minutes. Reconnects require a room that
previously received `done` from both roles; the same credentials work until expiry.

`DELETE /v1/rooms/{id}` with `Authorization: Bearer {hostToken}` revokes the room,
closes sockets and returns 204. Guest credentials cannot revoke a room. This is
only for explicit cancellation/end, never a keepalive or normal-play request.

`GET /health` is a static service/version/enabled check. No room directory exists.
Other paths/methods return 404/405. Errors are `{ "error": "constant-code" }` and
never reflect input. Native WebView origins allowed: `capacitor://localhost`,
`https://localhost`, `http://localhost`. Cross-origin web clients are rejected.

## WebSocket

`wss://{fixed-service-origin}/v1/rooms/{id}` with protocols
`["sg-signal.v2", "sg-token." + roleToken]`. The server selects `sg-signal.v2`.
Credentials must not be supplied in query strings. One socket per role; no replacement
of a live socket. A second tab/forwarded invite cannot evict the first connection.

When both sockets are present, both receive:

```json
{ "type": "ready", "attempt": "32 lower-case random hex", "expires": 0 }
```

The attempt expires after 60 seconds (or at the room/invitation deadline if sooner).
Each role sends **exactly at most one** non-trickle SDP/ICE bundle:

```json
{ "type": "signal", "payload": "base64url AES-GCM envelope" }
```

Host sends first. The server forwards `{type:"signal",from:"host"|"guest",payload}`
to the other socket. The client authenticates the room, attempt, role and original
seat in AEAD/signatures before using the SDP. A fresh host offer is bound to its
answer. Maximum payload: 24,576 ASCII base64url characters; maximum inbound frame:
25,000 UTF-8 bytes. Binary frames, unknown keys/types, repeated signals, early guest
signals and messages after completion are rejected. This is deliberately insufficient
for continuous game/chat relay. No pending payload is stored or replayed.

After the authenticated DataChannel opens, send `{ "type": "done" }`. Both roles
must send done after exchanging both signals. When both arrive the server marks the
room reconnectable and closes sockets with 1000. If one socket sends done then closes,
the other may finish until the attempt deadline. Unexpected disconnects close the
other socket, never silently substitute a participant. No heartbeat is needed.

## Bounds and closure

- Initial one-peer wait: until invitation deadline (10 minutes); reconnect wait:
  at most 120 seconds. Pair negotiation: at most 60 seconds.
- At most 6 paired attempts and 18 accepted sockets per room, at most 2 simultaneous
  sockets. Client policy is stricter: foreground reconnect ≤ 120 seconds / 3 attempts.
- At most 1 signal and 1 done per role per attempt. Payload is never durable data.
- Room metadata expires/deletes at 2 hours, with alarms and request/event checks.
  Revocation tombstones remain only until expiry to prevent old credentials reviving it.
- Creation admission: at most 12 rooms / source-IP hour, 200 rooms globally / hour,
  1,000 / UTC day. IP is HMAC-pseudonymized for its hourly bucket and not retained raw.
  Separate Cloudflare edge rate limit: approximately 120 API requests / IP / minute.
  Limits fail closed; no fallback relay is provided.
- WS close: 1000 done, 1008 invalid/auth/state/revoked, 1009 size, 1011 peer/error,
  4000 deadline. Reasons contain only constant codes. HTTP 429 means admission/rate
  cap; 401 invalid credential; 403 origin/role; 409 occupied/state; 410 ended/expired;
  503 disabled/unconfigured. Do not display tokens, frames or raw errors in logs.

DOs use hibernating sockets and alarms, not periodic timers. Durable storage holds
only bounded lifecycle counters/deadlines/flags. Restart/redeployment may interrupt
setup; existing direct games continue without the service. Client-owned game state
and continuity proofs, rather than the server, determine recovery to the same seat.
