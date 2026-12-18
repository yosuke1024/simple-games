import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useCallback, useContext, useEffect, useState } from 'react';
import { OnlinePlayContext } from '../ui/onlinePlayBridge';
import type { OnlineLaunchContext, OnlineStatusSnapshot } from '../ui/clubOnlineBridge';
import type { ClubRootProps } from '../ui/clubBridge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameRootProps } from './registry';
import type { NearbyGameId } from './nearbyGate';

const state = vi.hoisted(() => ({
  platform: 'android' as 'android' | 'ios' | 'web',
  loaded: vi.fn(),
  mounted: vi.fn(),
  unmounted: vi.fn(),
  stopped: vi.fn(),
  cleared: vi.fn(async () => {}),
  stopBarrier: null as Promise<void> | null,
  shouldPromptReview: vi.fn(() => false),
  onlineStatus: null as null | ((value: OnlineStatusSnapshot) => void),
  notificationReturn: null as null | (() => void),
}));
vi.mock('./clubGate', async (original) => ({
  ...(await original<typeof import('./clubGate')>()),
  loadClubForEntry: async () => ({
    ClubRoot: OnlineClub,
    createBridge: () => ({ sendResult: async () => [] }),
  }),
}));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => state.platform !== 'web',
      getPlatform: () => state.platform,
    },
  };
});
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: () => Promise.resolve({ remove: () => undefined }),
    minimizeApp: vi.fn(),
    getInfo: async () => ({ version: 'test' }),
  },
}));
vi.mock('../services/review', async (original) => ({
  ...(await original<typeof import('../services/review')>()),
  shouldPromptReview: state.shouldPromptReview,
}));
vi.mock('./nearbyGate', async (original) => ({
  ...(await original<typeof import('./nearbyGate')>()),
  getNearbyRoot: () => {
    state.loaded();
    return RetainedPeer;
  },
  clearNearbyLocalData: state.cleared,
  listenForMatchReturn: async (callback: () => void) => {
    state.notificationReturn = callback;
    return () => {
      if (state.notificationReturn === callback) state.notificationReturn = null;
    };
  },
}));
vi.mock('./lazyRoots', () => ({
  getLazyRoot: () => GameHome,
  resetLazyRoot: vi.fn(),
}));
vi.mock('../ui/screens/SettingsScreen', () => ({
  SettingsScreen: ({
    onResetNearby,
    onBack,
  }: {
    onResetNearby: () => Promise<void>;
    onBack: () => void;
  }) => (
    <>
      <button
        onClick={() => {
          void onResetNearby();
        }}
      >
        Reset saved data
      </button>
      <button onClick={onBack}>Leave settings</button>
    </>
  ),
}));

import { SettingsProvider } from '../state/SettingsContext';
import { settingsSchema } from '../storage/schemas';
import { App } from './App';
import { getRecentGames, resetRecentGamesForTesting } from './recentGames';

function GameHome({ onExit, onPlayTogether, playTogetherActive }: GameRootProps) {
  const openOnline = useContext(OnlinePlayContext);
  return (
    <>
      <h1>Game home</h1>
      {openOnline && <button onClick={openOnline.open}>Club online play</button>}
      {onPlayTogether && (
        <button onClick={onPlayTogether}>
          {playTogetherActive ? 'Return to match' : 'Play nearby'}
        </button>
      )}
      <button onClick={onExit}>All games</button>
    </>
  );
}
const onlineLaunch: OnlineLaunchContext = {
  onlineDisclosureAccepted: true,
  id: 'launch',
  clubId: 'scope-club',
  clubName: 'Test Club',
  clubEndpoint: 'https://club.pixapps.ai/clubs/test',
  memberId: 'member',
  displayName: 'Member',
  gameId: 'yacht',
  accessToken: 'secret',
  expires: Date.now() + 300000,
  clubStoppedText: () => 'stopped',
  api: {
    propose: vi.fn(),
    ready: vi.fn(),
    commit: vi.fn(),
    cancel: vi.fn(),
    get: vi.fn(),
    result: vi.fn(),
  },
};
function OnlineClub({
  onlineGame,
  onlineEndpoint,
  clubEndpoint,
  clubTab,
  onPlayOnline,
  onBack,
}: ClubRootProps) {
  return (
    <section>
      <h1>Club online browser</h1>
      <p data-testid="club-game-filter">{onlineGame ?? 'all'}</p>
      <p data-testid="club-endpoint">{onlineEndpoint ?? ''}</p>
      <p data-testid="club-direct-endpoint">{clubEndpoint ?? ''}</p>
      <p data-testid="club-direct-tab">{clubTab ?? ''}</p>
      <button onClick={() => onPlayOnline?.({ ...onlineLaunch, gameId: onlineGame ?? 'yacht' })}>
        Start club room
      </button>
      <button onClick={() => onPlayOnline?.({ ...onlineLaunch, gameId: 'gomoku' })}>
        Start changed club room
      </button>
      <button onClick={onBack}>Leave club</button>
    </section>
  );
}

