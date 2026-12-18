/** Every game opens its result with the score in view. Game-specific guards, ads
 * and the actual outcome remain with the game. Include intermediate hands. */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAMES } from '@/app/registry';

describe('result cards', () => {
  it.each(GAMES)('$id opens with the outcome visible after the reveal', ({ id }) => {
    const components = resolve('src/games', id, 'ui/components');
    const files = readdirSync(components).filter((file) => file.endsWith('ResultOverlay.tsx'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(resolve(components, file), 'utf8');
      expect(source).toContain('useResultReveal(');
      expect(source).toContain("from '@/ui/useResultFocus'");
      const count = source.match(/ref=\{resultCard\}/g)?.length;
      expect(count).toBeGreaterThan(0);
      expect(source.match(/overlay-result/g)?.length).toBe(count);
      expect(source).not.toMatch(/<button[^>]*\bautoFocus\b/);
    }
  });
});
