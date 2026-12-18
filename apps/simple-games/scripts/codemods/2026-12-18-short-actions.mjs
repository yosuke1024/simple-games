/** Allow for a web anchor and a phone with both status and gesture bars.
 * Reuse each game's existing compact controls on mid-height screens. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, originalHeight] of Object.entries({
  'light-grid': 680,
  'hanoi-towers': 680,
  'ridge-cannons': 700,
})) {
  const file = new URL(`../../src/games/${id}/ui/${id}.css`, import.meta.url);
  const css = readFileSync(file, 'utf8');
  const to = '@media (max-height: 760px)';
  if (css.includes(to)) continue;
  const from = `@media (max-height: ${originalHeight}px)`;
  assert.equal(css.split(from).length, 2, id);
  if (!process.argv.includes('--check')) writeFileSync(file, css.replace(from, to));
  console.log(id);
}
