# 1.8.11 internal — shorter multiplayer flow

The owner approved the proposal to remove repeated setup/search/publish actions,
and requested **1.8.11** through TestFlight and Android internal testing. They
also explicitly requested direct access to each joined club from the collection,
and a collapsible Club House section. The previous home scroll fix was confirmed
on the owner's device.

## Release identity

- Version: **1.8.11**, internal build **10893**.
- Tag: `v1.8.11-internal.10893`.
- Android: signed tag workflow artifact; iOS: local signed archive of the same SHA.
- Audiences: existing Play internal testers and TestFlight `Dev Team` only.

## Intended behavior

- Each home club row opens that club directly; its play action opens its online tab.
- The Club House section uses the category disclosure interaction and persistence.
  The overview and join-another routes remain reachable.
- The play tab fetches at most three candidates on entry and explicit changes or
  refresh. No continual polling or automatic candidate reshuffling.
- Choosing a candidate proceeds to connection and the waiting room. Club,
  identity, game and role are not requested again.
- Hosting has one settings form and one action to create and publish the room.
- The combined first-use explanation replaces repeated setup consent. Local
  consent version 2 includes the existing direct-connection/conduct disclosures;
  old consent version 1 is not silently upgraded. The server's existing version
  1 consent contract remains unchanged.
- Guest readiness remains explicit. Host start includes the host's readiness;
  rematch includes its initiator's readiness. Leaving the screen or backgrounding
  revokes readiness. Credits are committed once at the actual start.
- Nearby play has an explicit nearby label and a single setup form for role and
  connection selection. Nearby approval and free unlimited play remain unchanged.

## Verification and release record

Record only completed checks. Source regression tests, local rendered UI,
exact-commit CI, signed package audits, upload and actual-device confirmation are
separate evidence. Runtime screenshots must show the built interface, not the
proposal. Preserve the document scroll fix, compact balance panel and bound fetch.

Apple read-only preflight confirmed that 1.8.11/10893 was unused and the existing
distribution identity/profile and Dev Team group were available. Build, upload
and distribution are not implied by this preflight.

Detailed logs and mutable distribution status belong outside the source freeze
at `release-artifacts/1.8.11-10893/`. New ordinary labels are machine-authored in
14 languages; do not mark them as human-reviewed. Existing disclosure wording is
reused, and previously outstanding author review remains outstanding for public
release. No server deployment or public-site content change is planned.

Completed before source freeze:

- Shared storage/backup/i18n/version/button checks: 5 files, 159 tests.
- Home/navigation/disclosure checks: 6 files, 177 tests.
- Club checks: 5 files, 170 tests; cross-game return/navigation checks: 23
  tests (9 overlap the Club checks).
- Nearby critical checks: 5 files, 150 tests; remaining legacy view/lazy import/CPU
  checks passed with constrained workers (4 files, 121 tests). These overlap
  the initial full Nearby run; they are not an additional unique-test count.
- Independent review found no blocking issue in consent, connection, publish,
  readiness, rematch cancellation and credit boundaries.
- Real CollectionHomeScreen and OnlineClubScreen components rendered with fixture
  memberships and rooms at 393 px/light and 320 px/dark: four direct Club doors,
  folding, three candidate cards, and no horizontal overflow. Document scrolling
  reached the bottom (7032.5 / 7884 px with an 852 px viewport). This is browser
  layout evidence, not an actual-device peer connection test.
- App type checking completed successfully. No server code changed.
