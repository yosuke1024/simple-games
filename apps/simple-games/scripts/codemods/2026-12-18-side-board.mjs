/** Put the ad after the two-column play area, leave the CPU and Nearby
 * surfaces intact and keep any scrolling inside the play area. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const screens = {
  'chain-territory': ['ct', '<div className="ct-board-wrap">', '<p className="ct-status"'],
  'frost-route': ['fr', '<div\n            className="fr-board"', '<p className="fr-status"'],
  ludo: ['ld', '<LudoBoard', '<div className="ld-tray">'],
  nim: ['nim'],
  'ridge-cannons': ['rc'],
  dominoes: ['dm', '<DominoesLine', '<p className="dm-status-line"'],
  'river-cargo': ['rg'],
  'fleet-search': ['fs', '<Board', '{setup ? (\n            <>'],
  'three-peaks': ['tp', '<div className="tp-playfield">', '<div className="tp-piles">'],
  scopa: ['sc', '<TableArea', '{/* One line, always present'],
};
for (const [id, [prefix, start, end]] of Object.entries(screens)) {
  const file = new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url);
  const source = readFileSync(file, 'utf8');
  if (source.includes('sg-side-screen')) continue;
  let next = source
    .replace('import { BannerSlot }', "import '@/ui/boards/side-board.css';\nimport { BannerSlot }")
    .replace(/\n {6}onKeyDownCapture=\{\(event\) => \{[\s\S]*?\n {6}\}\}/, '')
    .replace(
      /className="screen game-screen(?: [\w-]+)?"/,
      'className="screen game-screen sg-side-screen ' +
        prefix +
        '-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace(/\n\s+<BannerSlot \/>\n {6}<\/div>/, '\n      </div>\n      <BannerSlot />');
  next = next.includes("from '@/ui/useGameKeys'")
    ? next
        .replace('import { useGameKeys }', 'import { preventRepeatActivation, useGameKeys }')
        .replace(
          'import { isUndoKey, useGameKeys }',
          'import { isUndoKey, preventRepeatActivation, useGameKeys }',
        )
    : next.replace(
        'import { BannerSlot }',
        "import { preventRepeatActivation } from '@/ui/useGameKeys';\nimport { BannerSlot }",
      );
  if (start) {
    const a = next.indexOf(start),
      b = next.indexOf(end, a);
    assert(a > 0 && b > a);
    next =
      next.slice(0, a) +
      '<div className="sg-side-stage">\n' +
      next.slice(a, b).trim() +
      '\n</div>\n' +
      next.slice(b);
  }
  assert(next.includes('sg-side-screen') && !next.includes('        <BannerSlot />'));
  assert.match(next, /import \{ .*preventRepeatActivation.* \} from '@\/ui\/useGameKeys'/);
  if (!process.argv.includes('--check')) writeFileSync(file, next);
  console.log(id);
}
