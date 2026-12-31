import type { KVStore } from '@/storage/kv';
import { renderWithClub } from '@/test/renderWithClub';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { loadRecord, saveRecord } from '@/storage/repo';
import { flagsSchema, prefsSchema } from '../storage/schemas';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { start, STOP, type Session, matches, choose, play, CALL, DRAW, YAKU } from '../game';
import { KoiKoiRoot } from './KoiKoiRoot';
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function launch(session: Session, showMonthNumbers?: boolean) {
  const kv = createMemoryKV();
  if (showMonthNumbers !== undefined)
    await saveRecord(prefsSchema, { ...prefsSchema.defaultValue(), showMonthNumbers }, kv);
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  await saveGame(session, kv);
  vi.useFakeTimers();
  const view = render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        reducedMotion: true,
        sound: false,
        vibration: false,
      }}
    >
      <KoiKoiRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  return { view, kv };
}

it('keeps the month badge on by default, including cards in the guide', async () => {
  const { view } = await launch(start({ rounds: 3 }, 12));
  fireEvent.click(view.container.querySelector('.ko-open')!);
  const guide = view.getByRole('dialog');
  expect(guide.querySelector('.ko-print .ko-month')).toBeInTheDocument();
  const cards = view.container.querySelectorAll('.ko-print');
  expect(cards.length).toBeGreaterThan(16);
  expect(view.container.querySelectorAll('.ko-month text')).toHaveLength(cards.length);
});

it('uses the illustrations to explain matching when month numbers are off, even on first launch', async () => {
  const kv = createMemoryKV();
  const prefs = { schemaVersion: 1, config: { rounds: 6 }, showMonthNumbers: false } as const;
  await saveRecord(prefsSchema, prefs, kv);
  const view = render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        sound: false,
        vibration: false,
      }}
    >
      <KoiKoiRoot onExit={vi.fn()} kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.tutorial-body')).toHaveTextContent('cherry blossoms');
  expect(view.container.querySelectorAll('.ko-example .ko-print')).toHaveLength(2);
  expect(view.container.querySelector('.ko-month')).toBeNull();
  fireEvent.click(view.container.querySelector('.tutorial-start')!);
  expect(view.container.querySelectorAll('.ko-hand .ko-print')).toHaveLength(8);
  expect(view.container.querySelector('.ko-hand button')).toHaveAccessibleName(/ · /);
  expect(view.container.querySelector('.ko-month')).toBeNull();
  expect(await loadRecord(prefsSchema, kv)).toEqual(prefs);
  expect((await loadSavedGame(kv))?.config).toEqual({ rounds: 6 });
});

it('keeps card density stable as changing the padding alters the inner height', async () => {
  let resize: ((outer: number, inner: number) => void) | undefined;
  const disconnect = vi.fn();
  class Observer {
    constructor(private readonly notify: ResizeObserverCallback) {}
    observe(target: HTMLElement, options?: ResizeObserverOptions) {
      if (!target.matches('.ko-felt')) return;
      expect(options?.box).toBe('border-box');
      resize = (outer, inner) => {
        this.notify(
          [
            {
              target,
              contentRect: new DOMRect(0, 0, 350, inner),
              borderBoxSize: [{ blockSize: outer, inlineSize: 370 }],
              contentBoxSize: [],
              devicePixelContentBoxSize: [],
            },
          ],
          this,
        );
      };
    }
    unobserve() {}
    disconnect = disconnect;
  }
  vi.stubGlobal('ResizeObserver', Observer);
  const { view } = await launch(start({ rounds: 3 }, 12));
  const felt = view.container.querySelector('.ko-felt');
  for (const [outer, inner, density] of [
    [219, 209, 'short'],
    [220, 210, 'compact'],
    [390, 380, 'compact'],
    [390, 376, 'compact'],
    [392, 378, 'normal'],
  ] as const) {
    resize!(outer, inner);
    expect(felt).toHaveAttribute('data-density', density);
  }
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
});

it('takes the shortcut straight into play without losing or double-booking time', async () => {
  const session = { ...start({ rounds: 3 }, 12), elapsedSeconds: 47 };
  const { view, kv } = await launch(session);
  act(() => {
    vi.advanceTimersByTime(2100);
  });
  view.unmount();
  const after = await loadSavedGame(kv);
  expect(after?.elapsedSeconds).toBe(49);
});

