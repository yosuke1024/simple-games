/** Leave space for both system bars on short portrait displays. Only the
 * solo layouts switch earlier. The games, card counts and controls stay. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const check = process.argv.includes('--check');
for (const [id, height] of Object.entries({
  'chain-territory': 600,
  'ridge-cannons': 600,
  'frost-route': 600,
  durak: 600,
  'texas-holdem': 570,
  'card-table': 600,
})) {
  const path =
    id === 'card-table' ? 'ui/cards/card-table.css' : 'games/' + id + '/ui/' + id + '.css';
  const file = new URL('../../src/' + path, import.meta.url);
  const css = readFileSync(file, 'utf8');
  const prefix = id === 'card-table' ? '@media (max-width: 599px) and ' : '@media ';
  const from = prefix + '(max-height: ' + height + 'px) {';
  const to = prefix + '(max-height: 680px) {';
  if (css.includes(to)) continue;
  assert.equal(css.split(from).length, 2, id);
  console.log(id);
  if (check) process.exitCode = 1;
  else writeFileSync(file, css.replace(from, to));
}
