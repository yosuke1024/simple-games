/**
 * Capacitor delivers Back to every listener. A game must keep exactly one
 * owner, including on the transition between its home and the board (#120).
 * The native subscription and teardown are identical across all games.
 * The answer belongs to the game. In particular some running arcade games
 * pause on the first Back rather than leaving the board.
 *
 * Check every game on disk, including future ones. The behavioural companions
 * are tutorialBackWiring, useHardwareBackExit and the games' own Back tests.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GAMES } from '../app/registry';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const games = join(src, 'games');
const ids = GAMES.map((game) => game.id);
const registration = /addListener\(\s*['"]backButton['"]/g;

describe('the hardware Back button has exactly one owner per game (issue #120)', () => {
  it('is looking at the collection the registry ships', () => {
    const folders = readdirSync(games, { withFileTypes: true })
      .filter((dir) => dir.isDirectory())
      .map((dir) => dir.name);
    expect(folders.sort()).toEqual([...ids].sort());
    expect(ids.length).toBeGreaterThan(0);
  });

  it('shares one native-guarded registration and removes the handle it acquired', () => {
    const hook = readFileSync(join(src, 'ui/useHardwareBackExit.ts'), 'utf8');
    expect(hook.match(registration)).toHaveLength(1);
    expect(hook).toMatch(
      /useEffect\(\(\) => \{\s*if \(!active \|\| !Capacitor\.isNativePlatform\(\)\) return;\s*let listening = true;\s*const handle = CapacitorApp\.addListener\('backButton'/,
    );
    expect(hook).toContain('if (listening && !dismissActiveDialog()) current.current()');
    expect(hook).toMatch(
      /return \(\) => \{\s*listening = false;\s*void handle\.then\(\(h\) => h\.remove\(\)\)/,
    );
  });

  it.each(ids)('%s registers the shared listener exactly once and no second one', (id) => {
    const context = readFileSync(join(games, id, 'state/GameContext.tsx'), 'utf8');
    expect(context).toMatch(/import \{ useHardwareBackExit \} from '[^']*ui\/useHardwareBackExit'/);
    expect(context.match(/useHardwareBackExit\(/g)).toHaveLength(1);
    expect(context.match(registration)).toBeNull();
  });

  it.each(ids)('%s answers home before leaving other screens', (id) => {
    const context = readFileSync(join(games, id, 'state/GameContext.tsx'), 'utf8');
    expect(context).toMatch(
      /useHardwareBackExit\(\(\) => \{\s*if \(screen === 'home'\) \{\s*exitToCollection\(\);\s*\} else \{/,
    );
  });
});
