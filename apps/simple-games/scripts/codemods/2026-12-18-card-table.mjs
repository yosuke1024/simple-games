/**
 * Share the table CSS repeated by the six November card games, and use the
 * same arrow navigation in their hands. Run on the pre-change tree with
 * --check to compare the sources without writing. No game rules, projections,
 * card values or data attributes move. The shared CSS evolves separately.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { join } from 'node:path';

const src = fileURLToPath(new URL('../../src/', import.meta.url));
const games = {
  'crazy-eights': 'ce',
  durak: 'du',
  spades: 'sa',
  'texas-holdem': 'th',
  blackjack: 'bj',
  'indian-rummy': 'ir',
};
const out = new Map();
const sharedPath = join(src, 'ui/cards/card-table.css');
const read = (path) => readFileSync(path, 'utf8');
const check = process.argv.includes('--check');
const screens = new Map();
const cleaned = new Map();

// These three controls were copied into every stylesheet. Keep only each
// table's own controls. Match the original declarations to avoid losing a
// later layout change if someone runs this script again.
function removeUnusedControls(css, id) {
  const choice = '.' + id + '-choice {\n  display: grid;\n  gap: 8px;\n}\n';
  const forms = '.' + id + '-bidding,\n.' + id + '-raise';
  const declarations = ' {\n  display: grid;\n  gap: 8px;\n  text-align: center;\n}\n';
  if (id !== 'ce') css = css.replace(choice, '');
  if (id === 'sa') return css.replace(forms, '.sa-bidding');
  if (id === 'th') return css.replace(forms, '.th-raise');
  return css.replace(forms + declarations, '');
}

function section(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert(from >= 0 && to > from, start + ' … ' + end);
  return source.slice(from, to);
}

// Use exactly the same names in CSS and JSX. Keep per-game selectors on the
// outer table for the layouts that belong to just one game (e.g. trump).
const parts = [
  'table',
  'felt',
  'felt-ink',
  'edge',
  'paper',
  'panel',
  'seats',
  'seat',
  'seat-back',
  'status',
  'heading',
  'hand',
  'hand-columns',
  'hand-compact-columns',
  'card',
  'card-red',
  'card-black',
  'card-joker',
  'center',
  'pile',
  'actions',
  'note',
  'score',
];
let commonKeys;
for (const [game, id] of Object.entries(games)) {
  const dir = join(src, 'games', game, 'ui');
  const path = join(dir, game + '.css');
  const screen = join(dir, 'screens/GameScreen.tsx');
  const source = read(screen);
  const hook = 'className="screen game-screen ' + id + '-screen"';
  if (source.includes(hook)) {
    screens.set(
      screen,
      source.replace(hook, 'className="screen game-screen sg-table-screen ' + id + '-screen"'),
    );
  } else {
    assert(source.includes('sg-table-screen ' + id + '-screen'), game);
  }
  let css = read(path);
  if (!css.includes('.' + id + '-table {') || css.includes('--sg-table-felt:')) {
    assert(css.includes('--sg-table-felt:') && existsSync(sharedPath), game);
    const trimmed = removeUnusedControls(css, id);
    if (trimmed !== css) cleaned.set(path, trimmed);
    continue;
  }
  const token = new RegExp('\\b' + id + '-(' + parts.join('|') + ')(?![\\w-])', 'g');
  const rename = (text) =>
    text.replace(token, (_, part) => (part === 'table' ? 'sg-table' : 'sg-table-' + part));
  // Indian Rummy alone has drag and sort. Leave that section in the game.
  const drag = id === 'ir' ? section(css, '/* The player', '.ir-center {') : '';
  const layout = section(css, '.' + id + '-table {', '.' + id + '-tutorial-figure {');
  const media = section(css, '@media (min-width: 900px)', '.' + id + '-figure-group {');
  const forms = section(css, '.' + id + '-actions select,', '.' + id + '-bidding,');
  const score =
    section(
      css.slice(css.indexOf('.' + id + '-bidding,')),
      '.' + id + '-score {',
      '  margin-block: 12px;',
    ) + '  margin-block: 12px;\n}\n';
  // Score block and overlay margin are consecutive in each original.
  const shared = rename(
    layout.replace(drag, '') +
      media.replace('  .' + id + '-screen .game-topbar {\n    padding-block: 4px;\n  }\n', '') +
      forms +
      score,
  );
  if (!out.has(sharedPath)) out.set(sharedPath, shared);
  else assert.equal(shared, out.get(sharedPath), game);
  css = css.replace(layout, drag).replace(media, '').replace(forms, '').replace(score, '');
  // A single rule for the narrow hand lives in card-table.css.
  if (id !== 'th') {
    const compact = section(css, '@media (max-width: 359px)', '\n}\n') + '\n}\n';
    css = css.replace(compact, '');
  }
  // Local overrides must still start at the local table, including in
  // Nearby. Retain the Indian Rummy hand as the original drag surface.
  css = rename(css).replace(
    /^(\s*)\.sg-table-(?!hand\.is-arrangeable|hand > )/gm,
    '$1.' + id + '-table .sg-table-',
  );
  if (id === 'ir') css = css.replace(/^\.sg-table-hand([. >])/gm, '.ir-hand$1');
  out.set(path, removeUnusedControls(css, id));
  for (const component of ['Table', 'TableParts', 'CardFace']) {
    const file = join(dir, 'components', component + '.tsx');
    let body = rename(read(file)).replace(
      'className="sg-table"',
      'className="sg-table ' + id + '-table"',
    );
    if (component === 'TableParts') {
      const keys = section(
        body,
        '    const buttons = Array.from(\n      ref.current?.querySelectorAll<HTMLButtonElement>',
        '    event.preventDefault();\n  };',
      );
      commonKeys ??= keys;
      assert.equal(keys, commonKeys);
      if (id === 'ir') {
        const tail = section(body, "    if (!['ArrowLeft', 'ArrowRight'", '\n  };\n  return (');
        body = body
          .replace(tail, '    moveCardFocus(event);')
          .replace('sg-table-hand$', 'sg-table-hand ir-hand$');
      } else {
        const handler = section(
          body,
          '  const moveFocus = ',
          '  return (\n    <div\n      className="sg-table-hand"',
        );
        body = body
          .replace(handler, '')
          .replace('onKeyDown={moveFocus}', 'onKeyDown={moveCardFocus}')
          .replace('  type KeyboardEvent,\n', '');
      }
      body =
        "import '@/ui/cards/card-table.css';\nimport { moveCardFocus } from '@/ui/cards/moveCardFocus';\n" +
        body;
    }
    out.set(file, body);
  }
}
if (out.size) {
  assert.equal(out.size, 1 + 4 * Object.keys(games).length);
  assert(!existsSync(sharedPath), 'The shared stylesheet already exists');
  if (!check) for (const [path, data] of out) writeFileSync(path, data);
}
if (!check) for (const [path, data] of [...screens, ...cleaned]) writeFileSync(path, data);
console.log(check ? 'Files to update:' : 'Files updated:', out.size + screens.size + cleaned.size);
