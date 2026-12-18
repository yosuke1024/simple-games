/** Transient play messages must leave both the board and its actions exposed. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '@/app/registry';

describe('in-game notices', () => {
  it('puts a game’s text notice in the top bar with a live status', () => {
    const games: string[] = [];
    for (const { id } of GAMES) {
      const path = resolve('src/games', id, 'ui/screens/GameScreen.tsx');
      if (!existsSync(path)) continue;
      const source = readFileSync(path, 'utf8');
      if (!source.includes('className="toast"')) continue;
      games.push(id);
      const header = source.match(
        /<header className="game-topbar game-notice-bar">([\s\S]*?)<\/header>/,
      )?.[1];
      expect(header, id).toMatch(
        /<IconBack \/>[\s\S]*?className="toast" role="status"[\s\S]*?<IconRetry \/>/,
      );
      expect(source.split('className="toast"'), id).toHaveLength(2);
    }
    expect(games).toEqual(
      expect.arrayContaining(['kakuro', 'minesweeper', 'number-match', 'sudoku', 'solitaire']),
    );
  });
});
