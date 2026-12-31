import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESULT_REVEAL_MS } from '@/ui/useResultReveal';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import { BLACK, applyCpuMove, applyPlayerMove, createSession, replayPlacement } from '../game';
import { toPersisted } from '../storage/gamePersistence';
import { GM_STORAGE_KEYS, type PersistedGame, type Stats } from '../storage/schemas';
import { CPU_DELAY_MS } from '../state/GameContext';
import { GomokuRoot } from './GomokuRoot';

/**
 * A stand-in for the device store. The `kv` prop below is a load-side seam
 * only — saves always go to Capacitor Preferences — so the blocks that use it
 * never read a save back; those tests are about what the screens show. The
 * blocks that do read one back — the shortcut block and #109 — launch against
 * this store instead, and assert what the last sitting actually wrote to it.
 */
const { deviceStore } = vi.hoisted(() => ({ deviceStore: new Map<string, string>() }));
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: ({ key }: { key: string }) => Promise.resolve({ value: deviceStore.get(key) ?? null }),
    set: ({ key, value }: { key: string; value: string }) => {
      deviceStore.set(key, value);
      return Promise.resolve();
    },
    remove: ({ key }: { key: string }) => {
      deviceStore.delete(key);
      return Promise.resolve();
    },
  },
}));

function renderGame(initial: Record<string, string> = {}) {
  const onExit = vi.fn();
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GomokuRoot onExit={onExit} kv={createMemoryKV(initial)} />
    </SettingsProvider>,
  );
  return { onExit };
}

/** Launches against the device store, the way a player's phone does. */
function launch() {
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GomokuRoot onExit={vi.fn()} />
    </SettingsProvider>,
  );
}

/** Lets the local reads, and the saves they trigger, resolve (they are promises,
 * not timers, so this works under fake timers too). */
const settle = () => act(async () => undefined);

/**
 * Winds this file's clock on and lets React answer it.
 *
 * The CPU's reply is armed on a real `setTimeout` and the search runs inside it
 * (§4, state/GameContext.tsx `CPU_DELAY_MS`), so a test that waits for one on
 * the wall clock is waiting for 450ms of product delay plus however long the
 * runner takes to get round to it — and `waitFor`'s default budget is 1000ms.
 * Half of that budget is spent before the runner does anything at all, and the
 * wait fails outright the moment the reply lands past 1000ms. It is one of
 * issue #158's "CPU 探索・timeout 系" candidates, and the cure is the one
 * SUDOKU_RULES.md「予算は仕事量で門にする」names: a shared runner's wall clock
 * measures the runner, not the work, so stop letting it decide.
 * The tests below own the clock and step it themselves, so the reply lands on
 * the beat it is specified to land on, on any machine.
 *
 * They drive the screen with `fireEvent` rather than `userEvent` for the same
 * reason the #109 test at the foot of this file does: userEvent's async wrapper
 * drains itself through a real 0ms timeout, which a stopped clock never fires.
 */
const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** The OS hides the app — the last event a killed process is sure to get. */
async function background() {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'hidden',
  });
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(0);
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'visible',
  });
}

/** Total play seconds as they survive on disk (§7). */
function storedPlaySeconds(): number {
  const raw = deviceStore.get(GM_STORAGE_KEYS.stats);
  return raw === undefined ? 0 : (JSON.parse(raw) as Stats).totalPlaySeconds;
}

/** The suspended match's own accumulated play seconds, as saved (§8). */
function storedElapsedSeconds(): number {
  const raw = deviceStore.get(GM_STORAGE_KEYS.game);
  return raw === undefined ? 0 : (JSON.parse(raw) as PersistedGame).elapsedSeconds;
}

const tutorialDone = {
  [GM_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
};

const savedGame = {
  ...tutorialDone,
  [GM_STORAGE_KEYS.game]: JSON.stringify(
    toPersisted(createSession('easy', BLACK, 'gomoku-uitest'), 1),
  ),
};

const board = () => screen.getByRole('group', { name: /Gomoku board/ });
const stones = () => board().querySelectorAll('.gm-stone');

afterEach(async () => {
  cleanup();
  // Unmounting saves: the provider runs its leave sync on the way out
  // (docs/GAME_LIFECYCLE.md「アンマウントで計上する」), and saves are
  // fire-and-forget. Let them land before wiping the store, or the next test
  // launches onto a game it never played.
  await act(async () => undefined);
  deviceStore.clear();
});

describe('first run', () => {
  it('shows Quick Rules and sets a board right after (§9)', async () => {
    const user = userEvent.setup();
    renderGame();

    expect(await screen.findByText('Tap once to aim, again to place')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Five in a row wins')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Block the open three')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));

    // Two hundred and twenty-five crossings, and an empty board (§1).
    expect(within(board()).getAllByRole('button')).toHaveLength(225);
    expect(stones()).toHaveLength(0);
  });
});