it('keeps a decision intact while the player inspects yaku and carries the score into the next round', async () => {
  let s = start({ rounds: 3 }, Math.floor(0.21 * 2 ** 32));
  for (let i = 0; i < 40 && !(s.phase === 'offer' && s.turn === 0); i++) s = play(s, choose(s));
  expect(s.phase).toBe('offer');
  expect(s.turn).toBe(0);
  const { view, kv } = await launch(s);
  fireEvent.click(view.container.querySelector('.ko-open')!);
  expect(view.getByRole('dialog')).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1200);
  });
  expect((await loadSavedGame(kv))?.actions).toEqual(s.actions);
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.click(view.container.querySelector('.ko-decision .btn-primary')!);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  const end = await loadSavedGame(kv);
  expect(end?.phase).toBe('round');
  expect(end?.scores[0]).toBeGreaterThan(0);
  fireEvent.click(view.container.querySelector('.ko-review')!);
  const review = view.getByRole('dialog');
  expect(review.querySelectorAll('.ko-collected .ko-print')).toHaveLength(s.taken[0].length);
  fireEvent.click(review.querySelectorAll('.segment')[1]!);
  expect(review.querySelectorAll('.ko-collected .ko-print')).toHaveLength(s.taken[1].length);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(view.queryByRole('dialog')).toBeNull();
  expect((await loadSavedGame(kv))?.round).toBe(1);
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  const next = await loadSavedGame(kv);
  expect(next?.round).toBe(2);
  expect(next?.scores).toEqual(end?.scores);
  expect(next?.hands[0]).toHaveLength(8);
});
it.each([0, 1, 2, 3])(
  'previews %i matches without committing, then plays on confirmation',
  async (count) => {
    let s = start({ rounds: 3 }, 0);
    for (
      let seed = 1;
      seed <= 500 && !s.hands[0].some((c) => matches(s.table, c).length === count);
      seed++
    )
      s = start({ rounds: 3 }, seed);
    const at = s.hands[0].findIndex((c) => matches(s.table, c).length === count);
    expect(at).toBeGreaterThanOrEqual(0);
    const { view, kv } = await launch(s, false);
    const hand = view.container.querySelectorAll('.ko-hand button');
    const field = view.container.querySelectorAll('.ko-field button');
    const other = hand[(at + 1) % hand.length]!;
    fireEvent.click(other);
    expect(other).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(hand[at]!);
    fireEvent.blur(hand[at]!);
    fireEvent.mouseEnter(other);
    expect(other).toHaveAttribute('aria-pressed', 'false');
    expect(hand[at]!).toHaveAttribute('aria-pressed', 'true');
    expect(view.getByText('Tap the same card again to play it')).toBeVisible();
    const card = s.hands[0][at]!;
    const targets = matches(s.table, card);
    expect(s.table.filter((_, i) => field[i]!.classList.contains('ko-match'))).toEqual(targets);
    expect((await loadSavedGame(kv))?.actions).toEqual([]);
    fireEvent.click(hand[at]!);
    await act(async () => undefined);
    expect((await loadSavedGame(kv))?.actions).toEqual([card]);
    if (count === 2)
      expect(view.container.querySelectorAll('.ko-field button:enabled')).toHaveLength(2);
  },
);
it('suspends the draw while the card list is open, then advances only one action', async () => {
  const s = start({ rounds: 3 }, 12);
  const { view, kv } = await launch(s);
  const at = s.hands[0].findIndex((c) => matches(s.table, c).length !== 2);
  fireEvent.click(view.container.querySelectorAll('.ko-hand button')[at]!);
  fireEvent.click(view.container.querySelectorAll('.ko-hand button')[at]!);
  fireEvent.click(view.container.querySelector('.ko-open')!);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1600);
  });
  expect((await loadSavedGame(kv))?.phase).toBe('draw');
  fireEvent.click(view.container.querySelector('.ko-book-title button')!);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect((await loadSavedGame(kv))?.actions).toHaveLength(2);
});

function savedDeal(seed: number, actions: number[]) {
  return actions.reduce(play, start({ rounds: 3 }, seed));
}

function feedback() {
  const sound = vi.spyOn(sounds, 'clear').mockImplementation(() => {});
  const vibration = vi.spyOn(haptics, 'match').mockResolvedValue(undefined);
  return (times: number) => {
    expect(sound).toHaveBeenCalledTimes(times);
    expect(vibration).toHaveBeenCalledTimes(times);
  };
}

