import { beforeEach, describe, expect, it, vi } from 'vitest';
const native = vi.hoisted(() => ({
  enabled: true,
  setLandscapeAllowed: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => native.enabled },
  registerPlugin: () => ({ setLandscapeAllowed: native.setLandscapeAllowed }),
}));
import { applyGameOrientation, supportsLandscape } from './gameOrientation';

beforeEach(() => {
  native.enabled = true;
  native.setLandscapeAllowed.mockReset().mockResolvedValue(undefined);
});
describe('game orientation policy', () => {
  it('allows useful sideways layouts and restores portrait on other screens', async () => {
    expect(supportsLandscape('crazy-eights')).toBe(true);
    expect(supportsLandscape('maze-escape')).toBe(true);
    expect(supportsLandscape('overtake')).toBe(false);
    await applyGameOrientation('crazy-eights');
    await applyGameOrientation('sudoku');
    await applyGameOrientation(null);
    expect(native.setLandscapeAllowed.mock.calls).toEqual([
      [{ allowed: true }],
      [{ allowed: false }],
      [{ allowed: false }],
    ]);
  });
  it('serializes quick navigation and recovers from native failures', async () => {
    native.setLandscapeAllowed.mockRejectedValueOnce(new Error('missing bridge'));
    await Promise.all([applyGameOrientation('maze-escape'), applyGameOrientation(null)]);
    expect(native.setLandscapeAllowed).toHaveBeenLastCalledWith({ allowed: false });
  });
  it('does not impose device orientation on the browser', async () => {
    native.enabled = false;
    await applyGameOrientation('maze-escape');
    expect(native.setLandscapeAllowed).not.toHaveBeenCalled();
  });
});
