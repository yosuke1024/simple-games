/** Add a local layout container around each solo hand, outside Nearby and
 * above the banner reservation. --check only checks the two entry points. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';

for (const id of ['hearts', 'gin-rummy']) {
  const styles = new URL('../../src/games/' + id + '/ui/' + id + '.css', import.meta.url);
  const original = readFileSync(styles, 'utf8');
  const landscape = original.replaceAll(
    '(min-width: 600px) and (orientation: landscape) and (max-height: 600px)',
    '(min-width: 560px) and (orientation: landscape) and (max-height: 600px)',
  );
  if (original !== landscape) {
    if (!process.argv.includes('--check')) writeFileSync(styles, landscape);
    console.log(id);
  }
  const path = fileURLToPath(
    new URL('../../src/games/' + id + '/ui/screens/GameScreen.tsx', import.meta.url),
  );
  const source = readFileSync(path, 'utf8');
  const css = "import '@/ui/cards/fan-layout.css';";
  const wrap = '<div className="sg-fan-play">';
  if (source.includes(wrap)) {
    assert(source.includes(css));
    continue;
  }
  const start = source.indexOf('<header className="game-topbar">');
  const end = source.indexOf('<BannerSlot />');
  assert(start > 0 && end > start && source.indexOf('<BannerSlot />', end + 1) === -1);
  const next =
    source.slice(0, start) +
    wrap +
    '\n' +
    source.slice(start, end) +
    '</div>\n' +
    source.slice(end);
  if (!process.argv.includes('--check')) writeFileSync(path, css + '\n' + next);
}
