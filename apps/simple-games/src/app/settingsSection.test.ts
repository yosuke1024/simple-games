import { afterEach, expect, it, vi } from 'vitest';
import { GAMES } from './registry';

// The browser remembers the failed primary import. The retry entry has
// a separate identity but renders the same settings component.
vi.mock('../games/sudoku/ui/SudokuSettingsSection', () => {
  throw new Error('ordinary settings entry unavailable');
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it('can recover an unavailable settings entry only after an explicit online Web retry', async () => {
  const load = GAMES.find(({ id }) => id === 'sudoku')!.loadSettingsSection!;
  vi.stubEnv('MODE', 'production');
  await expect(load(true)).rejects.toBeDefined();
  vi.stubEnv('MODE', 'web');
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  await expect(load(true)).rejects.toBeDefined();
  online.mockReturnValue(true);
  await expect(load()).rejects.toBeDefined();
  const recovered = await load(true);
  expect(recovered.default).toBeTypeOf('function');
  online.mockReturnValue(false);
  expect((await load()).default).toBe(recovered.default);
});