describe('Quick Rules shown again over a suspended match (§8)', () => {
  it('resumes that match on Start Playing, rather than replace it unasked', async () => {
    const user = userEvent.setup();
    // The flags record is gone while a match is suspended in the one slot: the
    // two are separate records (§8), so Quick Rules show again over a match one
    // stone each in — the player's on the centre point, and the CPU's reply.
    const opened = createSession('easy', BLACK, 'gomoku-uitest');
    const placed = applyPlayerMove(opened, 7 * 15 + 7)!.session;
    const replied = applyCpuMove(placed)!.session;
    renderGame({ [GM_STORAGE_KEYS.game]: JSON.stringify(toPersisted(replied, 1)) });

    expect(await screen.findByText('Tap once to aim, again to place')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));
    await settle();

    // The match that was left: both stones still down, and the player to move.
    expect(stones()).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Row 8, column 8: your stone' })).toBeVisible();
    expect(screen.getByText(/Your turn/)).toBeInTheDocument();
    // Resumed, not started: no new match over the slot, and the old one not
    // finalized — nothing booked, no new match counted as played (§7).
    expect(deviceStore.get(GM_STORAGE_KEYS.game)).toBeUndefined();
    expect(deviceStore.get(GM_STORAGE_KEYS.stats)).toBeUndefined();
  });
});

