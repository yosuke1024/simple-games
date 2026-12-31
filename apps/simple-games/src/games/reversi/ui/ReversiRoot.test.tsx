import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESULT_REVEAL_MS } from '@/ui/useResultReveal';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import {
  applyCpuMove,
  applyPlayerMove,
  BLACK,
  createSession,
  restoreSession,
  decodeBoard,
} from '../game';
import { toPersisted } from '../storage/gamePersistence';
import { RV_STORAGE_KEYS, type PersistedGame, type Stats } from '../storage/schemas';
import { CPU_DELAY_MS } from '../state/GameContext';
import { ReversiRoot } from './ReversiRoot';

/**
 * A stand-in for the device store. The `kv` prop below is a load-side seam
 * only — saves always go to Capacitor Preferences — so the tests that read
 * back what a save actually wrote stand behind both.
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
      <ReversiRoot onExit={onExit} kv={createMemoryKV(initial)} />
    </SettingsProvider>,
  );
  return { onExit };
}

/**
 * A launch through the ordinary door: a tile on the collection, or the web
 * address. It stands against the device store, the way a player's phone does.
 */
function launchFromCollection() {
  const onExit = vi.fn();
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <ReversiRoot onExit={onExit} />
    </SettingsProvider>,
  );
  return onExit;
}

/** The same store, entered by the other door. */
function launchFromShortcut() {
  const onExit = vi.fn();
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <ReversiRoot onExit={onExit} entry="shortcut" />
    </SettingsProvider>,
  );
  return onExit;
}

/** Lets the local reads and the saves they trigger resolve (they are promises,
 * not timers, so this works under fake timers too). */
const settle = () => act(async () => undefined);

/**
 * Winds this file's clock on and lets React answer it.
 *
 * The CPU's move is armed on a real `setTimeout` and the search runs inside it
 * (§5, state/GameContext.tsx `CPU_DELAY_MS`), so a test that waits for one on
 * the wall clock is waiting for 450ms of product delay plus however long a busy
 * runner takes to get round to it — against `waitFor`'s default budget of
 * 1000ms. That is issue #158's "CPU 探索・timeout 系" candidate, and a bigger
 * budget is not the answer: SUDOKU_RULES.md「予算は仕事量で門にする」already
 * settled that a shared runner's wall clock measures the runner, not the work.
 * The tests below own the clock and step it themselves, so the reply lands on
 * the beat the rules give it, on any machine.
 *
 * They drive the screen with `fireEvent` rather than `userEvent` for the same
 * reason the clock tests below already do: userEvent's async wrapper drains
 * itself through a real 0ms timeout, which a stopped clock never fires.
 */
const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

/** The app goes to background. Android may kill it without another event. */
function background() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  Reflect.deleteProperty(document, 'visibilityState');
}

/** Total play seconds as they survive on disk (§8). */
function storedPlaySeconds(): number {
  const raw = deviceStore.get(RV_STORAGE_KEYS.stats);
  return raw === undefined ? 0 : (JSON.parse(raw) as Stats).totalPlaySeconds;
}

/** The match's own clock as it survives on disk (§9). */
function storedElapsedSeconds(): number {
  const raw = deviceStore.get(RV_STORAGE_KEYS.game);
  return raw === undefined ? 0 : (JSON.parse(raw) as PersistedGame).elapsedSeconds;
}

const tutorialDone = {
  [RV_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
};

const savedGame = {
  ...tutorialDone,
  [RV_STORAGE_KEYS.game]: JSON.stringify(
    toPersisted(createSession('easy', BLACK, 'reversi-uitest'), 1),
  ),
};

/** Quick Rules behind the player, the way every launch after the first finds them. */
function taughtAlready() {
  deviceStore.set(RV_STORAGE_KEYS.flags, tutorialDone[RV_STORAGE_KEYS.flags]!);
}

const board = () => screen.getByRole('group', { name: /Reversi board/ });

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
  it('shows Quick Rules and deals a board right after (§10)', async () => {
    const user = userEvent.setup();
    renderGame();

    expect(await screen.findByText('Trap discs to turn them')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('No move? Play passes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Most discs wins')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));

    // Sixty-four squares, every one of them announced, and the opening's
    // four discs on them (§1).
    expect(within(board()).getAllByRole('button')).toHaveLength(64);
    expect(board().querySelectorAll('.rv-disc')).toHaveLength(4);
    expect(screen.getByText(/You\s*2/)).toBeInTheDocument();
    expect(screen.getByText(/CPU\s*2/)).toBeInTheDocument();
  });
});