it('signals a new yaku once and keeps the yaku visible and cards one tap away after calling', async () => {
  const cues = feedback();
  const s = savedDeal(1, [33, DRAW, 0, DRAW]);
  const { view, kv } = await launch(s);
  const pile = view.container.querySelector('.ko-taken')!;
  cues(0);
  fireEvent.click(view.container.querySelectorAll('.ko-hand button')[s.hands[0].indexOf(8)]!);
  fireEvent.click(view.container.querySelectorAll('.ko-hand button')[s.hands[0].indexOf(8)]!);
  cues(1);
  expect(pile).toHaveTextContent('Blossoms and sake 5 pts');
  expect(pile.querySelector('.ko-print')).toBeNull();
  await act(() => vi.advanceTimersByTimeAsync(500));
  fireEvent.click(view.container.querySelector('.ko-decision .btn-secondary')!);
  expect(pile).toHaveTextContent('Blossoms and sake 5 pts');
  fireEvent.click(pile);
  const actions = (await loadSavedGame(kv))!.actions;
  const dialog = view.getByRole('dialog');
  expect(dialog.querySelectorAll('.ko-highlight')).toHaveLength(2);
  expect(dialog.querySelector('.ko-breakdown')).toHaveTextContent('Blossoms and sake 5 pts');
  expect(dialog.querySelectorAll('.ko-collected .ko-print')).toHaveLength(6);
  fireEvent.click(dialog.querySelectorAll('.segment')[1]!);
  expect(dialog.querySelectorAll('.ko-collected .ko-print')).toHaveLength(4);
  expect(dialog.querySelector('.ko-breakdown')).toHaveTextContent('No yaku');
  await act(() => vi.advanceTimersByTimeAsync(1800));
  expect((await loadSavedGame(kv))!.actions).toEqual(actions);
  fireEvent.keyDown(window, { key: 'Escape' });
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect((await loadSavedGame(kv))!.actions).toHaveLength(actions.length + 1);
  cues(1);
});

it('counts the automatic draw once and does not replay the cue when restoring it', async () => {
  const cues = feedback();
  const { view, kv } = await launch(
    savedDeal(8, [28, DRAW, 0, DRAW, 42, DRAW, 37, DRAW, 27, DRAW, 3, DRAW, 35]),
  );
  cues(0);
  await act(() => vi.advanceTimersByTimeAsync(500));
  cues(1);
  const scored = (await loadSavedGame(kv))!;
  view.unmount();
  const restored = await launch(scored);
  expect(restored.view.container.querySelector('.ko-taken')).toHaveTextContent(
    'Boar, deer, butterfly 5 pts',
  );
  expect(restored.view.container.querySelector('.ko-taken')).toHaveTextContent('Taken · 14');
  expect(restored.view.container.querySelector('.ko-pile .ko-print')).toBeNull();
  fireEvent.click(restored.view.container.querySelector('.ko-rival')!);
  expect(
    restored.view.getByRole('dialog').querySelectorAll('.ko-collected .ko-print'),
  ).toHaveLength(6);
  cues(1);
});

it('also signals a yaku earned by choosing between two matching table cards', async () => {
  const cues = feedback();
  const s = savedDeal(34, [29, DRAW, 4, DRAW, 21, DRAW, 9, DRAW, 40, DRAW, 11, DRAW, 26]);
  const { view } = await launch(s);
  cues(0);
  fireEvent.click(view.container.querySelectorAll('.ko-field button')[s.table.indexOf(24)]!);
  expect(view.container.querySelector('.ko-taken')).toHaveTextContent('Animals 1 pts');
  cues(1);
});

it('lets the player inspect a CPU yaku without playing the player cue', async () => {
  const cues = feedback();
  const { view } = await launch(
    savedDeal(17, [37, DRAW, 0, DRAW, 29, DRAW, 41, DRAW, 1, DRAW, 2]),
    false,
  );
  await act(() => vi.advanceTimersByTimeAsync(500));
  const rival = view.container.querySelector('.ko-rival')!;
  expect(rival).toHaveTextContent('CPU · 7 pts');
  expect(rival).toHaveTextContent('Rainy four lights 7 pts');
  expect(rival.querySelector('.ko-print')).toBeNull();
  fireEvent.click(rival);
  expect(view.getByRole('dialog').querySelectorAll('.ko-highlight')).toHaveLength(4);
  expect(view.getByRole('dialog').querySelector('.ko-collected .ko-print')).toBeInTheDocument();
  expect(view.container.querySelector('.ko-month')).toBeNull();
  expect(view.getByRole('dialog').querySelector('.ko-breakdown')).toHaveTextContent(
    'Rainy four lights 7 pts',
  );
  cues(0);
});

