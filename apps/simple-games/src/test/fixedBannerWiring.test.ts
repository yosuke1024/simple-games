import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { GAMES } from '@/app/registry';

// A native ad stays at the screen edge even if its JSX parent scrolls.
// Only the play area can scroll, including on a small phone with an
// online room above it. Pin this for the generator and every game.
it.each([...GAMES.map(({ id }) => id), 'new-game'])(
  '%s keeps the native slot outside the play area',
  (id) => {
    const path =
      id === 'new-game'
        ? resolve('scripts/new-game.mjs')
        : resolve('src/games', id, 'ui/screens/GameScreen.tsx');
    const screen = readFileSync(path, 'utf8');
    expect(screen.match(/<BannerSlot \/>/g)).toHaveLength(1);
    expect(screen).toMatch(
      /<div className="game-content"[\s\S]*?\n {6}<\/div>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?<BannerSlot \/>/,
    );
  },
);
