/** These four short drills share a play column, an optional answer panel
 * in the flow, and one press per deliberate key activation. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
const games = {
  'quick-math': 'qmath',
  'schulte-table': 'schulte',
  'number-recall': 'recall',
  'echo-pads': 'ep',
};
const check = process.argv.includes('--check');
for (const [game, prefix] of Object.entries(games)) {
  const folder = new URL('../../src/games/' + game + '/ui/', import.meta.url);
  const path = new URL('screens/GameScreen.tsx', folder);
  const screen = readFileSync(path, 'utf8');
  if (screen.includes('sg-drill-screen')) {
    // Keep the repeat guard on the screen, including a question or result
    // opened by the same press. Preserve the shared game-content inert tag.
    const guard = 'onKeyDownCapture={preventRepeatActivation}';
    if (screen.includes('className="game-content"\n        ' + guard)) {
      const moved = screen
        .replace('        ' + guard + '\n', '')
        .replace(/(className="screen game-screen sg-drill-screen [\w-]+")>/, '$1 ' + guard + '>');
      assert(moved.includes(guard));
      if (!check) writeFileSync(path, moved);
    }
    continue;
  }
  const missed = prefix === 'ep' || prefix === 'recall';
  let next = screen
    .replace('import { BannerSlot }', "import '@/ui/boards/drill.css';\nimport { BannerSlot }")
    .replace('useCallback, type KeyboardEvent as ReactKeyboardEvent', 'useCallback')
    .replace(
      /\/\*\*\n \* A held Enter or Space[\s\S]*?function swallowRepeatedPress[\s\S]*?\n\}\n\n/,
      '',
    )
    .replace(' onKeyDownCapture={swallowRepeatedPress}', '')
    .replace(
      /className="screen game-screen(?: ep-screen)?"/,
      'className="screen game-screen sg-drill-screen ' +
        prefix +
        '-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace(
      'className="game-content"',
      'className="game-content"' + (missed ? ' data-missed={missed ? "" : undefined}' : ''),
    )
    .replace(/\n\s+<BannerSlot \/>\n {6}<\/div>/, '\n      </div>\n      <BannerSlot />');
  next = next.includes("from '@/ui/useGameKeys'")
    ? next.replace('import { useGameKeys }', 'import { preventRepeatActivation, useGameKeys }')
    : next.replace(
        'import { BannerSlot }',
        "import { preventRepeatActivation } from '@/ui/useGameKeys';\nimport { BannerSlot }",
      );
  if (prefix === 'recall' || prefix === 'schulte') {
    const name = prefix === 'recall' ? 'Recall' : 'Schulte';
    next = next
      .replace('className="' + prefix + '-body"', 'className="sg-drill-body ' + prefix + '-body"')
      .replace('<' + name + 'Board session=', '<' + name + 'Board key={session.seed} session=');
    const path = new URL('components/' + name + 'Board.tsx', folder);
    const board = readFileSync(path, 'utf8')
      .replace(
        'import { useSettings }',
        "import { useCellKeys } from '@/ui/boards/useCellKeys';\nimport { useSettings }",
      )
      .replace(
        ' = session;\n',
        ' = session;\n  const keys = useCellKeys(size);\n' +
          (name === 'Recall' ? '  const first = layout.findIndex(value=>value!==EMPTY);\n' : ''),
      )
      .replace(
        'className="' + prefix + '-board"',
        'className="' + prefix + '-board sg-drill-grid"\n      {...keys}',
      )
      .replace('role="presentation"', 'role="presentation"\n              data-cell-gap=""')
      .replace(
        'type="button"',
        'type="button"\n            tabIndex={index === ' +
          (name === 'Recall' ? 'first' : '0') +
          ' ? 0 : -1}',
      );
    assert(
      board.includes('sg-drill-grid') &&
        board.includes('useCellKeys(size)') &&
        board.includes('tabIndex'),
    );
    if (!check) writeFileSync(path, board);
    const cssPath = new URL(game + '.css', folder);
    const css = readFileSync(cssPath, 'utf8')
      .split('/* ---------- wide viewports')[0]
      .replace('  width: min(100%, 420px, 52vh);\n', '');
    if (!check) writeFileSync(cssPath, css);
  }
  assert(
    next.includes('sg-drill-screen') &&
      !next.includes('swallowRepeatedPress') &&
      !next.includes('        <BannerSlot />'),
  );
  assert.match(next, /import \{ .*preventRepeatActivation.* \} from '@\/ui\/useGameKeys'/);
  if (!check) writeFileSync(path, next);
  console.log(game);
}
