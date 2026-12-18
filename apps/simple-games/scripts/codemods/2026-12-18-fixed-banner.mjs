/** Scrolling belongs to the board. Always reserve the native strip as a
 * sibling, including on a short screen with a retained online room. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const check = process.argv.includes('--check');
function edit(path, transform) {
  const file = new URL('../../' + path, import.meta.url);
  if (!existsSync(file)) return;
  const source = readFileSync(file, 'utf8');
  const next = transform(source);
  if (next === source) return;
  console.log(path);
  if (check) process.exitCode = 1;
  else writeFileSync(file, next);
}

for (const id of readdirSync(new URL('../../src/games/', import.meta.url))) {
  edit('src/games/' + id + '/ui/screens/GameScreen.tsx', (source) => {
    assert.equal(source.split('<BannerSlot />').length, 2, id);
    const next = source.replace(
      /\n\s+<BannerSlot \/>\n {6}<\/div>/,
      '\n      </div>\n      <BannerSlot />',
    );
    assert.match(next, /\n {6}<BannerSlot \/>/, id);
    return next;
  });
}

// The old last grid row was only for the slot. Reserving both would
// subtract the height twice and would push the board out of reach.
for (const name of [
  'ui/boards/logic-board',
  'ui/boards/sudoku',
  'ui/boards/turn-board',
  ...['memory-match', 'tangram', 'yacht', 'make-the-target'].map(
    (id) => 'games/' + id + '/ui/' + id,
  ),
]) {
  edit('src/' + name + '.css', (css) =>
    css
      .replace(/\n {2}\.[\w-]+ \.banner-slot \{[^}]*\}\n/, '\n')
      .replace(/ minmax\(\s*var\(--sg-app-banner-reserve, 0px\),\s*max-content\s*\);/, ';')
      .replace("\n      'banner banner';", ';')
      .replace('grid-template-rows: minmax(0, 1fr) auto;', 'grid-template-rows: minmax(0, 1fr);')
      .replace('auto minmax(60px, 1fr) auto;', 'auto minmax(60px, 1fr);'),
  );
}
