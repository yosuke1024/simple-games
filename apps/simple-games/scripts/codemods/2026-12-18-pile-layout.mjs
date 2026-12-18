/** Keep the top slots and piles in one measured table. The game controls
 * move as siblings and the ad reserves its own full-width row. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, prefix] of Object.entries({
  solitaire: 'sol',
  'spider-solitaire': 'sp',
  freecell: 'fc',
})) {
  const file = new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url);
  const source = readFileSync(file, 'utf8');
  if (source.includes('sg-pile-screen')) continue;
  let next = source
    .replace('import { BannerSlot }', "import '@/ui/cards/pile-layout.css';\nimport { BannerSlot }")
    .replace(
      'import { isUndoKey, useGameKeys }',
      'import { isUndoKey, preventRepeatActivation, useGameKeys }',
    )
    .replace(
      'className="screen game-screen"',
      'className="screen game-screen sg-pile-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace('className="' + prefix + '-body"', 'className="' + prefix + '-body sg-pile-felt"')
    .replace(
      'className="' + prefix + '-status"',
      'className="' + prefix + '-status sg-pile-status"',
    )
    .replace(
      'className="' + prefix + '-finish"',
      'className="' + prefix + '-finish sg-pile-finish"',
    )
    .replace(/\n\s+<BannerSlot \/>\n {6}<\/div>/, '\n      </div>\n      <BannerSlot />');
  for (const token of [
    'sg-pile-screen',
    'sg-pile-felt',
    'sg-pile-status',
    'pile-layout.css',
    'preventRepeatActivation,',
    '\n      <BannerSlot />',
  ]) {
    assert(next.includes(token), id + ': ' + token);
  }
  if (prefix !== 'sp') assert(next.includes('sg-pile-finish'));
  if (prefix !== 'fc') {
    next = next
      .replace(
        "import '@/ui/cards/pile-layout.css';",
        "import '@/ui/cards/pile-layout.css';\nimport { usePileHint } from '@/ui/cards/usePileKeys';",
      )
      .replace(
        'const [hint, setHint] = useState<HintMarks | null>(null);',
        "$&\n  const felt = usePileHint(hint, '." + prefix + "-hinted');",
      )
      .replace('sg-pile-felt">', 'sg-pile-felt" ref={felt}>');
    assert(next.includes('const felt = usePileHint') && next.includes('ref={felt}'));
  }
  if (!process.argv.includes('--check')) writeFileSync(file, next);
  console.log(id);
}