describe('Quick Rules shown again over a suspended match (§9)', () => {
  it('resumes that match on Start Playing, rather than replace it unasked', async () => {
    const user = userEvent.setup();
    // The flags record is gone while a match is suspended in `rv.saveGame`:
    // the two are separate records, and an unreadable flag fails closed to
    // "not taught yet" (§9). The match has a move each in it, and the turn
    // back with the player.
    const opening = createSession('easy', BLACK, 'reversi-uitest');
    const mine = applyPlayerMove(opening, 2 * 8 + 3)!.session; // row 3, column 4
    const played = applyCpuMove(mine)!.session;
    renderGame({ [RV_STORAGE_KEYS.game]: JSON.stringify(toPersisted(played, 1)) });

    expect(await screen.findByText('Trap discs to turn them')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));
    await settle();

    // The position that was left: six discs, and the player to move.
    expect(board().querySelectorAll('.rv-disc')).toHaveLength(6);
    expect(screen.getByText('Your turn')).toBeInTheDocument();
    // Resumed, not started: no new board over the slot, no play counted, and
    // the suspended match not finalized (§8).
    expect(deviceStore.get(RV_STORAGE_KEYS.game)).toBeUndefined();
    expect(deviceStore.get(RV_STORAGE_KEYS.stats)).toBeUndefined();
  });
});

