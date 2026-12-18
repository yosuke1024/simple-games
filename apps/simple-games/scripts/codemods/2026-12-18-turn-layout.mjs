/**
 * These solo boards have the same controls and banner placement. Keep
 * the room's markup, existing Tab order, and each game's own cell sizing.
 * The extra board container owns scrolling only on low, wide windows.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

const games = [
  ['chess', 'ch', 'ChessBoard'],
  ['nested-tic-tac-toe', 'nt', 'NestedBoard'],
  ['reversi', 'rv', 'ReversiBoard', 240, 420, 500, 560],
  ['connect-four', 'c4', 'ConnectFourBoard', 252, 420, 500, 560],
  ['gomoku', 'gm', 'GomokuBoard', 288, 420, 520, 600],
  ['dots-and-boxes', 'db', 'DotsAndBoxesBoard', 204, 360, 460, 520],
  ['checkers', 'ck', 'CheckersBoard', 228, 420, 500, 560],
  ['mancala', 'mc', 'MancalaBoard', 290, 460, 560, 620],
];

for (const [id, prefix, board, minimum, compact, medium, wide] of games) {
  const directory = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const game = new URL('screens/GameScreen.tsx', directory);
  const css = new URL(id + '.css', directory);
  const screen = readFileSync(game, 'utf8');
  if (screen.includes('sg-turn-screen')) continue;
  const start = screen.indexOf('          <' + board + '\n');
  const end = screen.indexOf('          />', start) + '          />'.length;
  assert(start > 0 && end > start && !screen.slice(start, end).includes('<p'));
  const jsx = (
    screen.slice(0, start) +
    '          <div className="sg-turn-stage">\n' +
    screen.slice(start, end).replace(/^/gm, '  ') +
    '\n          </div>' +
    screen.slice(end)
  )
    .replace(
      'import { isUndoKey, useGameKeys }',
      "import '@/ui/boards/turn-board.css';\nimport { isUndoKey, preventRepeatActivation, useGameKeys }",
    )
    .replace(
      'className="screen game-screen"',
      'className="screen game-screen sg-turn-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace('className="' + prefix + '-body"', 'className="' + prefix + '-body sg-turn-body"');
  for (const term of [
    'sg-turn-body',
    'onKeyDownCapture={preventRepeatActivation}',
    'turn-board.css',
  ])
    assert(jsx.includes(term));
  let style = readFileSync(css, 'utf8');
  const base = '.' + prefix + '-body {';
  if (minimum) {
    const old = style.indexOf("/* ---------- the app's banner strip");
    if (old > 0) {
      assert(style.slice(old).includes('--sg-app-banner-reserve'));
      style = style.slice(0, old).trimEnd() + '\n';
    }
    style = style.replace(
      base,
      base +
        '\n  --turn-min: ' +
        minimum +
        'px;\n  --turn-cap: ' +
        compact +
        'px;' +
        (prefix === 'c4'
          ? '\n  --turn-ratio: calc(7 / 6);'
          : prefix === 'mc'
            ? '\n  --turn-ratio: 3;'
            : ''),
    );
    for (const [condition, cap] of [
      ['min-width: 600px', medium],
      ['min-width: 900px) and (orientation: landscape', wide],
    ]) {
      const media = '@media (' + condition + ') {';
      assert(style.includes(media));
      style = style.replace(media, media + '\n  ' + base + '\n    --turn-cap: ' + cap + 'px;\n  }');
    }
  } else {
    const short = style.indexOf('@media (max-height: 700px)');
    const next = style.indexOf('@media (min-width: 600px)', short);
    const center = style.indexOf('/* Centre against the stable budget.');
    const label = style.indexOf('/* Fixed height, whatever');
    assert(short > 0 && next > short && center > next && label > center);
    style = (style.slice(0, short) + style.slice(next, center) + style.slice(label))
      .replace(
        base,
        base +
          '\n  --turn-min: var(--' +
          prefix +
          '-floor);\n  --turn-cap: var(--' +
          prefix +
          '-ceiling);',
      )
      .replace(
        / {3}The solo shell[\s\S]*? \*\//,
        '   Solo sizing lives in turn-board.css. The room keeps its original\n   64px allowance and the same minimum and maximum cell sizes. */',
      );
  }
  assert(style.includes('--turn-min:') && style.includes('--turn-cap:'));
  if (!process.argv.includes('--check')) {
    writeFileSync(game, jsx);
    writeFileSync(css, style);
  }
  console.log(id);
}
