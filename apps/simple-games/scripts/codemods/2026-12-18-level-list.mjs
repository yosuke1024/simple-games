/** Add list navigation only. Each game still decides which levels are
 * unlocked, what a record means, and whether starting asks for confirmation. */
import assert from 'node:assert/strict';
import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { URL } from 'node:url';
const games = new URL('../../src/games/', import.meta.url);
const check = process.argv.includes('--check');
for (const game of readdirSync(games)) {
  for (const name of ['LevelSelectScreen', 'LevelsScreen']) {
    const path = new URL(game + '/ui/screens/' + name + '.tsx', games);
    if (!existsSync(path)) continue;
    const src = readFileSync(path, 'utf8');
    if (!src.includes('className="level-grid-scroll"') || src.includes('useLevelList()')) continue;
    const tiered = game === 'echo-pads';
    const mark = src.match(/level === (highest|current) \? 'level-cell-current'/)?.[1];
    assert(tiered || mark, game);
    let next = src
      .replace(
        'import { useSettings }',
        "import { useLevelList } from '@/ui/useLevelList';\nimport { useSettings }",
      )
      .replace(
        'const { t } = useSettings();',
        'const { t } = useSettings();\n  const { listRef, gridKeys } = useLevelList();',
      )
      .replace(
        '<div className="level-grid-scroll">',
        '<div className="level-grid-scroll" ref={listRef}>',
      )
      .replace('<div className="level-grid">', '<div className="level-grid" {...gridKeys}>');
    if (tiered) {
      next = next
        .replace('.map((spec) => {', '.map((spec, index) => {')
        .replace(
          'className="level-cell"',
          'className="level-cell"\n                    tabIndex={index === 0 ? 0 : -1}',
        );
    } else {
      next = next.replace(
        /(className=\{[^\n]*level-cell-current[^\n]*\})\n/,
        '$1\n          tabIndex={level === ' +
          mark +
          ' ? 0 : -1}\n          aria-current={level === ' +
          mark +
          " ? 'step' : undefined}\n",
      );
    }
    for (const required of [
      "from '@/ui/useLevelList'",
      'useLevelList()',
      'ref={listRef}',
      '{...gridKeys}',
      'tabIndex={',
    ]) {
      assert(next.includes(required), game + ' ' + required);
    }
    if (check) throw new Error('Missing level navigation in ' + game);
    writeFileSync(path, next);
  }
}
