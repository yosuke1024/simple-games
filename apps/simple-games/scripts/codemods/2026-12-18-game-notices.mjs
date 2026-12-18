/**
 * All existing text notices used the same status node at a fixed bottom
 * offset. Move that node into the header, preserving the game's message,
 * timing, counters, actions and board. Run with --check to preview.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

const games = fileURLToPath(new URL('../../src/games/', import.meta.url));
const changes = new Map();
const toast =
  /\n\n +\{toast \? \(\n +<div className="toast" role="status">\n +\{toast\}\n +<\/div>\n +\) : null\}/;
const start = '<header className="game-topbar">';
for (const id of readdirSync(games)) {
  const file = join(games, id, 'ui/screens/GameScreen.tsx');
  if (!existsSync(file)) continue;
  const original = readFileSync(file, 'utf8');
  if (!original.includes('className="toast"')) continue;
  // Do not leave instructions referring to a mark that just disappeared.
  const before = original.replace(
    /^( +)setHint\(null\);(?!\s*setToast\(null\);)/gm,
    '$1setHint(null);\n$1setToast(null);',
  );
  if (before.includes('game-notice-bar')) {
    if (before !== original) changes.set(file, before);
    continue;
  }
  assert(toast.test(before), file);
  assert(before.includes(start), file);
  const header = before.slice(before.indexOf(start), before.indexOf('</header>'));
  assert.equal(header.match(/<button\b/g)?.length, 2, file);
  const status = header.indexOf('          <div className=');
  assert(status > header.indexOf('</button>') && status < header.lastIndexOf('<button'), file);
  const next =
    header.slice(0, status).replace(start, '<header className="game-topbar game-notice-bar">') +
    '          {toast ? (\n            <div className="toast" role="status" aria-atomic="true">\n              {toast}\n            </div>\n          ) : null}\n' +
    header.slice(status);
  changes.set(file, before.replace(toast, '').replace(header, next));
}
if (!process.argv.includes('--check')) {
  for (const [file, source] of changes) writeFileSync(file, source);
}
console.log(changes.size + ' game notices.');
