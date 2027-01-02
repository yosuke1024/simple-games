import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isNearbyGameId } from '../app/nearbyGameIds';
import { GAME_CATEGORIES, GAMES } from '../app/registry';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const games = GAMES.filter((game) => !game.channel);
const ios = games.filter((game) => game.unavailableOn !== 'ios');
const nearby = (game: (typeof games)[number]) => isNearbyGameId(game.id);

for (const file of ['README.md', 'README.ja.md']) {
  describe(file, () => {
    const markdown = readFileSync(resolve(root, file), 'utf8');

    it('lists released games by category and highlights Nearby titles', () => {
      const rows = [...markdown.matchAll(/^- [^\n]+? — (.+)$/gm)].map((match) => match[1]);
      expect(rows).toEqual(
        GAME_CATEGORIES.map(({ id }) =>
          games
            .filter((game) => game.category === id)
            .map((game) => (nearby(game) ? `**${game.title}**` : game.title))
            .join(' · '),
        ),
      );
    });

    it('reports the mobile totals, including platform exclusions', () => {
      const rows = [...markdown.matchAll(/^\| *(Android|iOS) *\| *(\d+) *\| *(\d+) *\|$/gm)];
      expect(rows.map(([, name, all, local]) => [name, Number(all), Number(local)])).toEqual([
        ['Android', games.length, games.filter(nearby).length],
        ['iOS', ios.length, ios.filter(nearby).length],
      ]);
    });

    it('links to the other language and existing local files', () => {
      const other = file === 'README.md' ? 'README.ja.md' : 'README.md';
      expect(markdown).toContain(`](${other})`);
      for (const [, target] of markdown.matchAll(/\]\(([^)]+)\)/g)) {
        if (!target) throw new Error('Missing Markdown link target');
        if (/^https?:\/\//.test(target)) continue;
        const path = target.replace(/#.*$/, '');
        if (path) expect(existsSync(resolve(root, path)), target).toBe(true);
      }
    });
  });
}
