/** Both block games have the same movable controls and a captured drag.
 * Keep the event target inside the original game, with the ad strip outside. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
for (const id of ['block-puzzle', 'unblock-puzzle']) {
  const file = new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url);
  const screen = readFileSync(file, 'utf8');
  if (screen.includes('sg-tray-screen')) continue;
  const next = screen
    .replace(/^ {2}type KeyboardEvent as ReactKeyboardEvent,\n/m, '')
    .replace(
      /\/\*\*\n \* A held Enter or Space[\s\S]*?function swallowRepeatedPress[\s\S]*?\n\}\n\n/,
      '',
    )
    .replace(' onKeyDownCapture={swallowRepeatedPress}', '')
    .replace(
      'import { isUndoKey, useGameKeys }',
      "import '@/ui/boards/tray.css';\nimport { isUndoKey, preventRepeatActivation, useGameKeys }",
    )
    .replace(
      /className="screen game-screen(?: ub-screen)?"/,
      'className="screen game-screen sg-tray-screen ' +
        (id === 'block-puzzle' ? 'bp' : 'ub') +
        '-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace(/\n\s+<BannerSlot \/>\n {6}<\/div>/, '\n      </div>\n      <BannerSlot />');
  assert(
    next.includes('sg-tray-screen') &&
      !next.includes('swallowRepeatedPress') &&
      !next.includes('        <BannerSlot />'),
  );
  if (!process.argv.includes('--check')) writeFileSync(file, next);
  console.log(id);
}
