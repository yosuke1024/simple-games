/** Keep each title's actions and statistics in place. Only the identical
 * layout wrappers and the shared Back control move out of the games. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
const games = new URL('../../src/games/', import.meta.url);
const check = process.argv.includes('--check');
const fingerprint = (markup) => createHash('sha256').update(markup).digest('hex').slice(0, 12);

function wrap(src, tag, component, game) {
  const pattern = new RegExp('^( +)<div className="' + tag + '">([\\s\\S]*?)^\\1</div>', 'm');
  const match = src.match(pattern);
  assert(match, game + ' ' + tag);
  assert.equal(match[2].split('<div').length, match[2].split('</div>').length, game);
  return src.replace(pattern, '$1<' + component + '>$2$1</' + component + '>');
}

for (const game of readdirSync(games)) {
  const folder = new URL(game + '/ui/screens/', games);
  for (const name of ['HomeScreen', 'StatsScreen', 'LevelSelectScreen', 'LevelsScreen']) {
    const path = new URL(name + '.tsx', folder);
    if (!existsSync(path)) continue;
    const src = readFileSync(path, 'utf8');
    let next;
    if (name === 'HomeScreen') {
      if (src.includes('<GameHomeMenu>')) continue;
      next = wrap(src, 'home-actions', 'GameHomeMenu', game).replace(
        'import { GameHomeHeader }',
        "import { GameHomeMenu } from '@/ui/components/GameHomeMenu';\nimport { GameHomeHeader }",
      );
      assert(next.includes("from '@/ui/components/GameHomeMenu'"), game);
    } else {
      if (src.includes('<GameSectionHeader ')) continue;
      const stats = name === 'StatsScreen';
      // Three statistics headers used an un-sized spacer. Give it the same
      // footprint as Back before checking the two shared header shapes.
      const header = src.match(/<header className="screen-header">[\s\S]*?<\/header>/)?.[0];
      assert(header, game);
      assert.equal(
        fingerprint(header.replace('<span />', '<span className="icon-btn-placeholder" />')),
        stats ? '61bc199551a2' : '9758b1e0283f',
        game,
      );
      const title = stats ? 'statistics' : 'levelSelect';
      const imports =
        "import { GameSectionHeader } from '@/ui/components/GameSectionHeader';" +
        (stats ? "\nimport { StatsBody } from '@/ui/components/StatsBody';" : '');
      next = src
        .replace(
          header,
          "<GameSectionHeader onBack={goHome}>{t('" + title + "')}</GameSectionHeader>",
        )
        .replace("import { IconBack } from '@/ui/components/icons';", imports)
        .replace('import { IconBack, IconCheck }', imports + '\nimport { IconCheck }');
      if (stats) next = wrap(next, 'stats-body', 'StatsBody', game);
      assert(next.includes("from '@/ui/components/GameSectionHeader'"), game);
      assert(!next.includes('IconBack'), game);
    }
    if (check) throw new Error('Missing menu wiring in ' + path.pathname);
    writeFileSync(path, next);
  }
}