it('keeps all earned combinations, every captured card and the complete points reference available', async () => {
  // Play through two calls to get a real hand with both sake yaku and three lights.
  const first = [32, DRAW, 37, DRAW, 28, DRAW, CALL];
  const second = [
    24,
    DRAW,
    3,
    0,
    DRAW,
    7,
    DRAW,
    5,
    DRAW,
    31,
    DRAW,
    25,
    DRAW,
    20,
    DRAW,
    42,
    DRAW,
    CALL,
  ];
  const s = savedDeal(202, [...first, ...second, 14, DRAW, 13, DRAW]);
  const { view } = await launch(s);
  const pile = view.container.querySelector('.ko-taken')!;
  expect(pile).toHaveTextContent('17 pts');
  expect(pile.querySelectorAll('.ko-made span')).toHaveLength(5);
  expect(pile).toHaveTextContent('Taken · 18');
  expect(pile.querySelector('.ko-print')).toBeNull();
  fireEvent.click(view.container.querySelector('.ko-open')!);
  const book = view.getByRole('dialog');
  expect(book.querySelectorAll('.ko-goal')).toHaveLength(YAKU.length);
  expect(book).toHaveTextContent('Five lights');
  expect(book).toHaveTextContent('10 pts');
  expect(book).toHaveTextContent('September sake cup');
  fireEvent.click(book.querySelector('.segment')!);
  const buttons = book.querySelectorAll('.ko-breakdown .ko-made button');
  expect(buttons).toHaveLength(5);
  expect(book.querySelectorAll('.ko-collected .ko-print')).toHaveLength(18);
  fireEvent.click(buttons[0]!);
  expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
  expect(book.querySelectorAll('.ko-highlight')).toHaveLength(3);
  fireEvent.click(buttons[1]!);
  expect(book.querySelectorAll('.ko-highlight')).toHaveLength(2);
  fireEvent.click(buttons[1]!);
  expect(book.querySelectorAll('.ko-dim')).toHaveLength(0);
});

async function decision(kv: KVStore, rounds: 3 | 6 | 12, round: number, seed: number) {
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  let s = start({ rounds }, seed);
  for (let n = 0; n < 600 && s.status === 'playing'; n++) {
    if (s.round === round && s.phase === 'offer' && s.turn === 0) {
      await saveGame(s, kv);
      return play(s, STOP);
    }
    s = play(s, choose(s));
  }
  throw new Error('Expected a Koi-Koi decision');
}
it.each([3, 6, 12] as const)(
  'sends both visible totals once at the end of a %i-deal CPU match',
  async (rounds) => {
    vi.useFakeTimers();
    const kv = createMemoryKV();
    const end = await decision(kv, rounds, rounds, rounds === 3 ? 5 : 1);
    const { view, sendResult } = await renderWithClub(
      <KoiKoiRoot onExit={vi.fn()} entry="shortcut" kv={kv} />,
    );
    fireEvent.click(view.container.querySelector('.ko-decision .btn-primary')!);
    await act(async () => undefined);
    expect(view.getByRole('alertdialog')).toBeInTheDocument();
    expect(sendResult).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'koi-koi',
        outcome: 'completed',
        params: { rounds },
        seed: String(end.seed),
        facts: { score: end.scores[0], cpuScore: end.scores[1] },
        daily: null,
        boardDigest: null,
      }),
    );
    fireEvent.click(view.container.querySelector('.ko-review')!);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(sendResult).toHaveBeenCalledTimes(1);
  },
);

it('never submits an intermediate Koi-Koi deal', async () => {
  vi.useFakeTimers();
  const kv = createMemoryKV();
  await decision(kv, 3, 1, Math.floor(0.21 * 2 ** 32));
  const { view, sendResult } = await renderWithClub(
    <KoiKoiRoot onExit={vi.fn()} entry="shortcut" kv={kv} />,
  );
  fireEvent.click(view.container.querySelector('.ko-decision .btn-primary')!);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  await act(async () => undefined);
  expect(sendResult).not.toHaveBeenCalled();
});
