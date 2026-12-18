# Playing-card design

2026-11-05 owner direction: improve both new and existing playing-card games,
including landscape play. The shared artwork is in `src/ui/cards/`; it is a
presentation component, not shared game rules or a game registry.

## Cards

The owner reviewed the first illustrated design on 2026-11-05 and explicitly
chose: no people, a simpler design overall. This is the current direction and
supersedes the initial pip/court-portrait proposal.

- Paper stays light in both themes. Each game's existing dark ink and red suit
  tokens remain authoritative; shapes identify suits without colour.
- Two mirrored corner indices and a single central suit mark on number cards.
  J/Q/K use a large central letter with a smaller suit below. No people, metallic
  accents, repeated pips or decorative illustration. Joker uses a star and label.
- Solitaire, FreeCell, Spider and Three Peaks use a horizontal rank/suit index so
  both remain visible when cards overlap vertically.
- Back: a muted green field, paper margin and one thin inner frame. No dense pattern.
- SVG scales against the actual card. Do not use viewport/container units for the
  indices. Buttons retain translated labels, keyboard focus and selection semantics.
- In the 13-column Sevens field a placed card uses one large rank and its
  suit as a board marker. The two-index card stays available in the hand.
- Backs accept no rank, suit or identity. Hidden information never enters artwork
  props, labels, data attributes or markup.
- A dev-only comparison with the previous Hearts face is available at
  `apps/simple-games/prototypes/card-design/index.html` via the local Vite server.

## Table and orientation

Landscape layouts place the public table and private hand in space that respects
the screen height, safe areas and reserved advertising. Use CSS breakpoints;
do not remount the game or mutate its state on rotation. Portrait remains usable.
Selections need a visible border/lift/check, not colour alone. Keep unplayable
ranks readable. Nearby and CPU play use the same visual components.

Crazy Eights, Durak, Spades, Texas Hold'em, Blackjack and Indian Rummy load
`ui/cards/card-table.css` with the table. A short landscape screen uses the
left column for the toolbar and public cards, the right for the hand and its
actions. Keep the cards in DOM order. A short hand retains a maximum card
width. Vertical arrows use the nearest playable card in the next visible row,
including after a rotation or when an entire row is disabled. Indian Rummy
keeps Shift + Left/Right for rearranging cards. These choices require no
resize listener and reveal no additional information about other hands.

Daifugo, Sevens and Old Maid use `ui/cards/four-seats.css` for the same
seats, face up hand and controls in solo and Nearby play. Arrow keys stay
inside the playable hand (the backs to draw from in Old Maid). Compact
layouts keep the opponents' public counts and the last play visible.
The number of cards, turn, passes and ranking remain game-owned.

In solo Hearts and Gin Rummy, `ui/cards/fan-layout.css` keeps at least 48px
of each playable row exposed. On short landscape screens the hand result puts
the heading and Next beside the breakdown. A settlement inside a Nearby room
stays in the room's normal reading order.

Solitaire, FreeCell and Spider Solitaire share `ui/cards/usePileKeys.ts`.
Once a button has focus, left and right keep the distance from the exposed
end of a pile. Up and down move through face-up cards and the top row.
Home and End reach the ends of a row or pile. Escape releases a selection.
Enter and Space still use the same action as a tap. Arrow navigation reads
the exposed buttons on demand and does not inspect face-down identities.
Completion plays a single chime even when the last run settles automatically.
On short landscape screens the controls move beside the table. FreeCell pins
its cells and foundations above the scrollable columns and opens at the
playable ends. Solitaire and Spider show the start of a requested move and,
when both ends fit, its destination. This leaves keyboard focus on Hint.

## Verification

Use rendered game screens, not only CSS checks. Inspect small portrait and
landscape phones, wide screens, light/dark themes and nearby layouts. Record
the exact scope in the implementation plan. Shared artwork is adopted by all 16 playing-card games. Solitaire, FreeCell, Spider and Three Peaks
use a horizontal rank/suit index for overlapping columns. Visual evidence and its limits
are recorded in the implementation plan.
