/**
 * The shell while a game view has no mounted game (issue #120): a chunk
 * still loading, a chunk that failed, and the settings screen — the same
 * "who owns the screen" question App.shortcut.test.tsx asks for a mounted
 * game, asked here for the three states where nothing has mounted yet.
 *
 * Two contracts from the issue:
 *
 * - **No flash for a fast load.** Loading a bundled chunk normally finishes
 *   in a frame or two; GameLoadingFallback.test.tsx pins the component's own
 *   200ms gate in isolation. This file pins the same promise through the
 *   real wiring in App.tsx and app/lazyRoots.ts. Only the import is stubbed.
 * - **Hardware back follows ownership.** App.tsx keeps exactly one
 *   `backButton` listener registered at a time (docs/ARCHITECTURE.md「ハード
 *   ウェア戻るボタン」). While a game is showing but nothing has mounted —
 *   loading, or failed — the shell itself registers none; ownership sits
 *   with `useHardwareBackExit` inside the fallback or the error screen
 *   (ui/useHardwareBackExit.ts). Settings uses that same hook and decides
 *   whether to cancel a pending confirmation or leave the screen. Nobody
 *   has ever pinned that the collection reclaims sole ownership the moment
 *   any of these three screens gives it back — that hand-off is this file's
 *   subject.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAMES, type GameRootProps } from './registry';
import { resetLazyRoot } from './lazyRoots';
import { shortcutUrlFor } from './shortcutLaunch';

const { capacitorMock, appMock, loader } = vi.hoisted(() => {
  type Listener = (event: unknown) => void;
  // Each call is its own subscription, the way Capacitor's real event
  // emitter behaves — keyed by a fresh object per call, not by the listener
  // function itself. The loading fallback and the load-error screen are both
  // handed the shell's own `exitGame`, the very same function reference
  // (App.tsx), so a Set<Listener> would dedupe their two registrations into
  // one and a single remove() would silently drop both.
  type Registration = { listener: Listener };
  const listeners = new Map<string, Set<Registration>>();
  return {
    capacitorMock: { platform: 'android' },
    appMock: {
      listeners,
      /** Delivers one plugin event to every listener the shell registered for it. */
      fire(name: string, event: unknown) {
        for (const { listener } of [...(listeners.get(name) ?? [])]) listener(event);
      },
      App: {
        addListener: vi.fn((name: string, listener: Listener) => {
          if (!listeners.has(name)) listeners.set(name, new Set());
          const registration: Registration = { listener };
          listeners.get(name)!.add(registration);
          return Promise.resolve({
            remove: () => {
              listeners.get(name)?.delete(registration);
            },
          });
        }),
        minimizeApp: vi.fn(() => Promise.resolve()),
        exitApp: vi.fn(() => Promise.resolve()),
        // The settings screen shows the app's version on native.
        getInfo: vi.fn(() => Promise.resolve({ version: '0.0.0' })),
      },
    },
    // What every game's chunk import becomes here — programmed per test, so
    // a case can hold it pending, resolve it, or reject it on command.
    loader: vi.fn<(id: string) => Promise<{ default: ComponentType<GameRootProps> }>>(),
  };
});

vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => capacitorMock.platform !== 'web',
      getPlatform: () => capacitorMock.platform,
    },
  };
});

vi.mock('@capacitor/app', () => ({ App: appMock.App }));

// Closing a game releases the shared audio context — the visible edge of "the
// shell tore the game down" that the failed-chunk case (D) can point at, the
// same signal App.shortcut.test.tsx reads for a game that loaded normally.
vi.mock('../services/sound', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/sound')>()),
  releaseSound: vi.fn(),
}));

import { releaseSound } from '../services/sound';
import { SettingsProvider } from '../state/SettingsContext';
import { settingsSchema } from '../storage/schemas';
import { resetRecentGamesForTesting } from './recentGames';
import { App } from './App';

/** The stub a resolved chunk hands back — shows the door it was told (issue #113). */
function makeStubGameRoot(id: string) {
  return function StubGameRoot({
    onExit,
    entry,
  }: {
    onExit: () => void;
    entry?: 'collection' | 'shortcut';
  }) {
    return (
      <div>
        <p>{`playing ${id}`}</p>
        <p data-testid="entry">{entry ?? 'none'}</p>
        <button type="button" onClick={onExit}>
          All games
        </button>
      </div>
    );
  };
}

function renderShell() {
  return render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <App />
    </SettingsProvider>,
  );
}

const openSudoku = () => fireEvent.click(screen.getByRole('button', { name: 'Sudoku' }));
const collectionHeading = () => screen.getByRole('heading', { name: 'Simple Games' });

/**
 * Lets a promise-driven state update (a resolved/rejected loader, a removed
 * plugin-listener handle) land before the next assertion, without a sleep.
 *
 * Enough by construction rather than by tick count: `act` awaits the callback,
 * flushes React's queue, then keeps re-flushing behind a macrotask until React
 * has nothing left (react/act). Any chain of already-resolved promises, and the
 * renders they schedule, has therefore settled by the time this resolves; the
 * two ticks inside only put the first flush after the loader's own `.then`.
 */
