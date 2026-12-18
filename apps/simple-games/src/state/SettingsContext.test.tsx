import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { settingsSchema } from '../storage/schemas';
import { loadRecord } from '../storage/repo';
import { preferencesKV, preferencesKVWithReadStatus } from '../storage/kv';
import { SettingsProvider, useSettings } from './SettingsContext';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  document.querySelectorAll('meta[data-sg-theme]').forEach((meta) => meta.remove());
});

function setup(readable = true) {
  return renderHook(useSettings, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SettingsProvider initialReadable={readable} initialSettings={settingsSchema.defaultValue()}>
        {children}
      </SettingsProvider>
    ),
  });
}

it('reads before saving when device preferences could not be read at boot', async () => {
  const original = { ...settingsSchema.defaultValue(), language: 'ja', theme: 'dark' };
  await preferencesKV.set(settingsSchema.key, JSON.stringify(original));
  const read = vi.spyOn(preferencesKVWithReadStatus, 'get').mockRejectedValue(new Error('locked'));
  const write = vi.spyOn(preferencesKVWithReadStatus, 'set');
  const { result } = setup(false);
  expect(result.current.retrySettingsLoad).toBeDefined();
  await act(async () => {
    result.current.updateSettings({ sound: false });
    result.current.updateSettings({ reducedMotion: true });
    await loadRecord(settingsSchema);
  });
  expect(result.current.settings).toMatchObject({ sound: false, reducedMotion: true });
  expect(write).not.toHaveBeenCalled();
  expect(await loadRecord(settingsSchema)).toEqual(original);
  expect(result.current.retrySettingsLoad).toBeUndefined();
  expect(result.current.retrySettingsSave).toBeDefined();
  read.mockRestore();
  await act(async () => {
    result.current.retrySettingsSave?.();
    result.current.retrySettingsSave?.();
    await loadRecord(settingsSchema);
  });
  expect(write).toHaveBeenCalledOnce();
  expect(result.current.settings).toEqual({ ...original, sound: false, reducedMotion: true });
  expect(await loadRecord(settingsSchema)).toEqual(result.current.settings);
  expect(result.current.retrySettingsSave).toBeUndefined();
});

it('lets a newer choice win over a slow retry of the original preferences', async () => {
  const original = { ...settingsSchema.defaultValue(), theme: 'dark', sound: false };
  await preferencesKV.set(settingsSchema.key, JSON.stringify(original));
  const { result } = setup(false);
  await act(async () => {
    result.current.retrySettingsLoad?.();
    result.current.updateSettings({ theme: 'light' });
    await loadRecord(settingsSchema);
  });
  expect(result.current.settings).toEqual({ ...original, theme: 'light' });
  expect(await loadRecord(settingsSchema)).toEqual(result.current.settings);
  expect(result.current.retrySettingsLoad).toBeUndefined();
});

it('drops pending changes when a restore replaces the settings', async () => {
  const { result } = setup(false);
  const restored = { ...settingsSchema.defaultValue(), language: 'fr' as const };
  await act(async () => {
    result.current.updateSettings({ sound: false });
    result.current.replaceSettings(restored);
    await loadRecord(settingsSchema);
  });
  expect(result.current.settings).toEqual(restored);
  expect(result.current.retrySettingsSave).toBeUndefined();
  expect(result.current.retrySettingsLoad).toBeUndefined();
});

it('merges rapid changes with a just-restored preference, on screen and on disk', async () => {
  const { result } = setup();
  act(() => {
    result.current.replaceSettings({ ...settingsSchema.defaultValue(), theme: 'dark' });
    result.current.updateSettings({ sound: false });
    result.current.updateSettings({ vibration: false });
  });
  expect(result.current.settings).toMatchObject({ theme: 'dark', sound: false, vibration: false });
  expect(await loadRecord(settingsSchema)).toEqual(result.current.settings);
});

it('ignores a failed write superseded by another choice or a restored record', async () => {
  const { result } = setup();
  vi.spyOn(preferencesKV, 'set').mockResolvedValueOnce(undefined);
  await act(async () => {
    result.current.updateSettings({ sound: false });
    result.current.updateSettings({ vibration: false });
    await loadRecord(settingsSchema);
  });
  expect(result.current.retrySettingsSave).toBeUndefined();
  vi.mocked(preferencesKV.set).mockResolvedValueOnce(undefined);
  await act(async () => {
    result.current.updateSettings({ sound: true });
    result.current.replaceSettings(settingsSchema.defaultValue());
    await loadRecord(settingsSchema);
  });
  expect(result.current.retrySettingsSave).toBeUndefined();
});

it('follows a change of device language immediately, while keeping any explicit choice', () => {
  const languages = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
  const { result } = setup();
  const change = (language: string) => {
    languages.mockReturnValue([language]);
    act(() => {
      window.dispatchEvent(new Event('languagechange'));
    });
  };
  expect(result.current.locale).toBe('en');
  change('ja-JP');
  expect(result.current.locale).toBe('ja');
  expect(document.documentElement.lang).toBe('ja');
  act(() => result.current.updateSettings({ language: 'de' }));
  change('es');
  expect(result.current.locale).toBe('de');
  act(() => result.current.updateSettings({ language: 'system' }));
  expect(result.current.locale).toBe('es');
});

it('keeps the page and browser colors together and listens only in system mode', () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  const subscribe = vi.spyOn(media, 'addEventListener');
  const unsubscribe = vi.spyOn(media, 'removeEventListener');
  vi.stubGlobal('matchMedia', () => media);
  const tags = ['light', 'dark'].map((theme) => {
    const tag = document.createElement('meta');
    tag.dataset.sgTheme = theme;
    document.head.append(tag);
    return tag;
  });
  const defaults = settingsSchema.defaultValue();
  const { result, unmount } = renderHook(useSettings, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SettingsProvider initialSettings={defaults}>{children}</SettingsProvider>
    ),
  });
  const check = (theme: string) => {
    expect(document.documentElement.dataset.theme).toBe(theme);
    expect(tags.filter((tag) => tag.media === 'all').map((tag) => tag.dataset.sgTheme)).toEqual([
      theme,
    ]);
  };
  check('dark');
  act(() => result.current.replaceSettings({ ...defaults, language: 'ja', reducedMotion: true }));
  expect(subscribe).toHaveBeenCalledTimes(1);
  expect(document.documentElement.lang).toBe('ja');
  expect(document.documentElement.dataset.reducedMotion).toBe('true');
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  check('light');
  act(() => result.current.replaceSettings({ ...defaults, theme: 'dark' }));
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  media.dispatchEvent(new Event('change'));
  check('dark');
  act(() => result.current.replaceSettings(defaults));
  check('light');
  unmount();
  expect(unsubscribe).toHaveBeenCalledTimes(2);
});
