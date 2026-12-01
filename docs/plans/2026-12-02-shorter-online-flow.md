# 1.8.11 internal — shorter multiplayer flow

The owner approved the proposal to remove repeated setup/search/publish actions,
and requested **1.8.11** through TestFlight and Android internal testing. They
also explicitly requested direct access to each joined club from the collection,
and a collapsible Club House section. The previous home scroll fix was confirmed
on the owner's device.

## Release identity

- Version: **1.8.11**, corrective internal build **10895** (after distributed 10894).
- Tag: `v1.8.11-internal.10895`.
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
at `release-artifacts/1.8.11-10894/` (the superseded, unshipped 10893 checks remain in their original directory). New ordinary labels are machine-authored in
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

Build 10893 was not uploaded: its CI found stale old-button expectations in
existing game UI tests and the web initial bundle exceeded its historical 10%
relative baseline. Preserve that failed run as evidence; release 10894 must pass
its own CI and signed package audits after those issues are addressed.

### Web bundle baseline audit for 10894

The baseline last changed on 2026-11-03 (`ca7d280a`). Building the previous
release source `7390a5b8` and this release with the same local toolchain measured
web entry gzip at 144,670 and 145,117 bytes respectively: **+447 bytes (+0.31%)**.
The changes add home Club rows/folding, navigation properties and the small
14-language shortcut labels. Both initial import graphs contain the same 88
chunks / 273 modules; none reaches Club, Nearby or game implementation chunks.
The shared entry has no new eager implementation dependency.

The failed CI used Linux / Node 22 and reported 142.4 KiB; local macOS / Node
26.13.1 (zlib 1.2.12) measured 141.7 KiB. The small build/compression environment
difference was not isolated further. The old baseline of 132,415 bytes allowed
145,656.5 bytes, so earlier accumulated home/artwork/navigation growth plus this
small change reached the threshold in CI. Refresh only `distWeb.entryGzip` to the
measured **145,117 bytes**. Keep the 1.1 entry-growth ratio, 500 KiB game budget,
200 KiB Club budget, native baseline and all other baseline fields unchanged.
Local `build:web` and `size:check` passed. Detailed measurements and both build
logs are in `release-artifacts/1.8.11-10894/bundle-size-analysis.json` and adjacent
files; release CI must still verify its own build.

### Device feedback and corrective build 10895

The owner confirmed 10894 on TestFlight and reported that hosting was disabled
with the default all-games search filter. The filter incorrectly served as a
required host game. Separate search filtering from a Club host form; the form
chooses an allowed, platform-supported game, shows its fixed capacity, and offers
optional chat plus game-specific settings. Its final action creates and publishes
the room without repeating the Nearby setup. Preserve foreground validity during
credential loading and require an explicit retry after interruption.

At the owner's request, remove the initial explanation's connection-provider/IP
and listing-publication paragraphs. Keep the existing first paragraph, beta
connection note, and conduct rules. No consent-version increase, server change,
or public privacy-page update is needed.

Build 10894 completed both internal distributions. The mutable evidence for the
10895 correction belongs in `release-artifacts/1.8.11-10895/`; its validation,
upload, distribution, and device confirmation must be recorded separately.

Corrective source checks: four Club/Nearby regression files passed (142 tests),
including all-games recruitment, setup propagation, one publication, and explicit
retry after document/native foreground cancellation. Real screen components with
fixture rooms were checked at 393 px/light and 320 px/dark with no horizontal
overflow; the latter's start button fits within 640 px. Initial explanation now
contains the remaining three paragraphs. These are not real-device P2P results.
The five added labels across 14 languages received independent machine review;
56 reused strings match their existing catalogs verbatim. This does not record
author or native-language approval.
