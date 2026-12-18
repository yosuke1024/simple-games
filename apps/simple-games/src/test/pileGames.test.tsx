/** Real saves with a single move left, resumed through each registered game. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAMES } from '@/app/registry';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';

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

const suits = Array.from({ length: 4 }, (_, s) => Array.from({ length: 13 }, (_, n) => 13 * s + n));
const foundations = suits.map((s, i) => (i === 0 ? s.slice(0, -1) : s));
const pile = (up: number[]) => ({ up, down: [] });
const empty = () => pile([]);
const trials = [
  {
    id: 'freecell',
    board: {
      cells: [null, null, null, null],
      foundations,
      cascades: [[12], [], [], [], [], [], [], []],
    },
  },
  {
    id: 'solitaire',
    board: {
      drawThree: false,
      hintCount: 0,
      stock: [],
      waste: [],
      foundations,
      tableau: [pile([12]), ...Array.from({ length: 6 }, empty)],
    },
  },
  {
    id: 'spider-solitaire',
    board: {
      suitCount: 1,
      hintCount: 0,
      stock: [],
      completed: suits.slice(1).map((s) => s.slice().reverse()),
      tableau: [pile([0]), pile(suits[0]!.slice(1).reverse()), ...Array.from({ length: 5 }, empty)],
    },
  },
];

afterEach(async () => {
  cleanup();
  await act(async () => undefined);
  store.clear();
  vi.restoreAllMocks();
});

async function resume({ id, board }: (typeof trials)[number]) {
  const game = GAMES.find((entry) => entry.id === id)!;
  const { default: Root } = await game.loadRoot();
  store.set(
    game.storageKeys.find((key) => key.endsWith('.flags'))!,
    JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
  );
  store.set(
    game.storageKeys.find((key) => key.endsWith('.saveGame'))!,
    JSON.stringify({
      schemaVersion: 1,
      mode: 'free',
      seed: 'final-move',
      dailyDate: null,
      moveCount: 0,
      elapsedSeconds: 0,
      savedAt: 1,
      ...board,
    }),
  );
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <Root onExit={vi.fn()} />
    </SettingsProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Resume/ }));
  return {
    chime: vi.spyOn(sounds, 'clear').mockImplementation(() => undefined),
    success: vi.spyOn(haptics, 'clear').mockResolvedValue(undefined),
  };
}

describe('the last move on a pile table', () => {
  it.each(trials)('$id gives one clear sound and one success vibration', async (trial) => {
    const { chime, success } = await resume(trial);
    if (trial.id === 'spider-solitaire') {
      fireEvent.click(screen.getByRole('button', { name: 'A of spades' }));
      fireEvent.click(screen.getByRole('button', { name: '2 of spades' }));
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Finish the game' }));
    }
    expect(chime).toHaveBeenCalledTimes(1);
    expect(success).toHaveBeenCalledTimes(1);
  });

  it.each(trials)(
    '$id arrows move through exposed buttons, Escape releases the held cards',
    async (trial) => {
      const user = userEvent.setup();
      const { chime, success } = await resume(trial);
      const first = document.querySelector<HTMLButtonElement>('[data-pile="0"] button')!;
      const next = Array.from(document.querySelectorAll('[data-pile="1"] button'));
      first.focus();
      await user.keyboard('{Enter}');
      expect(first).toHaveAttribute('aria-pressed', 'true');
      expect(fireEvent.keyDown(first, { key: 'Enter', repeat: true })).toBe(false);
      await user.keyboard('{ArrowRight}');
      expect(next[next.length - 1]).toHaveFocus();
      await user.keyboard('{Escape}');
      expect(first).toHaveAttribute('aria-pressed', 'false');
      await user.keyboard('{Home}');
      expect(next[0]).toHaveFocus();
      await user.keyboard('{End}{ArrowLeft}');
      expect(first).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(document.querySelector('[data-top-row] button')).toHaveFocus();
      await user.keyboard('{ArrowDown}{Enter}');
      if (trial.id === 'spider-solitaire') await user.keyboard('{ArrowRight}');
      await user.keyboard('{Enter}');
      expect(chime).toHaveBeenCalledTimes(1);
      expect(success).toHaveBeenCalledTimes(1);
    },
  );
});