describe('playing', () => {
  it('offers only the legal squares, and marks them (§2, §7)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await user.click(await screen.findByRole('button', { name: /Easy/ }));

    // Black's four opening moves — and nothing else is pressable.
    const enabled = within(board())
      .getAllByRole('button')
      .filter((cell) => !(cell as HTMLButtonElement).disabled);
    expect(enabled).toHaveLength(4);
    expect(board().querySelectorAll('.rv-legal-dot')).toHaveLength(4);
    // Help is Undo and the dots; there is no move being suggested (§7).
    expect(screen.queryByRole('button', { name: /hint/i })).not.toBeInTheDocument();
  });

  it('turns the discs it traps, and takes the move back (§2, §6)', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: 'Row 3, column 4: your move' }));
      // One disc more on the board — the one placed. The disc it trapped was
      // already there and only changed colour, which the counts report: black
      // gains the placed disc and the turned one, white loses one (§2).
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(5);
      expect(screen.getByText(/You\s*4/)).toBeInTheDocument();
      expect(screen.getByText(/CPU\s*1/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();

      // The CPU answers on a timer (§5). Undo comes back either way, so the
      // reply is put on the board first — otherwise "takes the move back"
      // would be satisfied by a run where there was nothing to take back but
      // the player's own move.
      await advance(CPU_DELAY_MS);
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(6);

      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(screen.getByText(/You\s*2/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no clock while playing (§11)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await user.click(await screen.findByRole('button', { name: /Easy/ }));

    // Nothing on screen is formatted as a running time.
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
      // Black opens, and black is the CPU now: the opening move arrives on its
      // own timer and the board is not the player's to touch until it lands.
      expect(screen.getByText('CPU is thinking…')).toBeInTheDocument();
      await advance(CPU_DELAY_MS - 1);
      expect(screen.getByText('CPU is thinking…')).toBeInTheDocument();
      await advance(1);
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(5);
      expect(screen.getByText('Your turn')).toBeInTheDocument();
      // The counts are told from the player's side whichever colour that is.
      expect(screen.getByText(/You\s*1/)).toBeInTheDocument();
      expect(screen.getByText(/CPU\s*4/)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('leaves the match in progress on the colour it started with', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);

    // The saved match was started as black; flipping the preference is about
    // the next one and must not change this board's sides.
    await user.click(await screen.findByRole('radio', { name: 'White · second' }));
    await user.click(screen.getByRole('button', { name: /Easy/ }));
    expect(screen.getByText('Your turn')).toBeInTheDocument();
    expect(screen.getByText(/You\s*2/)).toBeInTheDocument();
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

  it('reports a record per opponent, and no streak (§8)', async () => {
    const user = userEvent.setup();
    renderGame(tutorialDone);
    await user.click(await screen.findByRole('button', { name: 'Statistics' }));

    expect(screen.getAllByText('Games played')).toHaveLength(3);
    expect(screen.getAllByText('Wins')).toHaveLength(3);
    expect(screen.getAllByText('Draws')).toHaveLength(3);
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
  });
});

/* Keyboard input is an adapter over the same tap handlers (issue #93): this
   checks board state the Undo button also produces, never a keyboard-only
   behaviour. */
describe('keyboard (issue #93)', () => {
  it('Ctrl+Z takes the move back, same as the Undo button', async () => {
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      fireEvent.click(screen.getByRole('button', { name: 'Row 3, column 4: your move' }));
      // The reply first, so this takes back the same pair the button does.
      await advance(CPU_DELAY_MS);
      expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();

      fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
      expect(screen.getByText(/You\s*2/)).toBeInTheDocument();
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
    taughtAlready();
    // The play clock is a plain interval, so it has to be faked before the game
    // screen mounts — which rules out userEvent here (it waits on real timers).
    vi.useFakeTimers();
    try {
      launchFromCollection();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(9_000);
      });
      background();
      await settle();
      expect(storedElapsedSeconds()).toBe(9);

      // The process dies here. Relaunch and stop on the game's own home.
      cleanup();
      launchFromCollection();
      await settle();
      expect(screen.getByRole('button', { name: 'Statistics' })).toBeInTheDocument();

      // Away again without ever resuming: the nine seconds are still there.
      background();
      await settle();
      expect(storedElapsedSeconds()).toBe(9);
    } finally {
      vi.useRealTimers();
    }
  });
});

/**
 * A pinned home-screen shortcut, and what Reversi does about it (issue #113).
 * The shell says only which door was used; every decision below is this
 * game's, taken from its own single save slot (§9).
 */
describe('a home-screen shortcut', () => {
  /**
   * Leaves one match suspended the way a player does: start it, play a move,
   * walk away. The move matters — it makes the saved position one a fresh
   * board could not be mistaken for.
   *
   * The reply is half of what gets saved, so this helper runs on its own fake
   * clock (issue #158) and hands real timers back before the launch under test.
   */
  async function suspendAnEasyMatch() {
    vi.useFakeTimers();
    try {
      taughtAlready();
      launchFromCollection();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 3, column 4: your move' }));
      // The CPU answers on its own timer (§5), and the reply is part of what
      // gets saved: one more disc, and the turn back with the player.
      await advance(CPU_DELAY_MS);
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(6);
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();
      cleanup();
    } finally {
      vi.useRealTimers();
    }
  }

  const maybeBoard = () => screen.queryByRole('group', { name: /Reversi board/ });
  const opponentList = () => screen.queryByRole('button', { name: /Easy/ });

  it('opens the suspended match straight onto its board', async () => {
    await suspendAnEasyMatch();

    launchFromShortcut();
    await settle();

    // The position that was saved, not a new one: six discs and the move.
    expect(maybeBoard()).toBeInTheDocument();
    expect(board().querySelectorAll('.rv-disc')).toHaveLength(6);
    expect(screen.getByText('Your turn')).toBeInTheDocument();
    expect(opponentList()).not.toBeInTheDocument();
  });

  it('leaves the board for this game’s home, not the collection', async () => {
    const user = userEvent.setup();
    await suspendAnEasyMatch();

    const onExit = launchFromShortcut();
    await settle();
    expect(maybeBoard()).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Home' }));

    // One step back from a board is this game's home, whichever door the
    // board was reached through: the way in did not add a screen to undo.
    expect(opponentList()).toBeInTheDocument();
    expect(onExit).not.toHaveBeenCalled();
  });

  /**
   * The one thing a shortcut can now do that no other launch could: put a
   * board on screen with the CPU to move, and let its search run without a
   * tap in this launch at all (docs/GAME_LIFECYCLE.md「CPU 探索」).
   *
   * It is reachable the moment a player taps a move and walks away inside the
   * CPU's 450ms (§5) — a real thing to do, and the save keeps the turn where
   * it was. Fake timers hold that gap open rather than racing it.
   */
  it('resumes a match the CPU was to move in, and lets it play', async () => {
    taughtAlready();
    vi.useFakeTimers();
    try {
      launchFromCollection();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Row 3, column 4: your move' }));
      // Away before the reply lands: the saved position has the CPU to move.
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();
      cleanup();

      launchFromShortcut();
      await settle();

      expect(maybeBoard()).toBeInTheDocument();
      expect(screen.getByText('CPU is thinking…')).toBeInTheDocument();
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(5);

      // The same one timer the home's Resume arms, on the same delay.
      await advance(CPU_DELAY_MS);

      expect(screen.getByText('Your turn')).toBeInTheDocument();
      expect(board().querySelectorAll('.rv-disc')).toHaveLength(6);
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the home screen when nothing is suspended', async () => {
    taughtAlready();
    launchFromShortcut();
    await settle();

    // Nothing to come back to, so a shortcut is just a way into the game —
    // and starting a match nobody asked for would spend a play (§8).
    expect(maybeBoard()).not.toBeInTheDocument();
    expect(opponentList()).toBeInTheDocument();
  });

  it('is the only door that resumes: a tile on the collection still opens the home', async () => {
    await suspendAnEasyMatch();

    launchFromCollection();
    await settle();

    expect(maybeBoard()).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Easy.*Resume/ })).toBeInTheDocument();
  });

  it('teaches the game first on a launch that has never seen Quick Rules', async () => {
    await suspendAnEasyMatch();
    // The flags record is the one that can come back unreadable while the
    // match survives; the validator fails closed to "not taught yet" (§9), and
    // a shortcut must not turn that into a way past Quick Rules (§10).
    deviceStore.delete(RV_STORAGE_KEYS.flags);

    launchFromShortcut();

    expect(await screen.findByText('Trap discs to turn them')).toBeInTheDocument();
    expect(maybeBoard()).not.toBeInTheDocument();
  });

  // Play five seconds, background the app, let Android kill it, come back
  // through the shortcut. A board that is on screen from the first render
  // never went through `activate`, so it has to seed the same two clocks that
  // call does — the save's own seconds must not go backwards, and they must
  // not be booked into the statistics twice (§8, §9).
  it('does not book the resumed match’s play seconds a second time', async () => {
    taughtAlready();
    // The play clock is a plain interval, so it has to be faked before the
    // game screen mounts — which rules out userEvent here (it waits on real
    // timers).
    vi.useFakeTimers();
    try {
      launchFromCollection();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      act(() => vi.advanceTimersByTime(5_000));
      background();
      await settle();
      expect(storedPlaySeconds()).toBe(5);
      expect(storedElapsedSeconds()).toBe(5);

      // The process dies here; nothing else runs. The shortcut is the next
      // thing that happens.
      cleanup();
      launchFromShortcut();
      await settle();
      expect(maybeBoard()).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(3_000));
      background();
      await settle();
      // Eight seconds of play, counted once, and still eight on the match
      // itself: the restored five are neither lost nor counted again.
      expect(storedPlaySeconds()).toBe(8);
      expect(storedElapsedSeconds()).toBe(8);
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
    taughtAlready();
    vi.useFakeTimers();
    try {
      launchFromCollection();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      // A background books the first five, as it always has.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      background();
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
      launchFromCollection();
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
      toPersisted(createSession('easy', BLACK, 'reversi-nearby-entry'), 1),
    );
    deviceStore.set(RV_STORAGE_KEYS.game, saved);
    const onPlayTogether = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <ReversiRoot onExit={vi.fn()} onPlayTogether={onPlayTogether} playTogetherActive={active} />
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
    expect(deviceStore.get(RV_STORAGE_KEYS.game)).toBe(saved);
    expect(screen.queryByRole('group', { name: /Reversi board/ })).not.toBeInTheDocument();
  });
});

