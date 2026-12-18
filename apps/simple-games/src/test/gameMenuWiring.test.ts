/** The browser and Android use the same destinations. Keep the mount,
 * tab stop and return-focus contracts for new games as well. */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '@/app/registry';

function source(id: string, screen: string) {
  const path = resolve('src/games', id, 'ui/screens', screen + '.tsx');
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

describe('travelling inside one game', () => {
  it('keeps links inside the shared menu and uses the same back button on statistics', () => {
    for (const { id } of GAMES) {
      const home = source(id, 'HomeScreen');
      const menu = home.match(/<GameHomeMenu>([\s\S]*?)<\/GameHomeMenu>/)?.[1] ?? '';
      expect(home, id).toContain('illustrated-game-home');
      expect(menu, id).toContain('className="home-links"');
      const stats = source(id, 'StatsScreen');
      if (!stats) continue;
      expect(menu, id).toContain('className="home-chip"');
      expect(stats, id).toMatch(/<GameSectionHeader onBack=\{goHome\}>\{t\('statistics'\)\}/);
      expect(stats, id).toContain('<StatsBody>');
    }
    expect(readFileSync(resolve('scripts/new-game.mjs'), 'utf8')).toContain('<GameHomeMenu>');
  });

  it('leaves one starting stop per grid and a labelled button for each locked level', () => {
    const games: string[] = [];
    for (const { id } of GAMES) {
      const picker = source(id, 'LevelSelectScreen') || source(id, 'LevelsScreen');
      if (!picker.includes('className="level-grid"')) continue;
      games.push(id);
      expect(picker, id).toContain('<GameSectionHeader onBack={goHome}>');
      expect(picker, id).toContain('useLevelList()');
      expect(picker, id).toContain('className="level-grid-scroll" ref={listRef}');
      expect(picker, id).toContain('className="level-grid" {...gridKeys}');
      expect(picker, id).toContain("t('levelLocked'");
      expect(picker, id).toContain('disabled');
      if (id === 'echo-pads') {
        expect(picker).toContain('tabIndex={index === 0 ? 0 : -1}');
        expect(picker).not.toContain('aria-current=');
      } else {
        const marker = picker.match(/level === (\w+) \? 'level-cell-current'/)?.[1];
        expect(marker, id).toBeTruthy();
        expect(picker, id).toContain('tabIndex={level === ' + marker + ' ? 0 : -1}');
        expect(picker, id).toContain(
          'aria-current={level === ' + marker + " ? 'step' : undefined}",
        );
      }
    }
    expect(games).toEqual(
      expect.arrayContaining(['sudoku', 'echo-pads', 'overtake', 'water-sort']),
    );
  });
});