// Native/protocol recovery has separate integration tests. This seam exercises
// the actual shell's mount identity, visibility, and explicit deletion ordering.
function RetainedPeer({
  gameId,
  onGameSelected,
  onOpenGame,
  visible,
  onExit,
  onActiveChange,
  onRegisterStop,
  onlineLaunch: online,
  onOnlineStatusChange,
}: {
  gameId: NearbyGameId | null;
  onGameSelected?: (gameId: NearbyGameId) => void;
  onOpenGame?: (gameId: NearbyGameId) => void;
  visible: boolean;
  onExit: () => void;
  onActiveChange: (active: boolean) => void;
  onRegisterStop: (stop: (() => Promise<void>) | null) => void;
  onlineLaunch?: OnlineLaunchContext;
  onOnlineStatusChange?: (value: OnlineStatusSnapshot) => void;
}) {
  const [active, setActive] = useState(false);
  const [turn, setTurn] = useState(1);
  const stop = useCallback(async () => {
    state.stopped();
    await state.stopBarrier;
    setActive(false);
  }, []);
  useEffect(() => {
    state.mounted();
    return () => {
      state.unmounted();
    };
  }, []);
  useEffect(() => {
    onActiveChange(active);
    if (online && active)
      onOnlineStatusChange?.({
        clubId: online.clubId,
        gameId: online.gameId,
        phase: 'recruiting',
        arrived: 0,
        needsAttention: false,
      });
  }, [active, onActiveChange, online, onOnlineStatusChange]);
  useEffect(() => {
    state.onlineStatus = onOnlineStatusChange ?? null;
  }, [onOnlineStatusChange]);
  useEffect(() => {
    onRegisterStop(stop);
    return () => {
      onRegisterStop(null);
    };
  }, [stop, onRegisterStop]);
  return (
    <section data-testid="peer" data-visible={visible}>
      <h1>{gameId ?? 'browse'} with someone</h1>
      {!gameId && <button onClick={() => onOpenGame?.('chess')}>Open Chess home</button>}
      {/* A door that would name a title the iOS app leaves out: the shell's
          open point must refuse it there (App.tsx enterGame). */}
      {!gameId && <button onClick={() => onOpenGame?.('blackjack')}>Open Blackjack home</button>}
      {!gameId && (
        <button
          onClick={() => {
            onGameSelected?.('chess');
            setActive(true);
          }}
        >
          Join Chess
        </button>
      )}
      <p>Turn {turn}</p>
      <button onClick={() => setActive(true)}>Connect</button>
      <button onClick={() => setTurn((v) => v + 1)}>Play a turn</button>
      <button onClick={onExit}>Back to game</button>
      <button
        onClick={() => {
          void stop();
        }}
      >
        End connection
      </button>
    </section>
  );
}
const flush = () =>
  act(async () => {
    await Promise.resolve();
  });