const flushMicrotasks = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

beforeEach(() => {
  capacitorMock.platform = 'android';
  appMock.listeners.clear();
  appMock.App.addListener.mockClear();
  appMock.App.minimizeApp.mockClear();
  vi.mocked(releaseSound).mockClear();
  loader.mockReset();
  for (const game of GAMES.filter((game) => game.id === 'sudoku' || game.id === 'reversi')) {
    resetLazyRoot(game.id);
    vi.spyOn(game, 'loadRoot').mockImplementation(() => loader(game.id));
  }
  // Otherwise a game this file opened earlier still sits in the "Recently
  // played" row (app/recentGames.ts's cache is in memory, not just storage),
  // and the tile this file is about would then match twice.
  resetRecentGamesForTesting();
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  vi.useRealTimers();
  window.history.replaceState(null, '', '/');
  try {
    window.localStorage.clear();
  } catch {
    // jsdom without a storage implementation: nothing to clear.
  }
});

describe('the loading indicator (no flash while a chunk loads)', () => {
  it('removes the title stylesheet selector before the collection measures the returning tile', async () => {
    loader.mockImplementation((id) => Promise.resolve({ default: makeStubGameRoot(id) }));
    renderShell();
    openSudoku();
    await flushMicrotasks();
    expect(document.documentElement.dataset.game).toBe('sudoku');
    const measured: (string | undefined)[] = [];
    const original = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.matches('.game-sections [data-game-id="sudoku"]')) {
        measured.push(document.documentElement.dataset.game);
      }
      return original.call(this);
    });
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    expect(measured.length).toBeGreaterThan(0);
    expect(measured.every((game) => game === undefined)).toBe(true);
  });

  it('never shows "Loading…" for a chunk that resolves at once', async () => {
    loader.mockImplementation((id) => Promise.resolve({ default: makeStubGameRoot(id) }));
    renderShell();

    openSudoku();
    // The instant the tile is tapped, the shell has already swapped in the
    // fallback — this is the moment a flash would show if the gate did not
    // hold it back.
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();

    await flushMicrotasks();
    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('shows the text only once the load has genuinely kept the player waiting', async () => {
    let resolveLoad: ((mod: { default: ComponentType<GameRootProps> }) => void) | undefined;
    loader.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    );
    vi.useFakeTimers();
    renderShell();

    fireEvent.click(screen.getByRole('button', { name: 'Sudoku' }));

    act(() => {
      vi.advanceTimersByTime(199);
    });
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByText('Loading…')).toBeInTheDocument();

    await act(async () => {
      resolveLoad!({ default: makeStubGameRoot('sudoku') });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('can leave a slow load on screen, and a late resolution cannot replace the next game', async () => {
    let finish!: (module: { default: ComponentType<GameRootProps> }) => void;
    loader
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockImplementation((id) => Promise.resolve({ default: makeStubGameRoot(id) }));
    vi.useFakeTimers();
    renderShell();
    openSudoku();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(collectionHeading()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reversi' }));
    await flushMicrotasks();
    expect(screen.getByText('playing reversi')).toBeInTheDocument();
    await act(async () => finish({ default: makeStubGameRoot('sudoku') }));
    expect(screen.getByText('playing reversi')).toBeInTheDocument();
    expect(screen.queryByText('playing sudoku')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Sudoku' })[0]!);
    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('joins a pending import when the same game is chosen again', async () => {
    let finish!: (module: { default: ComponentType<GameRootProps> }) => void;
    loader.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    renderShell();
    openSudoku();
    await flushMicrotasks();
    act(() => appMock.fire('backButton', {}));
    fireEvent.click(screen.getAllByRole('button', { name: 'Sudoku' })[0]!);
    await act(async () => finish({ default: makeStubGameRoot('sudoku') }));
    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    expect(loader).toHaveBeenCalledOnce();
  });
});

describe('a failed chunk', () => {
  it('explains the focused way out and takes Escape back to the correct tile', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader.mockRejectedValue(new Error('chunk missing'));
    renderShell();
    openSudoku();
    await flushMicrotasks();
    const exit = screen.getByRole('button', { name: 'All games' });
    expect(exit).toHaveFocus();
    expect(exit).toHaveAccessibleDescription('The game could not be loaded.');
    fireEvent.keyDown(exit, { key: 'Escape', repeat: true });
    expect(exit).toHaveFocus();
    fireEvent.keyDown(exit, { key: 'Escape' });
    expect(document.querySelector('.game-sections [data-game-id="sudoku"]')).toHaveFocus();
  });

  it('lets a shortcut open a different game even if the previous game failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader
      .mockRejectedValueOnce(new Error('chunk missing'))
      .mockImplementation((id) => Promise.resolve({ default: makeStubGameRoot(id) }));
    renderShell();
    openSudoku();
    await flushMicrotasks();
    expect(screen.getByText('The game could not be loaded.')).toBeInTheDocument();
    act(() => appMock.fire('appUrlOpen', { url: shortcutUrlFor('reversi') }));
    await flushMicrotasks();
    expect(screen.getByText('playing reversi')).toBeInTheDocument();
    expect(screen.getByTestId('entry')).toHaveTextContent('shortcut');
  });

  it('shows the error screen, and "All games" tears the game down like any other exit', async () => {
    // The boundary's own console.error (and React's matching log for the
    // same thrown error) are the expected shape of this case, not a defect.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader.mockImplementation(() => Promise.reject(new Error('chunk missing')));
    renderShell();

    openSudoku();
    await flushMicrotasks();
    expect(screen.getByText('The game could not be loaded.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All games' }));

    expect(collectionHeading()).toBeInTheDocument();
    // The new recent row is a second copy. Back belongs to the original tile.
    expect(document.activeElement).toBe(
      document.querySelector('.game-sections [data-game-id="sudoku"]'),
    );
    expect(releaseSound).toHaveBeenCalledTimes(1);
  });

  it('lets "Try again" in by the ordinary door once the chunk actually loads', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader
      .mockImplementationOnce(() => Promise.reject(new Error('chunk missing')))
      .mockImplementationOnce((id) => Promise.resolve({ default: makeStubGameRoot(id) }));
    renderShell();

    openSudoku();
    await flushMicrotasks();
    expect(screen.getByText('The game could not be loaded.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    // A retry asks the loader again, without replaying the failure.
    await flushMicrotasks();
    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    expect(screen.getByTestId('entry')).toHaveTextContent('collection');
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe('the hardware back button while no game is mounted', () => {
  it('during a load: the fallback owns it, then the collection takes it back', async () => {
    let resolveLoad: ((mod: { default: ComponentType<GameRootProps> }) => void) | undefined;
    loader.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    );
    renderShell();
    await screen.findByRole('heading', { name: 'Simple Games' });

    openSudoku();
    // The collection's own listener is still registered until its unmount
    // cleanup runs (a promise resolution, App.tsx), and the fallback's is
    // added the moment it mounts — both land in the same commit.
    await flushMicrotasks();
    expect(appMock.listeners.get('backButton')?.size).toBe(1);

    act(() => appMock.fire('backButton', {}));

    expect(collectionHeading()).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();

    await flushMicrotasks();
    expect(appMock.listeners.get('backButton')?.size).toBe(1);

    // Nothing left pending: the chunk resolving after the exit must not
    // throw or resurrect the game.
    await act(async () => {
      resolveLoad?.({ default: makeStubGameRoot('sudoku') });
    });
  });

  it('after a failure: the error screen owns it instead of the OS', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loader.mockImplementation(() => Promise.reject(new Error('chunk missing')));
    renderShell();
    await screen.findByRole('heading', { name: 'Simple Games' });

    openSudoku();
    await flushMicrotasks();
    expect(screen.getByText('The game could not be loaded.')).toBeInTheDocument();
    await flushMicrotasks();
    expect(appMock.listeners.get('backButton')?.size).toBe(1);

    act(() => appMock.fire('backButton', {}));

    expect(collectionHeading()).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
  });

  it('cancels a destructive question in Settings before leaving Settings', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await flushMicrotasks();
    const reset = screen.getByRole('button', { name: 'Reset Local Data' });
    reset.focus();
    fireEvent.click(reset);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(document.querySelector('.settings-screen')).toHaveAttribute('inert');
    expect(appMock.listeners.get('backButton')?.size).toBe(1);
    act(() => appMock.fire('backButton', {}));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(reset).toHaveFocus();
    expect(document.querySelector('.settings-screen')).not.toHaveAttribute('inert');
    act(() => appMock.fire('backButton', {}));
    expect(collectionHeading()).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
  });

  it('closes the active favorite search before leaving Settings without taking a second listener', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await flushMicrotasks();
    const toggle = screen.getByRole('button', { name: 'Favorites' });
    fireEvent.click(toggle);
    const search = screen.getByRole('searchbox');
    search.focus();
    fireEvent.change(search, { target: { value: 'chess' } });
    expect(appMock.listeners.get('backButton')?.size).toBe(1);
    act(() => appMock.fire('backButton', {}));
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox')).toBeNull();
    act(() => appMock.fire('backButton', {}));
    expect(collectionHeading()).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
  });

  it('on the settings screen: it returns to the collection, which then owns back alone', async () => {
    renderShell();
    await screen.findByRole('heading', { name: 'Simple Games' });

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    // Same hand-off as leaving a game: the collection's listener is removed
    // by a promise callback, and settings' replacement is added synchronously
    // in the same commit — only after that microtask lands is there one.
    await flushMicrotasks();
    expect(appMock.listeners.get('backButton')?.size).toBe(1);

    act(() => appMock.fire('backButton', {}));

    expect(collectionHeading()).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();

    // The shell removed its own listener on the way out, leaving only the
    // collection's — not two owners quietly stacked on top of each other.
    await flushMicrotasks();
    expect(appMock.listeners.get('backButton')?.size).toBe(1);
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus();
  });
});