describe('review from the CPU result', () => {
  it('shows the played line after resuming and leaves the booked result intact', async () => {
    vi.useFakeTimers();
    try {
      // Two empty corners. Each brackets a single white disc, and White
      // must pass after the first. The old save has no earlier placements.
      const before = decodeBoard('02111111' + '1'.repeat(48) + '02111111')!;
      const match = restoreSession({
        ...createSession('easy', BLACK, 'review-pass'),
        board: before,
        moveCount: 58,
      });
      renderGame({
        ...tutorialDone,
        [RV_STORAGE_KEYS.game]: JSON.stringify(toPersisted(match, 1)),
      });
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));
      const cells = board().querySelectorAll('.rv-cell');
      fireEvent.click(cells[0]!);
      fireEvent.click(cells[56]!);
      await advance(RESULT_REVEAL_MS);
      const card = screen.getByRole('alertdialog');
      const recorded = deviceStore.get(RV_STORAGE_KEYS.stats);
      expect(recorded).toBeDefined();
      fireEvent.click(within(card).getByRole('button', { name: 'Review game' }));
      const dialog = screen.getByRole('dialog', { name: 'Review game' });
      expect(dialog.querySelector('[role="group"] button:enabled')).toBeNull();
      const slider = within(dialog).getByRole('slider');
      expect(slider).toHaveValue('60');
      expect(slider).toHaveAttribute('min', '58');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Previous move' }));
      expect(within(dialog).getByText('CPU passes')).toBeVisible();
      expect(dialog.querySelectorAll('.rv-disc-flip')).toHaveLength(1);
      expect(dialog.querySelectorAll('.rv-disc-white')).toHaveLength(1);
      fireEvent.click(within(dialog).getByRole('button', { name: 'First position' }));
      expect(within(dialog).getByText('Position at resume')).toBeVisible();
      expect(dialog.querySelectorAll('.rv-disc-white')).toHaveLength(2);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Back to result' }));
      expect(screen.getByRole('alertdialog')).toBe(card);
      await settle();
      expect(deviceStore.has(RV_STORAGE_KEYS.game)).toBe(false);
      expect(deviceStore.get(RV_STORAGE_KEYS.stats)).toBe(recorded);
    } finally {
      vi.useRealTimers();
    }
  });
});