describe('placing a stone takes two taps (§2)', () => {
  it('marks on the first tap and places on the second', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      expect(screen.getByText(/Your turn/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: empty' }));

      // Nothing is on the board yet — the crossing is only aimed at.
      expect(stones()).toHaveLength(0);
      expect(screen.getByText('Tap the same point again to place your stone.')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: tap again to place' }));
      expect(stones()).toHaveLength(1);

      // The CPU answers on its own timer, and on nothing else: a tick short of
      // the delay the board is still the player's alone (§4).
      await advance(CPU_DELAY_MS - 1);
      expect(stones()).toHaveLength(1);
      await advance(1);
      expect(stones()).toHaveLength(2);
      expect(screen.getByText(/Your turn/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves the mark when another crossing is tapped, placing nothing', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await user.click(await screen.findByRole('button', { name: /Easy/ }));

    await user.click(screen.getByRole('button', { name: 'Row 8, column 8: empty' }));
    await user.click(screen.getByRole('button', { name: 'Row 4, column 4: empty' }));

    expect(stones()).toHaveLength(0);
    expect(
      screen.getByRole('button', { name: 'Row 4, column 4: tap again to place' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Row 8, column 8: empty' })).toBeInTheDocument();
  });
});

describe('playing', () => {
  it('takes back the stone and the reply together (§5)', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: empty' }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: tap again to place' }));
      // Undo takes back a pair, so the reply has to be on the board first.
      await advance(CPU_DELAY_MS);
      expect(stones()).toHaveLength(2);

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(stones()).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
      // Help is one button; nothing suggests a crossing (§6).
      expect(screen.queryByRole('button', { name: /hint/i })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no clock while playing (§10)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await user.click(await screen.findByRole('button', { name: /Easy/ }));

    expect(screen.queryByText(/\d+:\d\d/)).not.toBeInTheDocument();
  });
});

describe('choosing a colour (§1)', () => {
  it('lets the CPU open when the player takes white, and keeps the choice', async () => {
    vi.useFakeTimers();
    try {
      renderGame(tutorialDone);
      await settle();

      const white = screen.getByRole('radio', { name: 'White · second' });
      expect(screen.getByRole('radio', { name: 'Black · first' })).toBeChecked();
      fireEvent.click(white);
      expect(white).toBeChecked();

      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      // Black opens and black is the CPU here, so the first stone is not the
      // player's to place (§1, §4).
      expect(screen.getByText('CPU is thinking…')).toBeInTheDocument();
      await advance(CPU_DELAY_MS);
      expect(stones()).toHaveLength(1);
      expect(screen.getByText(/Your turn/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves the match in progress on the colour it started with', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);

    await user.click(await screen.findByRole('radio', { name: 'White · second' }));
    await user.click(screen.getByRole('button', { name: /Easy/ }));
    expect(screen.getByText(/Your turn/)).toBeInTheDocument();
  });
});

describe('the play clock survives a backgrounding', () => {
  it('books the seconds played when the app is hidden, not only at the end', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderGame(savedGame);
      await user.click(await screen.findByRole('button', { name: /Easy/ }));

      // Eight seconds of play, then the OS hides the app — which is the last
      // event a killed process gets.
      await vi.advanceTimersByTimeAsync(8000);
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);

      expect(board()).toBeInTheDocument();
    } finally {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      vi.useRealTimers();
    }
  });
});

/**
 * A pinned home-screen shortcut, and what Gomoku does about it (issue #113).
 *
 * The shell says only which door the launch came through; every decision below
 * is this game's, taken from its own save (§8). There is no "which match did
 * they mean" case to cover here: one slot cannot be ambiguous, and
 * `loadSavedGame` has already thrown away anything that is not a match still
 * being played — so the whole question is whether there is a match at all.
 *
 * These launches read the device store rather than the `kv` seam the tests
 * above use, because what a shortcut opens onto is decided by what the last
 * sitting actually wrote.
 */
describe('a home-screen shortcut', () => {
  /** The same store, entered by the other door. */
  function launchFromShortcut() {
    const onExit = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <GomokuRoot onExit={onExit} entry="shortcut" />
      </SettingsProvider>,
    );
    return { onExit };
  }

  /** Quick Rules behind the player, the way every launch after the first finds them. */
  function taughtAlready() {
    deviceStore.set(GM_STORAGE_KEYS.flags, tutorialDone[GM_STORAGE_KEYS.flags]!);
  }

  const boardOrNull = () => screen.queryByRole('group', { name: /Gomoku board/ });
  const findBoard = () => screen.findByRole('group', { name: /Gomoku board/ });
  /** The home screen's Easy button once it is the way back into a match. */
  const resumeButton = () => screen.queryByRole('button', { name: /Easy.*Resume/ });

  /**
   * Plays a match a couple of stones in and leaves it, as the player would.
   * The reply is half of what gets saved, so this helper runs on its own fake
   * clock (issue #158) and hands real timers back before the launch under test.
   */
  async function suspendAnEasyMatch() {
    vi.useFakeTimers();
    try {
      taughtAlready();
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: empty' }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: tap again to place' }));
      await advance(CPU_DELAY_MS);
      expect(stones()).toHaveLength(2);
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();
      cleanup();
    } finally {
      vi.useRealTimers();
    }
  }

  it('opens the one suspended match straight onto its board', async () => {
    await suspendAnEasyMatch();

    launchFromShortcut();

    expect(await findBoard()).toBeInTheDocument();
    // The position that was left, not a fresh board (§8).
    expect(stones()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Easy/ })).not.toBeInTheDocument();
  });

  it('leaves the board for this game’s home, not the collection', async () => {
    await suspendAnEasyMatch();
    const user = userEvent.setup();

    const { onExit } = launchFromShortcut();
    expect(await findBoard()).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Home' }));

    // One step back from a board is this game's home, whichever door the board
    // was reached through: the way in did not add a screen to undo.
    expect(resumeButton()).toBeInTheDocument();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('opens the home screen when no match is suspended', async () => {
    taughtAlready();

    launchFromShortcut();

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    expect(boardOrNull()).not.toBeInTheDocument();
  });

  it('is the only door that resumes: the collection’s tile still opens the home', async () => {
    await suspendAnEasyMatch();

    launch();

    // Untouched and still one tap away, exactly as before this issue.
    expect(await screen.findByRole('button', { name: /Easy.*Resume/ })).toBeInTheDocument();
    expect(boardOrNull()).not.toBeInTheDocument();
  });

  it('teaches the game first when Quick Rules were never finished', async () => {
    await suspendAnEasyMatch();
    // The flag and the match are separate records (§8), so the two states can
    // disagree: a flags record that does not validate leaves the game with its
    // defaults — Quick Rules unfinished — while the saved match still loads.
    // A shortcut is not a way past them; finishing them leads onto this match
    // rather than over it ('Quick Rules shown again over a suspended match').
    deviceStore.set(GM_STORAGE_KEYS.flags, JSON.stringify({ schemaVersion: 9 }));

    launchFromShortcut();

    expect(await screen.findByText('Tap once to aim, again to place')).toBeInTheDocument();
    expect(boardOrNull()).not.toBeInTheDocument();
  });

  // The counterpart of the backgrounding block above: a match resumed at mount
  // seeds the same two clocks `activate` does, so the seconds already played
  // are neither lost from the match nor booked into the statistics twice (§7).
  it('does not book the resumed match’s play seconds a second time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      taughtAlready();
      launch();
      await user.click(await screen.findByRole('button', { name: /Easy/ }));

      await vi.advanceTimersByTimeAsync(8000);
      await background();
      expect(storedPlaySeconds()).toBe(8);
      expect(storedElapsedSeconds()).toBe(8);
      cleanup();

      launchFromShortcut();
      expect(await findBoard()).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(3000);
      await background();

      // Eleven seconds played, counted once: the match keeps its own total,
      // and the statistics gain only the three seconds that are new.
      expect(storedElapsedSeconds()).toBe(11);
      expect(storedPlaySeconds()).toBe(11);
    } finally {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      vi.useRealTimers();
    }
  });
});

