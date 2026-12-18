# 1.8.10 internal: collection scrolling

The owner reported that the collection could not scroll below its first screen
in 1.8.9 and requested a correction through TestFlight and Android internal testing.
The release identity is **1.8.10 (10892)**, tag `v1.8.10-internal.10892`.
The internal build remains above 10891 and below the 1.9.0 build range.

## Cause and correction

The retained online-session shell wraps every screen. Its main flex item used
`overflow: hidden`, which clipped the collection's content before it could
contribute to document scrolling. This was present even with no online session.
The collection intentionally scrolls the document and watches `window.scrollY`
to cancel a long press when the list moves.

Restore visible overflow on that wrapper. Keep its height/flex constraints and
the existing game, settings and Club scrollers. Do not introduce a second home
scroller or change save data, network behavior, advertisements or public copy.
The hidden retained peer remains hidden and inert.

## Verification

- Reproduced in Chrome at 393 × 852 before the fix: content height 8117 px,
  document height 852 px, and document scroll position stayed 0 after scrolling.
- The same gesture after the fix moved the document to 2556 px. Scrolling to
  the end reached the drill games and footer at 7264.5 px.
- Opened the last game, returned to the collection and reached the bottom again.
  The game retained its own clipping and viewport height.
- Settings retained its own scrolling. Returning from settings and rotating the
  viewport to 852 × 393 still allowed access to the collection footer.
- Existing collection interactions (including scroll-cancelled long presses),
  shared styles, App and version tests: 135 passed. Additional navigation tests
  and exact-commit CI are recorded with the release artifacts.

## Distribution boundary

Build and inspect Android from the signed tag workflow and iOS locally from the
same clean source. Verify the overflow correction in both packaged stylesheets.
Publish to the existing internal test audiences only; no production store or
external TestFlight submission. Keep the unfinished translation author review
and actual device checks distinct from the automated checks.

Distribution state and evidence live in the workspace's
`release-artifacts/1.8.10-10892/`, not in this source freeze. A successful build is
not itself proof of distribution or physical-device verification.
