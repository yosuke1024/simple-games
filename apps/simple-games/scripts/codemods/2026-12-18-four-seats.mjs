/**
 * The three four-player games had one table copied with a different prefix,
 * including an obsolete pre-SVG deck. Verify the identical sections before
 * extracting them. CPU and Nearby keep their separate data and controls.
 * Run with --check for a dry run. The shared CSS evolves separately.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const games = { daifugo: 'df', sevens: 'sv', 'old-maid': 'om' };
const shared = join(src, 'ui/cards/four-seats.css');
const output = new Map();
const read = (path) => readFileSync(path, 'utf8');
const names = [
  'screen',
  'body',
  'arena',
  'opponents',
  'seat',
  'seat-active',
  'seat-fan',
  'seat-back',
  'seat-finished',
  'seat-name',
  'seat-cards',
  'seat-state',
  'table',
  'table-label',
  'status',
  'hand-heading',
  'hand',
  'card',
  'red',
  'joker',
  'controls',
  'note',
  'event-card',
  'tutorial-figure',
  'demo-arrow',
];
const variables = [
  'felt',
  'felt-edge',
  'felt-ink',
  'felt-glow',
  'felt-inset',
  'card-paper',
  'card-black',
  'card-edge',
  'card-shadow',
  'card-muted',
  'card-red',
  'joker',
  'selection',
];
const preserve = ['hand', 'table-label', 'card', 'body', 'table', 'controls', 'status'];
const added = "import { moveCardFocus } from '@/ui/cards/moveCardFocus';\n";

function section(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert(a >= 0 && b > a, start + ' … ' + end);
  return source.slice(a, b);
}
let common;
for (const [game, id] of Object.entries(games)) {
  const dir = join(src, 'games', game, 'ui');
  const cssPath = join(dir, game + '.css');
  const css = read(cssPath);
  const screenPath = join(dir, 'screens/GameScreen.tsx');
  if (css.includes('--sg-four-felt:')) {
    assert(existsSync(shared) && read(screenPath).includes('onKeyDown={moveCardFocus}'));
    continue;
  }
  const normalized = css.replaceAll(id + '-', 'sg-four-');
  const sections = [
    ['.sg-four-screen .game-content', '.sg-four-seat-state {'],
    ['.sg-four-table {', '.sg-four-table-cards {'],
    ['.sg-four-status {', '.sg-four-card-corner {'],
    ['.sg-four-hand button.sg-four-card:disabled', '.sg-four-card-back {'],
    ['.sg-four-controls {', '@media (min-width: 700px)'],
    ['@media (prefers-reduced-motion: reduce)', "\n[data-reduced-motion='true']"],
    ['/* A wide screen', '  .sg-four-note {'],
  ].map(([a, b]) => section(normalized, a, b));
  const base = sections.join('\n');
  common ??= base;
  assert.equal(base, common, 'unexpected table change in ' + game);
  const head = css
    .slice(0, css.indexOf('.' + id + '-screen .game-content'))
    .replace(/^ {2}--\w+-back-.*\n/gm, '')
    .replace(/color-mix\(.*?25%, transparent\)/, '#ccd9ca40')
    .replace(/color-mix\(.*?28%, transparent\)/, '#fffdf747')
    .replace(/color-mix\(.*?25%, transparent\)/, '#3e514840')
    .replace(/color-mix\(.*?28%, transparent\)/, '#e9e6dd47');
  const aliases = variables
    .map((v) => '  --sg-four-' + v + ': var(--' + id + '-' + v + ');')
    .join('\n');
  let local;
  if (id === 'df') {
    local =
      section(css, '.df-table-cards {', '.df-status {') +
      section(css, '.df-controls .btn-primary', '.df-table-event {') +
      section(css, '.df-badge.is-revolution', '@media (prefers-reduced-motion: reduce)');
  } else if (id === 'sv') {
    local =
      section(css, '.sv-sevens-table {', '.sv-sevens-grid .sv-card-corner') +
      section(css, '.sv-slot {\n  border:', '@media (max-height: 720px)');
  } else {
    local = section(css, '.om-draw-table {', '@media (prefers-reduced-motion: reduce)');
  }
  const state = section(css, '.' + id + '-seat-state {', '.' + id + '-table {');
  output.set(
    cssPath,
    head +
      "[data-game='" +
      game +
      "'] {\n" +
      aliases +
      "\n}\n.nearby-screen[data-game='" +
      game +
      "'] {\n  max-width: 1120px;\n}\n" +
      state +
      local,
  );
  const cpuHand = id === 'om' ? 'draw-hand' : 'hand';
  const addKeys = (source) => {
    const attr = 'className="' + id + '-' + cpuHand + '"';
    assert(source.includes(attr));
    return added + source.replace(attr, attr + ' onKeyDown={moveCardFocus}');
  };
  for (const name of [
    'components/TableSeats.tsx',
    'components/TutorialFigure.tsx',
    'components/CardFace.tsx',
    'screens/GameScreen.tsx',
    '../../../nearby/games/' + game + 'View.tsx',
  ]) {
    const path = join(dir, name);
    let source = read(path);
    if (path === screenPath) {
      const keyHandler = section(source, '  const moveFocus =', '  useGameKeys(');
      assert(keyHandler.includes('? -7'));
      source = addKeys(
        source
          .replace(keyHandler, '')
          .replace(/, type KeyboardEvent|\n {2}type KeyboardEvent,/, '')
          .replace('          onKeyDown={moveFocus}\n', ''),
      );
      if (id !== 'om') {
        source = source
          .replace('    drawRef = useRef<HTMLDivElement>(null),\n', '')
          .replace(' || !!drawRef.current?.contains(e.target)', '');
      }
    } else if (name.endsWith('View.tsx')) {
      source = addKeys(source);
    } else if (name.endsWith('CardFace.tsx')) {
      source =
        "import '@/ui/cards/four-seats.css';\n" +
        source.replace('<PlayingCardFace\n', '<PlayingCardFace\n      compact\n');
    }
    const classes = new RegExp('\\b' + id + '-(' + names.join('|') + ')(?![\\w-])', 'g');
    source = source.replace(classes, (match, key) =>
      key === 'seat-state' ? match : 'sg-four-' + key + (preserve.includes(key) ? ' ' + match : ''),
    );
    output.set(path, source);
  }
  const test = join(
    dir,
    game
      .split('-')
      .map((x) => x[0].toUpperCase() + x.slice(1))
      .join('') + 'Root.test.tsx',
  );
  const testSrc = read(test);
  const before = section(
    testSrc,
    "  fireEvent.keyDown(cards.at(-1)!, { key: 'ArrowUp' });",
    '\n});',
  );
  assert(before.includes('cards.length - 1 - 7'));
  output.set(
    test,
    testSrc.replace(
      before,
      [
        "  fireEvent.keyDown(cards.at(-1)!, { key: 'Home' });",
        '  expect(document.activeElement).toBe(cards[0]);',
        "  fireEvent.keyDown(cards[0]!, { key: 'End' });",
        '  expect(document.activeElement).toBe(cards.at(-1));',
      ].join('\n'),
    ),
  );
}
if (common) {
  assert(!existsSync(shared));
  output.set(shared, common + '  .sg-four-note {\n    grid-column: 2;\n    grid-row: 5;\n  }\n}\n');
}
console.log(output.size + ' files to migrate');
if (!process.argv.includes('--check')) {
  for (const [path, source] of output) writeFileSync(path, source);
}