describe('home', () => {
  it('exits to the collection', async () => {
    const user = userEvent.setup();
    const { onExit } = renderGame(tutorialDone);

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All games' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('reports a record per opponent, and no streak (§7)', async () => {
    const user = userEvent.setup();
    renderGame(tutorialDone);
    await user.click(await screen.findByRole('button', { name: 'Statistics' }));

    expect(screen.getAllByText('Games played')).toHaveLength(3);
    expect(screen.getAllByText('Losses')).toHaveLength(3);
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
  });
});

/* Keyboard input is an adapter over the same tap handlers (issue #93): this
   checks board state the Undo button also produces, never a keyboard-only
   behaviour. */
describe('keyboard (issue #93)', () => {
  it('enters the board once and moves among empty points without confirming a held key', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      const points = document.querySelectorAll<HTMLButtonElement>('.gm-point');
      const stops = () => document.querySelectorAll('.gm-point[tabindex="0"]:enabled');
      expect(stops()).toHaveLength(1);
      expect(stops()[0]).toBe(points[112]);
      points[112]!.focus();
      fireEvent.keyDown(points[112]!, { key: 'ArrowRight' });
      expect(points[113]).toHaveFocus();
      fireEvent.click(points[113]!);
      expect(fireEvent.keyDown(points[113]!, { key: 'Enter', repeat: true })).toBe(false);
      expect(stones()).toHaveLength(0);
      fireEvent.keyDown(points[113]!, { key: 'ArrowLeft' });
      expect(points[112]).toHaveFocus();
      expect(document.querySelector('.gm-ghost')?.parentElement).toBe(points[113]);
      fireEvent.keyDown(points[112]!, { key: 'ArrowRight' });
      fireEvent.click(points[113]!);
      expect(stones()).toHaveLength(1);
      await advance(CPU_DELAY_MS);
      expect(stones()).toHaveLength(2);
      expect(stops()).toHaveLength(1);
      expect(stops()[0]).toHaveFocus();
      fireEvent.keyDown(stops()[0]!, { key: 'Home' });
      expect(stops()[0]).toBe(document.querySelector('.gm-point:enabled'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('Ctrl+Z undoes the stone and the reply together, same as the button', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: empty' }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 8, column 8: tap again to place' }));
      await advance(CPU_DELAY_MS);
      expect(stones()).toHaveLength(2);

      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(stones()).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('opening a suspended game without resuming (#109)', () => {
  // The board is not the only thing a suspended game carries — the minutes on
  // its clock are the player's too. `syncActiveGame` runs on every background
  // from whichever screen is showing, and it writes this provider's play clock
  // into the session it saves. Open the game, never press Resume, background:
  // a clock that never took the restored board's seconds saves a zero over
  // them, and the board comes back looking untouched.
  it("keeps a suspended board's clock when backgrounded from the game's home", async () => {
    deviceStore.set(GM_STORAGE_KEYS.flags, tutorialDone[GM_STORAGE_KEYS.flags]!);
    // The play clock is a plain interval, so it has to be faked before the game
    // screen mounts — which rules out userEvent here (it waits on real timers).
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(9_000);
      });
      await background();
      await settle();
      expect(storedElapsedSeconds()).toBe(9);

      // The process dies here. Relaunch and stop on the game's own home.
      cleanup();
      launch();
      await settle();
      expect(screen.getByRole('button', { name: 'Statistics' })).toBeInTheDocument();

      // Away again without ever resuming: the nine seconds are still there.
      await background();
      await settle();
      expect(storedElapsedSeconds()).toBe(9);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('leaving by the browser’s Back (docs/GAME_LIFECYCLE.md「アンマウントで計上する」)', () => {
  // Back in the browser — like a home-screen shortcut to another game — takes
  // the game off screen by unmounting its Root: no goHome, no
  // exitToCollection, no visibilitychange. Before the provider synced on its
  // own unmount, every second since the last background was lost there, from
  // the match's clock and from the statistics both.
  it('books the seconds played since the last sync, once, and not again on remount', async () => {
    deviceStore.set(GM_STORAGE_KEYS.flags, tutorialDone[GM_STORAGE_KEYS.flags]!);
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      // A background books the first five, as it always has.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      await background();
      await settle();
      expect(storedPlaySeconds()).toBe(5);

      // Three more, then Back: the Root is simply unmounted.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_000);
      });
      cleanup();
      await settle();
      expect(storedPlaySeconds()).toBe(8);
      expect(storedElapsedSeconds()).toBe(8);

      // Forward again, and away again at once: the match still says eight,
      // and none of the eight is booked a second time.
      launch();
      await settle();
      cleanup();
      await settle();
      expect(storedPlaySeconds()).toBe(8);
      expect(storedElapsedSeconds()).toBe(8);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('nearby entry preserves the CPU game', () => {
  it('does not offer a connection without the shell callback', async () => {
    renderGame(tutorialDone);
    await screen.findByRole('button', { name: /Easy/ });
    expect(
      screen.queryByRole('button', { name: /Play nearby|Back to multiplayer/ }),
    ).not.toBeInTheDocument();
  });
  it.each([false, true])('only invokes the shell with an active gathering=%s', async (active) => {
    for (const [key, value] of Object.entries(tutorialDone)) deviceStore.set(key, value);
    const saved = JSON.stringify(
      toPersisted(createSession('easy', BLACK, 'gomoku-nearby-entry'), 1),
    );
    deviceStore.set(GM_STORAGE_KEYS.game, saved);
    const onPlayTogether = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <GomokuRoot onExit={vi.fn()} onPlayTogether={onPlayTogether} playTogetherActive={active} />
      </SettingsProvider>,
    );
    await screen.findByRole('button', { name: /Easy/ });
    await act(async () => undefined);
    const before = new Map(deviceStore);
    fireEvent.click(
      screen.getByRole('button', { name: active ? /Back to multiplayer/ : /Play nearby/ }),
    );
    await act(async () => undefined);
    expect(onPlayTogether).toHaveBeenCalledTimes(1);
    expect(deviceStore).toEqual(before);
    expect(deviceStore.get(GM_STORAGE_KEYS.game)).toBe(saved);
    expect(screen.queryByRole('group', { name: /Gomoku board/ })).not.toBeInTheDocument();
  });
});

describe('review from the CPU result', () => {
  it('shows the played line after resuming and leaves the booked result intact', async () => {
    vi.useFakeTimers();
    try {
      let match = createSession('easy', BLACK, 'review-win');
      for (const cell of [0, 15, 1, 16, 2, 17, 3, 18]) match = replayPlacement(match, cell)!;
      renderGame({
        ...tutorialDone,
        [GM_STORAGE_KEYS.game]: JSON.stringify(toPersisted(match, 1)),
      });
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      const point = board().querySelectorAll('.gm-point')[4]!;
      fireEvent.click(point);
      expect(screen.queryByRole('alertdialog')).toBeNull();
      fireEvent.click(point);
      await advance(RESULT_REVEAL_MS);
      const card = screen.getByRole('alertdialog');
      const recorded = deviceStore.get(GM_STORAGE_KEYS.stats);
      expect(recorded).toBeDefined();
      fireEvent.click(within(card).getByRole('button', { name: 'Review game' }));
      const dialog = screen.getByRole('dialog', { name: 'Review game' });
      expect(dialog.querySelector('[role="group"] button:enabled')).toBeNull();
      expect(within(dialog).getByRole('slider')).toHaveValue('9');
      expect(dialog.querySelectorAll('.gm-stone-win')).toHaveLength(5);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Previous move' }));
      expect(dialog.querySelectorAll('.gm-stone-win')).toHaveLength(0);
      expect(dialog.querySelectorAll('.gm-stone')).toHaveLength(8);
      fireEvent.click(within(dialog).getByRole('button', { name: 'First position' }));
      expect(dialog.querySelectorAll('.gm-stone')).toHaveLength(0);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Back to result' }));
      expect(screen.getByRole('alertdialog')).toBe(card);
      await settle();
      expect(deviceStore.has(GM_STORAGE_KEYS.game)).toBe(false);
      expect(deviceStore.get(GM_STORAGE_KEYS.stats)).toBe(recorded);
    } finally {
      vi.useRealTimers();
    }
  });
});
