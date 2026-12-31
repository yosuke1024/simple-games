import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAdRemoval, resetAdRemovalForTesting } from '../../monetization/adRemoval';
import { clearHouseBanner, getHouseBanner, showHouseBanner } from '../../services/ads/houseBanner';
import { createMemoryKV } from '../../storage/kv';
import { BannerSlot } from './BannerSlot';

vi.mock('../../services/ads/banner', () => ({
  isNativeAdsPlatform: () => true,
  onBannerSize: () => () => {},
  setBannerVisible: () => Promise.resolve(),
}));
vi.mock('../../state/SettingsContext', () => ({ useSettings: () => ({ locale: 'ja' }) }));
vi.mock('../../services/network', () => ({ isOnline: () => true }));

afterEach(() => {
  cleanup();
  clearHouseBanner();
  resetAdRemovalForTesting();
  vi.restoreAllMocks();
});

describe('one accessible in-slot substitute', () => {
  it('preserves the game board and only opens the listed store from its button', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await initAdRemoval(createMemoryKV());
    const { container } = render(<BannerSlot />);
    const slot = container.querySelector('.banner-slot');
    expect(slot).toHaveStyle({ height: '64px' });
    expect(slot).toHaveAttribute('aria-hidden', 'true');
    act(() => showHouseBanner('android'));
    const ad = getHouseBanner();
    expect(ad?.id).not.toBe('nikucue');
    expect(slot).toHaveStyle({ height: '64px' });
    expect(slot).not.toHaveAttribute('aria-hidden');
    expect(await screen.findByText('広告', {}, { timeout: 5000 })).toBeVisible();
    fireEvent.click(screen.getByText(ad!.name, { selector: 'strong' }));
    expect(open).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: /見る/ });
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith(ad?.url, '_blank', 'noopener');
    act(() => clearHouseBanner());
    expect(screen.queryByRole('button')).toBeNull();
    expect(slot).toHaveAttribute('aria-hidden', 'true');
    expect(slot).toHaveStyle({ height: '64px' });
  });
});
