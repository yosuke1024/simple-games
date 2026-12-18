/** Keep the banner outside each game's scroll area. Short windows can
 * put controls alongside the board without moving any input handlers. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';

for (const [id, prefix] of Object.entries({
  'brick-breaker': 'bb',
  'sky-fighter': 'sf',
  'bubble-pop': 'bu',
  'bounce-up': 'bo',
  'bunny-hop': 'bh',
  overtake: 'ot',
  invaders: 'iv',
  snake: 'sn',
  'paddle-rally': 'pr',
})) {
  const dir = new URL('../../src/games/' + id + '/ui/', import.meta.url);
  const path = new URL('screens/GameScreen.tsx', dir);
  const sheet = new URL(id + '.css', dir);
  const source = readFileSync(path, 'utf8');
  if (source.includes('sg-arcade')) continue;
  const boardClass = ['bb', 'sf', 'bu', 'bh'].includes(prefix) ? ' ' + prefix + '-screen' : '';
  const short = prefix === 'bh' ? '' : ' sg-arcade-side';
  let next = source
    .replace('screen game-screen', 'screen game-screen sg-arcade' + short + boardClass)
    .replace(
      /^import /m,
      "import '@/ui/boards/arcade.css';\nimport { preventRepeatActivation } from '@/ui/useGameKeys';\nimport ",
    )
    .replace(
      /(className=(?:"screen game-screen sg-arcade[^"]+"|\{[^\n]*?ot-buttons[^\n]*?\x60\}))/,
      '$1 onKeyDownCapture={preventRepeatActivation}',
    )
    .replace(/\n\s+<BannerSlot \/>\n {6}<\/div>/, '\n      </div>\n      <BannerSlot />');
  if (source.includes('import { useGameKeys }'))
    next = next
      .replace("import { preventRepeatActivation } from '@/ui/useGameKeys';\n", '')
      .replace('import { useGameKeys }', 'import { preventRepeatActivation, useGameKeys }');
  assert(
    next.includes('onKeyDownCapture=') &&
      next.includes('      <BannerSlot />') &&
      !next.includes('        <BannerSlot />'),
  );
  let css = readFileSync(sheet, 'utf8');
  // Replace separate vh/svh and banner formulas for the four 9:16 games.
  if (['bb', 'sf'].includes(prefix)) {
    const a = css.indexOf('/* The canvas is 9:16');
    const b = css.indexOf('/* Wide viewports');
    const c = css.indexOf(prefix === 'sf' ? '/* The run’s score' : '/* Quick Rules figures', a);
    const d = c < 0 ? css.indexOf('/* The run', a) : c;
    assert(a > 0 && d > a && b > d);
    css = css.slice(0, a) + css.slice(d, b).trimEnd() + '\n';
  }
  if (['ot', 'bo'].includes(prefix)) {
    const from = css.indexOf("/* ---------- the board's size");
    const end = css.indexOf('.' + prefix + '-canvas {');
    assert(from > 0 && end > from);
    css = css.slice(0, from) + css.slice(end);
  }
  if (!process.argv.includes('--check')) {
    writeFileSync(path, next);
    writeFileSync(sheet, css);
  }
  console.log(id);
}
