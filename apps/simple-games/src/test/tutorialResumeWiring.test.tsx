/**
 * The Quick Rules flag can be unreadable while the player's game is intact.
 * Exercise both launches through the registry, including each game's real
 * storage validator, without knowing how to manufacture a winning hand or board.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GAMES } from '@/app/registry';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { stubCanvas2d, stubMatchMedia } from './lifecycle';

const store = vi.hoisted(() => new Map<string, string>());

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    },
    remove: async ({ key }: { key: string }) => {
      store.delete(key);
    },
  },
}));

const singleSlot = GAMES.filter(
  ({ storageKeys }) => storageKeys.filter((key) => key.includes('.save')).length === 1,
);
const settle = () => act(async () => undefined);

beforeAll(() => {
  const canvas = stubCanvas2d();
  const media = stubMatchMedia();
  return () => {
    media();
    canvas();
  };
});

afterEach(async () => {
  cleanup();
  await settle();
  store.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Quick Rules can lead straight into play', () => {
  it.each(GAMES)(
    '$id starts on request and remembers the choice',
    async ({ storageKeys, loadRoot }) => {
      const { default: Root } = await loadRoot();
      const flagsKey = storageKeys.find((key) => key.endsWith('.flags'))!;
      vi.useFakeTimers();
      vi.setSystemTime(1);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const launch = () =>
        render(
          <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
            <Root onExit={vi.fn()} />
          </SettingsProvider>,
        );
      const first = launch();
      await settle();
      expect(first.container.querySelector('.tutorial-card')).toHaveAttribute(
        'aria-live',
        'polite',
      );
      expect(first.container.querySelector('.tutorial-actions .btn-primary')).toHaveTextContent(
        'Next',
      );
      const start = first.container.querySelector('.tutorial-start');
      expect(start).toHaveAccessibleName('Start Playing');
      fireEvent.click(start!);
      await settle();
      expect(first.container.querySelector('.game-screen')).toBeInTheDocument();
      first.unmount();
      await settle();
      expect(JSON.parse(store.get(flagsKey)!)).toMatchObject({ tutorialCompleted: true });
      const next = launch();
      await settle();
      expect(next.container.querySelector('.home-screen')).toBeInTheDocument();
      expect(next.container.querySelector('.tutorial-start')).not.toBeInTheDocument();
    },
  );
});

describe('a single saved game survives a lost Quick Rules flag', () => {
  it.each(singleSlot)('$id', async ({ id, storageKeys, loadRoot }) => {
    const { default: Root } = await loadRoot();
    const saveKey = storageKeys.find((key) => key.includes('.save'))!;
    const flagsKey = storageKeys.find((key) => key.endsWith('.flags'))!;
    const statsKey = storageKeys.find((key) => key.endsWith('.stats'))!;

    // Hold time still, including delayed CPU moves, across leave and resume.
    vi.useFakeTimers();
    vi.setSystemTime(1);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    async function play(entry: 'collection' | 'shortcut') {
      const view = render(
        <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
          <Root entry={entry} onExit={vi.fn()} />
        </SettingsProvider>,
      );
      await settle();
      // Ludo and Mancala have additional illustrated steps.
      for (let step = 0; step < 5; step++) {
        const action = view.container.querySelector('.tutorial-actions .btn-primary');
        if (!action) break;
        if (action.textContent === 'Start Playing') {
          expect(view.container.querySelector('.tutorial-start')).not.toBeInTheDocument();
        }
        fireEvent.click(action);
      }
      await settle();
      expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
      // A ready Snake board intentionally owns no slot until Start.
      if (id === 'snake' && entry === 'collection') {
        fireEvent.click(view.container.querySelector('.sn-pad-toggle')!);
      }
      view.unmount();
      await settle();
      expect(JSON.parse(store.get(flagsKey)!)).toMatchObject({ tutorialCompleted: true });
    }
    function savedBoard() {
      const record = JSON.parse(store.get(saveKey)!);
      delete record.savedAt;
      return record;
    }

    await play('collection');
    const before = savedBoard();
    const stats = store.get(statsKey);
    store.delete(flagsKey);
    vi.setSystemTime(42);
    await play('shortcut');
    expect(store.get(statsKey)).toEqual(stats);
    expect(savedBoard()).toEqual(before);
  });
});
