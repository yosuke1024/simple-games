import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const games = join(dirname(fileURLToPath(import.meta.url)), '../games');
const ui = (id: string, path: string) => readFileSync(join(games, id, 'ui', path + '.tsx'), 'utf8');
const runs = {
  'bunny-hop': 'BunnyBoard',
  'brick-breaker': 'BrickBoard',
  'bubble-pop': 'BubbleBoard',
  'sky-fighter': 'SkyBoard',
  overtake: 'OvertakeStage',
};

it.each([...Object.keys(runs), 'bounce-up', 'invaders', 'snake', 'paddle-rally'])(
  '%s keeps controls with the board and the banner outside',
  (id) => {
    const screen = ui(id, 'screens/GameScreen');
    expect(screen).toContain("import '@/ui/boards/arcade.css'");
    expect(screen).toContain('game-screen sg-arcade');
    expect(screen).toContain('onKeyDownCapture={preventRepeatActivation}');
    expect(screen).toMatch(/<\/div>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<BannerSlot \/>/);
    expect(screen).not.toMatch(/<BannerSlot \/>\s*<\/div>/);
    if (id === 'paddle-rally' || id === 'invaders') expect(screen).toContain('useHeldDirection(');
  },
);

it.each(Object.entries(runs))(
  '%s constructs a single simulation for each attempt',
  (id, component) => {
    const source = ui(id, 'components/' + component);
    expect(source).toMatch(/useRunRef(?:<[^>]+>)?\(\(\) => create/);
    if (id === 'overtake') return;
    expect(ui(id, 'screens/GameScreen')).toContain('enabled={!settled}');
    expect(source).toContain('createBoardFrames(');
    if (id !== 'bunny-hop') expect(source).toContain('useBoardDrag(');
  },
);
