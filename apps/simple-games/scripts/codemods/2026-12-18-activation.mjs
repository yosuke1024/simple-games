/** Enter and Space activate a turn once, even on a button the game has
 * just focused. Keep directional repeat policies in each individual game. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const games = new URL('../../src/games/', import.meta.url);
for (const id of readdirSync(games)) {
  const file = new URL(id + '/ui/screens/GameScreen.tsx', games);
  if (!existsSync(file)) continue;
  const source = readFileSync(file, 'utf8');
  if (source.includes('onKeyDownCapture={preventRepeatActivation}')) continue;
  let next = source;
  if (id === 'knight-tour') {
    next = next.replace(/\n {6}onKeyDownCapture=\{\(event\) => \{[^}]*\}\}/, '');
  }
  if (id === 'make-the-target') {
    const start = next.indexOf('/**\n * A held Enter or Space');
    const end = next.indexOf('export function MakeTheTargetGameScreen');
    assert(start > 0 && end > start);
    next = (next.slice(0, start) + next.slice(end))
      .replace('  type KeyboardEvent as ReactKeyboardEvent,\n', '')
      .replaceAll(' onKeyDownCapture={swallowRepeatedPress}', '');
  }
  assert(!next.includes('onKeyDownCapture='), id);
  next = next.includes("from '@/ui/useGameKeys'")
    ? next.replace(
        /(import \{ (?:isUndoKey, )?)useGameKeys \}/,
        '$1preventRepeatActivation, useGameKeys }',
      )
    : next.replace(
        'import { BannerSlot }',
        "import { preventRepeatActivation } from '@/ui/useGameKeys';\nimport { BannerSlot }",
      );
  next = next.replace(
    /className="screen game-screen[^"]*"/,
    '$& onKeyDownCapture={preventRepeatActivation}',
  );
  assert.match(next, /import \{ [^}]*preventRepeatActivation[^}]* \} from '@\/ui\/useGameKeys'/);
  assert(next.includes('onKeyDownCapture={preventRepeatActivation}'), id);
  if (!process.argv.includes('--check')) writeFileSync(file, next);
  console.log(id);
}
