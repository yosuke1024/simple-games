/**
 * Keep each title's geometry and interaction, use a single minimum-aware
 * play area on native and web. The Quick Rules figures keep their own sizes.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, p, limit, medium, wide] of [
  ['binary-balance', 'bn', 46, 52, 56],
  ['takuzu', 'takuzu', 44, 50, 54],
  ['number-path', 'np', 60, 68, 76],
  ['box-regions', 'br', 48, 54, 60],
  ['shape-regions', 'sr', 48, 54, 60],
  ['bridges', 'bg', 72],
  ['crown-grid', 'cg'],
  ['nonogram', 'nono'],
]) {
  const base = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const file = new URL(id + '.css', base);
  const screen = new URL('screens/GameScreen.tsx', base);
  let css = readFileSync(file, 'utf8');
  let source = readFileSync(screen, 'utf8');
  if (source.includes('sg-logic-screen')) {
    assert(css.includes('var(--logic-cell)'));
    continue;
  }
  const islands = p === 'bg';
  const binary = p === 'bn' || p === 'takuzu';
  const name = p + '-board';
  const hint = islands
    ? '.bg-island-hint, .bg-island-wrong'
    : '.' +
      p +
      '-cell-hint' +
      (binary || p === 'cg'
        ? ', .' + p + '-cell-hint-broken'
        : p === 'np'
          ? ''
          : p === 'nono'
            ? ', .nono-cell-broken'
            : ', .' + p + '-cell-wrong');
  source = source
    .replace(
      /import \{ (isUndoKey, )?useGameKeys \}/,
      "import '@/ui/boards/logic-board.css';\nimport { useBoardReveal } from '@/ui/useBoardReveal';\nimport { $1preventRepeatActivation, useGameKeys }",
    )
    .replace(
      '  const [hint, setHint] = useState<Hint | null>(null);',
      "$&\n  const area = useBoardReveal(hint, '" + hint + "');",
    )
    .replace(
      /className="screen game-screen( cg-screen)?"/,
      'className="screen game-screen$1 sg-logic-screen" onKeyDownCapture={preventRepeatActivation}',
    )
    .replace(
      'className="' + name + '-scroll"',
      'className="' + name + '-scroll sg-logic-area" ref={area}',
    );
  if (p === 'cg') {
    const intro = css.indexOf('.cg-board-scroll {');
    const tail = css.indexOf('/* Leave the tutorial');
    assert(intro > 0 && tail > intro);
    css =
      css.slice(0, intro).replace('  --cg-controls: 98px;\n', '') +
      '.cg-board-scroll {\n  --logic-extra: calc(var(--cg-notice) - 64px);\n  --logic-extra-short: calc(var(--cg-notice) - 56px);\n}\n\n' +
      '.cg-board-scroll .cg-board {\n  --logic-edge: 4px;\n  --logic-cols: var(--cg-size);\n  --logic-rows: var(--cg-size);\n  --logic-floor: 28px;\n  --logic-limit: var(--cg-max-cell);\n  --cg-cell: var(--logic-cell);\n}\n\n' +
      css.slice(tail);
  } else if (p === 'nono') {
    const intro = css.indexOf('.nono-board-scroll {');
    const tail = css.indexOf('/*\n  The clue bands');
    const wideAt = css.indexOf('/* ---------- wide viewports');
    assert(intro > 0 && tail > intro && wideAt > tail);
    css =
      (css.slice(0, intro) + css.slice(tail, wideAt))
        .trimEnd()
        .replace(
          / {2}--nono-cell: clamp\([^;]+;/,
          '  --logic-edge: calc((var(--nono-size) + 1) * var(--nono-gap));\n  --logic-cols: calc(var(--nono-size) + 2.6);\n  --logic-rows: var(--logic-cols);\n  --logic-floor: 18px;\n  --logic-limit: 40px;\n  --nono-cell: var(--logic-cell);',
        ) +
      '\n\n@media (min-width: 600px) {\n  .nono-board {\n    --logic-limit: 44px;\n  }\n}\n\n@media (min-width: 900px) and (orientation: landscape) {\n  .nono-board {\n    --logic-limit: 48px;\n  }\n}\n';
  } else if (islands) {
    source = source.replace(
      /( {10}\{\/\* The one line[^]*? {10}<\/p>)\n {8}<\/div>/,
      (_, note) =>
        '        </div>\n' +
        note
          .replace(/^ {2}/gm, '')
          .replace('className="bg-note"', 'className="bg-note sg-logic-note"'),
    );
    const prefix = css.indexOf('.bg-board-scroll {');
    const end = css.indexOf('  position: relative;', prefix);
    assert(prefix > 0 && end > prefix);
    css =
      css.slice(0, prefix) +
      '.bg-board-scroll {\n  /* Reserve two lines below the islands for the hint or connectivity note. */\n  --logic-extra: 34px;\n  --logic-extra-short: 28px;\n}\n\n' +
      '@media (max-height: 700px) {\n  .bg-board-scroll.sg-logic-area {\n    padding-block: 5px 6px;\n  }\n}\n\n' +
      '/* There is 0.2 cell of space outside the field on every side. */\n.bg-board {\n' +
      '  --logic-cols: calc(var(--bg-cols) + 0.4);\n  --logic-rows: calc(var(--bg-rows) + 0.4);\n' +
      '  --logic-edge: 2px;\n  --logic-floor: 28px;\n  --logic-limit: 72px;\n  --bg-cell: var(--logic-cell);\n' +
      css.slice(end);
    css = css
      .replace(/@supports \(height: 100svh\)[^]*?\n\}\n\n/, '')
      .replace('  flex-shrink: 0;\n', '')
      .replace('  margin: 4px 0 0;\n  padding: 0 4px;', '  margin: 0 auto;\n  padding: 0 10px;')
      .replace('  box-sizing: content-box;', '  box-sizing: border-box;');
    assert(source.includes('bg-note sg-logic-note'));
  } else {
    const wideOffset = css.indexOf('/* ---------- wide viewports');
    assert(wideOffset > 0);
    const areaStart = css.indexOf('.' + name + '-scroll {');
    const areaEnd = css.indexOf('\n}\n\n', areaStart);
    assert(areaStart > 0 && areaEnd > areaStart);
    css = css.slice(0, areaStart) + css.slice(areaEnd + 4, wideOffset);
    if (p === 'bn')
      css = css.replace(
        '  [data-game=',
        '  .bn-board-scroll {\n    --logic-extra: 24px;\n  }\n  [data-game=',
      );
    const dims = binary
      ? '  --logic-cols: var(--' +
        p +
        '-size);\n  --logic-rows: var(--' +
        p +
        '-size);\n  --logic-floor: 24px;\n' +
        '  --logic-edge: calc(2 * var(--' +
        p +
        '-pad) + 2px + (var(--' +
        p +
        '-size) - 1) * var(--' +
        p +
        '-gap));\n'
      : '  --logic-cols: var(--' + p + '-cols);\n  --logic-rows: var(--' + p + '-rows);\n';
    css = css
      .replace(
        / {2}--[a-z]+-cell: clamp\([^;]+;/,
        dims + '  --logic-limit: ' + limit + 'px;\n  --' + p + '-cell: var(--logic-cell);',
      )
      .replace(
        'The cell is whatever is left of the viewport',
        'The width budget is what is left of the viewport',
      );
    if (!binary)
      css = css.replace(
        '--' + p + '-pad: 4px;',
        '--' +
          p +
          '-pad: var(--logic-pad, 4px);\n  --logic-edge: calc(2px + 2 * var(--' +
          p +
          '-pad));',
      );
    css =
      css.trimEnd() +
      '\n\n@media (min-width: 600px) {\n  .' +
      name +
      ' {\n    --logic-limit: ' +
      medium +
      'px;\n  }\n}\n\n' +
      '@media (min-width: 900px) and (orientation: landscape) {\n  .' +
      name +
      ' {\n    --logic-limit: ' +
      wide +
      'px;\n  }\n}\n';
  }
  assert(css.includes('var(--logic-cell)') && !css.includes('100svh'));
  assert(
    source.includes('ref={area}') &&
      source.includes('useBoardReveal(hint,') &&
      source.includes('sg-logic-screen'),
  );
  if (!process.argv.includes('--check')) {
    writeFileSync(file, css);
    writeFileSync(screen, source);
  }
  console.log(id);
}