function renderShell() {
  return render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <App />
    </SettingsProvider>,
  );
}
function chooseYacht() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Yacht' }).at(-1)!);
}
function openPeer() {
  chooseYacht();
  fireEvent.click(screen.getByRole('button', { name: 'Play nearby' }));
}
beforeEach(() => {
  vi.clearAllMocks();
  state.platform = 'android';
  state.stopBarrier = null;
  state.notificationReturn = null;
  window.history.replaceState(null, '', '/');
  resetRecentGamesForTesting();
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('multiplayer entrances retain one session', () => {
  it('returns from a validated notification only while the peer session is still active', async () => {
    renderShell();
    openPeer();
    expect(state.notificationReturn).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await flush();
    const oldReturn = state.notificationReturn!;
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByTestId('peer')).not.toBeVisible();
    act(() => oldReturn());
    expect(screen.getByTestId('peer')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'End connection' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    act(() => oldReturn());
    expect(screen.queryByTestId('peer')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Game home' })).toBeVisible();
  });
  it('returns to the game actually selected in the Club instead of the original game filter', async () => {
    renderShell();
    chooseYacht();
    fireEvent.click(screen.getByRole('button', { name: 'Club online play' }));
    await flush();
    expect(screen.getByTestId('club-game-filter')).toHaveTextContent('yacht');
    fireEvent.click(screen.getByRole('button', { name: 'Start changed club room' }));
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByTestId('club-game-filter')).toHaveTextContent('gomoku');
    expect(screen.getByTestId('club-direct-tab')).toHaveTextContent('play');
  });
  it('enters online play through the selected Club game and retains it while playing solo', async () => {
    renderShell();
    chooseYacht();
    fireEvent.click(screen.getByRole('button', { name: 'Club online play' }));
    await flush();
    expect(screen.getByTestId('club-game-filter')).toHaveTextContent('yacht');
    fireEvent.click(screen.getByRole('button', { name: 'Start club room' }));
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByTestId('club-endpoint')).toHaveTextContent(onlineLaunch.clubEndpoint!);
    expect(screen.getByTestId('club-direct-endpoint')).toHaveTextContent(
      onlineLaunch.clubEndpoint!,
    );
    expect(screen.getByTestId('club-direct-tab')).toHaveTextContent('play');
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.queryByRole('button', { name: /Find nearby opponents/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Chess' }).at(-1)!);
    expect(screen.queryByRole('button', { name: 'Play nearby' })).not.toBeInTheDocument();
    act(() =>
      state.onlineStatus?.({
        clubId: 'scope-club',
        gameId: 'yacht',
        phase: 'waiting',
        arrived: 1,
        needsAttention: true,
      }),
    );
    expect(screen.getByRole('heading', { name: 'Game home' })).toBeVisible();
    expect(screen.getByTestId('peer')).toHaveAttribute('data-visible', 'false');
    fireEvent.click(screen.getByRole('button', { name: /A player joined/ }));
    expect(screen.getByRole('heading', { name: 'yacht with someone' })).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(1);
    expect(state.stopped).not.toHaveBeenCalled();
  });
  it('shows the all-game discovery door without loading the feature on paint', () => {
    renderShell();
    expect(screen.getByRole('button', { name: /Find nearby opponents/ })).toBeVisible();
    expect(state.loaded).not.toHaveBeenCalled();
    chooseYacht();
    expect(screen.getByRole('button', { name: 'Play nearby' })).toBeInTheDocument();
    expect(state.loaded).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Play nearby' }));
    expect(screen.getByRole('heading', { name: 'yacht with someone' })).toBeInTheDocument();
  });
  it('enters without a game and returns to the same selected match through the collection', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    expect(screen.getByRole('heading', { name: 'browse with someone' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Join Chess' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play a turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByRole('button', { name: /Back to multiplayer/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Back to multiplayer/ })).toHaveFocus();
    expect(screen.queryByRole('heading', { name: 'Game home' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to multiplayer/ }));
    expect(screen.getByRole('heading', { name: 'chess with someone' })).toBeVisible();
    expect(screen.getByText('Turn 2')).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(1);
    expect(state.stopped).not.toHaveBeenCalled();
  });
  it('starts a fresh global search when a retained match ends while on the collection', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Join Chess' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play a turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    // Model the other player ending the retained, currently hidden connection.
    fireEvent.click(screen.getByText('End connection'));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    expect(screen.getByRole('heading', { name: 'browse with someone' })).toBeVisible();
    expect(screen.getByText('Turn 1')).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(2);
    expect(state.unmounted).toHaveBeenCalledTimes(1);
  });
  it('returns an unused global browser to the collection without a Yacht fallback', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByRole('button', { name: /Find nearby opponents/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Find nearby opponents/ })).toHaveFocus();
    expect(state.unmounted).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('heading', { name: 'Game home' })).not.toBeInTheDocument();
  });
  it('opens a supported game home from discovery and recruits for that selected game', () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Chess home' }));
    expect(screen.getByRole('heading', { name: 'Game home' })).toBeVisible();
    expect(screen.queryByTestId('peer')).not.toBeInTheDocument();
    expect(state.unmounted).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Play nearby' }));
    expect(screen.getByRole('heading', { name: 'chess with someone' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    expect(screen.getByRole('button', { name: /Find nearby opponents/ })).toBeVisible();
  });
  it('does not offer multiplayer for an unsupported game or in the browser', () => {
    const first = renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Sudoku' }));
    expect(screen.queryByRole('button', { name: 'Play nearby' })).not.toBeInTheDocument();
    first.unmount();
    state.platform = 'web';
    renderShell();
    chooseYacht();
    expect(screen.queryByRole('button', { name: 'Play nearby' })).not.toBeInTheDocument();
    expect(state.loaded).not.toHaveBeenCalled();
  });
  it('keeps one peer session and its turn when returning through the game home and collection', () => {
    renderShell();
    openPeer();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play a turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(screen.getByRole('button', { name: 'Return to match' })).toBeInTheDocument();
    expect(screen.getByTestId('peer')).not.toBeVisible();
    expect(screen.getByTestId('peer')).toHaveAttribute('data-visible', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    expect(state.shouldPromptReview).not.toHaveBeenCalled();
    chooseYacht();
    fireEvent.click(screen.getByRole('button', { name: 'Return to match' }));
    expect(screen.getByText('Turn 2')).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(1);
    expect(state.unmounted).not.toHaveBeenCalled();
    expect(state.stopped).not.toHaveBeenCalled();
  });
  it('discards an explicitly ended session when leaving, so the next entry is fresh', async () => {
    renderShell();
    openPeer();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play a turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'End connection' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    expect(state.unmounted).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Play nearby' }));
    expect(screen.getByText('Turn 1')).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(2);
  });
  it('returns to the existing gathering from another supported game without changing its rules', () => {
    renderShell();
    openPeer();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play a turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Reversi' }).at(-1)!);
    fireEvent.click(screen.getByRole('button', { name: 'Return to match' }));
    expect(screen.getByRole('heading', { name: 'yacht with someone' })).toBeVisible();
    expect(screen.getByText('Turn 2')).toBeVisible();
    expect(state.mounted).toHaveBeenCalledTimes(1);
    expect(state.stopped).not.toHaveBeenCalled();
  });
  it('awaits the retained connection stop before clearing its local history', async () => {
    let finishStop!: () => void;
    state.stopBarrier = new Promise<void>((resolve) => {
      finishStop = resolve;
    });
    renderShell();
    openPeer();
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to game' }));
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset saved data' }));
    expect(state.stopped).toHaveBeenCalledTimes(1);
    expect(state.cleared).not.toHaveBeenCalled();
    expect(state.unmounted).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Leave settings' }));
    chooseYacht();
    expect(screen.queryByRole('button', { name: 'Play nearby' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Return to match' })).not.toBeInTheDocument();
    await act(async () => {
      finishStop();
    });
    expect(state.unmounted).toHaveBeenCalledTimes(1);
    expect(state.cleared).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Play nearby' })).toBeInTheDocument();
  });
});

/**
 * The shell's one open point (App.tsx `enterGame`) behind every door. On the
 * iOS app a title it leaves out (app/iosWithheldGames.ts) opens nothing there
 * and records nothing, whichever door asked — here, a Nearby stub that names
 * it, with every game root stubbed open so the open point is the only gate in
 * the way. Android opens the same title.
 */
describe('the shell’s open point and a title the iOS app leaves out', () => {
  it('shows the collection on iOS and records nothing', () => {
    state.platform = 'ios';
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Blackjack home' }));
    expect(screen.queryByRole('heading', { name: 'Game home' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeVisible();
    expect(getRecentGames()).toEqual([]);
    expect(document.documentElement.dataset.game).toBeUndefined();
    // The same door still opens a title the iOS app offers.
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Chess home' }));
    expect(screen.getByRole('heading', { name: 'Game home' })).toBeVisible();
    expect(getRecentGames()).toEqual(['chess']);
  });

  it('opens the game on Android', () => {
    state.platform = 'android';
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /Find nearby opponents/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Blackjack home' }));
    expect(screen.getByRole('heading', { name: 'Game home' })).toBeVisible();
    expect(getRecentGames()).toEqual(['blackjack']);
    expect(document.documentElement.dataset.game).toBe('blackjack');
  });
});
