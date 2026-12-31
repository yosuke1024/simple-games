/**
 * A lazy table can be opened from a game or from Nearby. Both entries go
 * through the same card controls, so a prior visit to a different table must
 * never be required for the hand's layout or keyboard behaviour.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LANDSCAPE_GAME_IDS } from '../app/gameOrientation';
import { GAMES } from '../app/registry';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ui = (id: string, file: string) => join(src, 'games', id, 'ui', file);
const tables = GAMES.map(({ id }) => id).filter((id) =>
  existsSync(ui(id, 'components/TableParts.tsx')),
);
const fourSeatTables = GAMES.map(({ id }) => id).filter((id) =>
  existsSync(ui(id, 'components/TableSeats.tsx')),
);

describe('pile tables', () => {
  it('keeps the short-screen layout local to games with piles', () => {
    const css = readFileSync(join(src, 'ui/cards/pile-layout.css'), 'utf8');
    expect(css).toMatch(/@media \(min-width: 560px\) and \(max-height: 540px\)/);
    expect(css).toMatch(/\.sg-pile-screen \.sg-pile-felt \{\s*grid-area: 1 \/ 1 \/ 4 \/ 2;/);
    expect(readFileSync(join(src, 'ui/styles.css'), 'utf8')).not.toContain('pile-layout.css');
  });

  it.each(['solitaire', 'spider-solitaire', 'freecell'])(
    '%s reserves the ad below the table and keeps its controls in view',
    (id) => {
      const screen = readFileSync(ui(id, 'screens/GameScreen.tsx'), 'utf8');
      expect(screen).toContain("import '@/ui/cards/pile-layout.css'");
      expect(screen).toMatch(/sg-pile-screen"\s+onKeyDownCapture=\{preventRepeatActivation\}/);
      expect(screen).toMatch(/sg-pile-felt"[^>]*>\s*<\w+Table/);
      expect(screen).toMatch(/sg-pile-status"[\s\S]*<\/div>\s*<\/div>\s*<BannerSlot \/>/);
      if (id !== 'freecell') expect(screen).toContain('usePileHint(hint,');
    },
  );
});

describe('two-tap card hands', () => {
  it.each([
    ['hearts', 'HeartsHand'],
    ['gin-rummy', 'GinRummyTable'],
  ])('%s only arranges the solo controls around its hand', (id, component) => {
    const screen = readFileSync(ui(id, 'screens/GameScreen.tsx'), 'utf8');
    const hand = readFileSync(ui(id, 'components/' + component + '.tsx'), 'utf8');
    expect(screen).toContain("import '@/ui/cards/fan-layout.css'");
    const css = readFileSync(ui(id, id + '.css'), 'utf8');
    expect(css).toContain(
      '(min-width: 560px) and (orientation: landscape) and (max-height: 600px)',
    );
    const summary = readFileSync(ui(id, 'components/HandResultOverlay.tsx'), 'utf8');
    expect(summary).toContain('sg-fan-summary');
    expect(screen).toMatch(/className="sg-fan-play"[\s\S]*<\/div>\s*<BannerSlot \/>/);
    expect(hand).toContain('onKeyDown={moveCardFocus}');
    expect(hand).toContain('aria-pressed=');
  });
});

describe('four-seat tables', () => {
  it('lets the table and the active hand share a short browser viewport', () => {
    const css = readFileSync(join(src, 'ui/cards/four-seats.css'), 'utf8');
    expect(css).toMatch(/@media \(min-width: 560px\) and \(max-height: 540px\)/);
    expect(css).toMatch(/\.sg-four-screen \.sg-four-body \{\s*display: contents;/);
    expect(css).toMatch(/\.sg-four-screen \.sg-four-hand \{\s*grid-area: 3 \/ 2;/);
  });
  it('keeps the Old Maid turn below the landscape controls even when four-seats loads last', () => {
    const css = readFileSync(ui('old-maid', 'old-maid.css'), 'utf8');
    const landscape = css
      .split('@media (min-width: 560px) and (max-height: 540px)')[1]
      ?.split('@media')[0];
    expect(landscape).toMatch(/\.sg-four-screen \.game-topbar \{\s*grid-area: 1 \/ 2;/);
    // A two-class selector ties the shared row-one rule and loses on load order.
    expect(landscape).toMatch(/\.sg-four-screen \.om-body \.om-status \{\s*grid-row: 2;/);
  });
  it('loads seats with their games, including the Nearby entrance', () => {
    expect(fourSeatTables).toEqual(expect.arrayContaining(['daifugo', 'old-maid', 'sevens']));
    expect(readFileSync(join(src, 'ui/styles.css'), 'utf8')).not.toContain('four-seats.css');
  });
  it.each(fourSeatTables)('%s keeps CPU and Nearby hands reachable by rows', (id) => {
    const read = (file: string) => readFileSync(ui(id, file), 'utf8');
    expect(read('components/CardFace.tsx')).toContain("import '@/ui/cards/four-seats.css'");
    expect(read('components/TableSeats.tsx')).toContain('sg-four-opponents');
    expect(read(id + '.css')).toContain('--sg-four-felt:');
    for (const screen of [
      read('screens/GameScreen.tsx'),
      readFileSync(join(src, 'nearby/games', id + 'View.tsx'), 'utf8'),
    ]) {
      expect(screen).toContain('sg-four-body');
      expect(screen).toMatch(/className="[^"]*-hand"\s+onKeyDown=\{moveCardFocus\}/);
    }
  });
});

describe('rotating card tables', () => {
  it('keeps the first Spades lead and the last trick in one stable row', () => {
    const table = readFileSync(ui('spades', 'components/Table.tsx'), 'utf8');
    expect(table).toContain("trick.length || v.phase === 'play'");
    expect(table).toContain('showLast={v.lastTrick.length > 0 && !v.trick.length}');
    const shared = readFileSync(join(src, 'ui/cards/card-table.css'), 'utf8');
    expect(shared).toContain('@media (max-width: 599px) and (max-height: 680px)');
  });

  it('finds the six original tables and keeps their stylesheet lazy', () => {
    expect(tables).toEqual(
      expect.arrayContaining([
        'crazy-eights',
        'durak',
        'spades',
        'texas-holdem',
        'blackjack',
        'indian-rummy',
      ]),
    );
    expect(readFileSync(join(src, 'ui/styles.css'), 'utf8')).not.toContain('card-table.css');
  });
  it.each(tables)('%s shares hand layout and follows the visible rows', (id) => {
    const read = (file: string) => readFileSync(ui(id, file), 'utf8');
    const hand = read('components/TableParts.tsx');
    expect(LANDSCAPE_GAME_IDS).toContain(id);
    expect(hand).toContain("import '@/ui/cards/card-table.css'");
    expect(hand).toContain('sg-table-hand');
    expect(hand).toMatch(/onKeyDown=\{moveCardFocus\}|moveCardFocus\(event\)/);
    expect(read('components/Table.tsx')).toContain('sg-table-panel');
    expect(read('screens/GameScreen.tsx')).toContain('sg-table-screen');
    expect(read(id + '.css')).toContain('--sg-table-felt:');
  });
});
