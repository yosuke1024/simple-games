/**
 * The shell's three Club House doors and the challenge round trip
 * (docs/architecture/club.md §2, §3, §7-1; docs/plans/2026-10-02-club-client.md
 * §2). What is pinned here is the shell's half only:
 *
 * - the layer loads on a press of one of the doors, at boot for a device that
 *   has joined, or for an invite link — and on nothing else;
 * - a failed load changes nothing on screen (club.md §12-2 (e));
 * - the bridge the result screens read carries the connections boot found, and
 *   sends one result to every Club (`sendResult`) — it knows nothing of which
 *   challenge, if any, the game was opened from;
 * - Play on a challenge opens the game by the ordinary door — the game is
 *   handed no board — and leaving it returns to that challenge in the Club,
 *   not the collection, and with no review question.
 *
 * The Club layer is a stand-in (`setClubLoaderForTesting`): the real
 * `ClubRoot` is src/club's to test. The games are stubbed the way
 * App.shortcut.test.tsx stubs them.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useContext } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClubModule, ClubPlayRequest, ClubRootProps } from '../ui/clubBridge';
import { ClubBridgeContext } from '../ui/clubBridge';

const { capacitorMock, reviewMock, flags } = vi.hoisted(() => ({
  capacitorMock: { platform: 'android' },
  // Private Clubs ship switched off (ui/clubFeatures.ts); the invite path is tested under both values.
  flags: { privateClubs: true, managedOrigin: null as string | null },
  reviewMock: {
    shouldPromptReview: vi.fn<() => boolean>(() => false),
    markReviewPromptShown: vi.fn(),
  },
}));

vi.mock('../ui/clubFeatures', () => ({
  get MANAGED_CLUB_ORIGIN() {
    return flags.managedOrigin;
  },
  get PRIVATE_CLUBS_ENABLED() {
    return flags.privateClubs;
  },
}));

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

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: () => Promise.resolve({ remove: () => undefined }),
    minimizeApp: () => Promise.resolve(),
    exitApp: () => Promise.resolve(),
    getInfo: () => Promise.resolve({ version: '0.0.0' }),
  },
}));

// Answered "yes, ask" so that a test can see the question *not* asked.
vi.mock('../services/review', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/review')>()),
  shouldPromptReview: reviewMock.shouldPromptReview,
  markReviewPromptShown: reviewMock.markReviewPromptShown,
}));

// A stub game that shows what the shell handed it — the names of its props —
// and what the bridge says about the connections.
vi.mock('./lazyRoots', () => ({
  getLazyRoot: (gameId: string) =>
    function StubGameRoot(props: { onExit: () => void; entry?: string }) {
      const { onExit } = props;
      const bridge = useContext(ClubBridgeContext);
      return (
        <div>
          <p>{`playing ${gameId}`}</p>
          <p data-testid="props">{Object.keys(props).sort().join(',')}</p>
          <p data-testid="bridge">
            {bridge === null
              ? 'no bridge'
              : `${bridge.connections.length} connections, ${
                  typeof bridge.sendResult === 'function' ? 'can send' : 'cannot send'
                }`}
          </p>
          <button type="button" onClick={onExit}>
            All games
          </button>
        </div>
      );
    },
  resetLazyRoot: () => undefined,
}));

import { SettingsProvider } from '../state/SettingsContext';
import { initAdRemoval, resetAdRemovalForTesting } from '../monetization/adRemoval';
import { createMemoryKV } from '../storage/kv';
import { saveRaw } from '../storage/repo';
import { settingsSchema } from '../storage/schemas';
import { markManagedOwnerReturn, consumeManagedOwnerReturn } from '../ui/managedOwnerReturn';
import { initClubGate, setClubLoaderForTesting } from './clubGate';
import { resetRecentGamesForTesting } from './recentGames';
import { resetCategoryDisclosureForTesting } from './categoryDisclosure';
import { en } from '../i18n/locales/en';
import { App } from './App';

const ENDPOINT = 'https://club.example';

const PLAY: ClubPlayRequest = {
  gameId: 'sudoku',
  focus: { endpoint: ENDPOINT, challengeId: 'ch-1' },
};

function FakeClubRoot({
  entry,
  invite,
  focus,
  clubEndpoint,
  clubTab,
  onBack,
  onPlayChallenge,
}: ClubRootProps) {
  return (
    <div>
      <p data-testid="club-entry">{entry}</p>
      <p data-testid="selected-club">{clubEndpoint ?? 'all'}</p>
      <p data-testid="selected-club-tab">{clubTab ?? 'default'}</p>
      <p data-testid="club-invite">{invite ? invite.token : 'none'}</p>
      <p data-testid="club-focus">{focus ? `${focus.endpoint} ${focus.challengeId}` : 'none'}</p>
      <button type="button" onClick={() => onPlayChallenge(PLAY)}>
        Play challenge
      </button>
      <button type="button" onClick={onBack}>
        Leave club
      </button>
    </div>
  );
}

const fakeModule: ClubModule = {
  ClubRoot: FakeClubRoot,
  createBridge: () => ({ sendResult: () => Promise.resolve([]) }),
  loadConnections: () => Promise.resolve([]),
  inviteFromHref: () => null,
};

const loader = vi.fn<() => Promise<ClubModule>>();

const connection = {
  endpoint: ENDPOINT,
  clubId: 'club-1',
  clubName: 'Suzuki Family',
  memberId: 'member-1',
  memberToken: 'token-1',
  nickname: 'Yosuke',
  role: 'member',
  joinedAt: '2026-10-01T00:00:00.000Z',
};

function renderShell() {
  return render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <App />
    </SettingsProvider>,
  );
}

/** Lets the loader's promise and the renders it schedules land (see App.load.test.tsx). */
const settle = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

beforeEach(() => {
  capacitorMock.platform = 'android';
  flags.privateClubs = true;
  flags.managedOrigin = null;
  resetAdRemovalForTesting();
  consumeManagedOwnerReturn();
  loader.mockReset().mockImplementation(() => Promise.resolve(fakeModule));
  // Also forgets the connections a previous test's boot read.
  setClubLoaderForTesting(loader);
  reviewMock.shouldPromptReview.mockReset().mockReturnValue(true);
  reviewMock.markReviewPromptShown.mockReset();
  resetRecentGamesForTesting();
  resetCategoryDisclosureForTesting();
});

afterEach(() => {
  cleanup();
  resetAdRemovalForTesting();
  consumeManagedOwnerReturn();
  setClubLoaderForTesting(null);
  window.history.replaceState(null, '', '/');
  try {
    window.localStorage.clear();
  } catch {
    // jsdom without a storage implementation: nothing to clear.
  }
});

describe('a device that has not joined', () => {
  it('loads nothing until the Club House entry is pressed, then opens the discover entry', async () => {
    renderShell();
    await settle();
    expect(loader).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: 'Club House' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Club House/ }));
    await settle();

    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('club-entry')).toHaveTextContent('discover');

    // Back to the collection, and in again: the layer is not loaded twice.
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Club House/ })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: /^Club House/ }));
    await settle();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('opens the settings entry from Settings › Advanced › Club House', async () => {
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    const advanced = screen.getByRole('region', { name: 'Advanced' });
    expect(advanced).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Club House' }));
    await settle();

    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('club-entry')).toHaveTextContent('settings');
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('button', { name: 'Club House' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveFocus();
    await settle();
  });

  it('does not let a late Club entrance displace a subsequent confirmation in Settings', async () => {
    let complete!: (module: ClubModule) => void;
    loader.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Club House' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset Local Data' }));
    await act(async () => complete(fakeModule));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.queryByTestId('club-entry')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Club House' }));
    await settle();
    expect(screen.getByTestId('club-entry')).toHaveTextContent('settings');
    expect(loader).toHaveBeenCalledOnce();
  });

  it('respects a search started on the collection while the Club is loading', async () => {
    let complete!: (module: ClubModule) => void;
    loader.mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    );
    renderShell();
    fireEvent.click(screen.getByRole('button', { name: /^Club House/ }));
    fireEvent.click(screen.getByRole('button', { name: en.searchGames }));
    const query = screen.getByRole('searchbox');
    fireEvent.change(query, { target: { value: 'Sudoku' } });
    await act(async () => complete(fakeModule));
    expect(screen.getByRole('searchbox')).toHaveValue('Sudoku');
    expect(screen.queryByTestId('club-entry')).toBeNull();
  });

  it.each(['pagehide', 'visibilitychange', 'wheel', 'pointerdown'])(
    'ignores a late Club entrance after %s outside the collection, but permits a new press',
    async (type) => {
      let finish!: (module: ClubModule) => void;
      loader.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      renderShell();
      const entry = screen.getByRole('button', { name: /^Club House/ });
      fireEvent.click(entry);
      // The site menu and the page lifecycle are outside React's root.
      const parent =
        type === 'pagehide' ? window : type === 'visibilitychange' ? document : document.body;
      fireEvent(parent, new Event(type, { bubbles: type !== 'visibilitychange' }));
      await act(async () => finish(fakeModule));
      expect(screen.queryByTestId('club-entry')).toBeNull();
      fireEvent.click(entry);
      await settle();
      expect(screen.getByTestId('club-entry')).toHaveTextContent('discover');
      expect(loader).toHaveBeenCalledOnce();
    },
  );

  it('reads the Clubs again on the way back from Settings, and loads the layer for them', async () => {
    renderShell();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    // What a restore leaves in storage (backup/restore.ts).
    await saveRaw('sg.club', JSON.stringify({ schemaVersion: 1, connections: [connection] }));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await settle();
    await settle();
    expect(await screen.findByRole('button', { name: 'Suzuki Family' })).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(1);
    await saveRaw('sg.club', null);
  });

  it('leaves the home exactly as it was when the layer cannot be loaded', async () => {
    loader.mockImplementation(() => Promise.reject(new Error('chunk missing')));
    renderShell();

    fireEvent.click(screen.getByRole('button', { name: /^Club House/ }));
    await settle();

    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Club House/ })).toBeInTheDocument();
    expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
  });
});

describe('a device that has joined', () => {
  beforeEach(async () => {
    await initClubGate(
      createMemoryKV({
        'sg.club': JSON.stringify({ schemaVersion: 1, connections: [connection] }),
      }),
    );
  });

  it('shows the club names instead of the Club House entry and loads the layer once at boot', async () => {
    renderShell();
    await settle();

    expect(screen.getByRole('heading', { name: 'Club House' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suzuki Family' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Club House' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(loader).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Suzuki Family' }));
    await settle();
    expect(screen.getByTestId('club-entry')).toHaveTextContent('home');
    expect(screen.getByTestId('selected-club')).toHaveTextContent(ENDPOINT);
    expect(screen.getByTestId('selected-club-tab')).toHaveTextContent('records');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('passes the selected club and tab directly even when several clubs are joined', async () => {
    const other = {
      ...connection,
      endpoint: 'https://other.example',
      clubId: 'club-2',
      clubName: 'Friends',
    };
    await initClubGate(
      createMemoryKV({
        'sg.club': JSON.stringify({ schemaVersion: 1, connections: [connection, other] }),
      }),
    );
    renderShell();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: other.clubName }));
    await settle();
    expect(screen.getByTestId('selected-club')).toHaveTextContent(other.endpoint);
    expect(screen.getByTestId('selected-club-tab')).toHaveTextContent('records');
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('button', { name: other.clubName })).toHaveFocus();
    fireEvent.click(
      screen.getByRole('button', { name: `${en.clubPlayShortcut} BETA · ${connection.clubName}` }),
    );
    await settle();
    expect(screen.getByTestId('selected-club')).toHaveTextContent(connection.endpoint);
    expect(screen.getByTestId('selected-club-tab')).toHaveTextContent('play');
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(
      screen.getByRole('button', { name: `${en.clubPlayShortcut} BETA · ${connection.clubName}` }),
    ).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: en.clubOverview }));
    await settle();
    expect(screen.getByTestId('selected-club')).toHaveTextContent('all');
    expect(loader).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('button', { name: en.clubOverview })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: en.clubJoinNew }));
    await settle();
    expect(screen.getByTestId('club-entry')).toHaveTextContent('join');
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    expect(screen.getByRole('button', { name: en.clubJoinNew })).toHaveFocus();
  });

  it('does not expose online shortcuts in the browser', async () => {
    capacitorMock.platform = 'web';
    renderShell();
    await settle();
    expect(screen.getByRole('button', { name: connection.clubName })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: `${en.clubPlayShortcut} BETA · ${connection.clubName}`,
      }),
    ).toBeNull();
  });

  it('hands the result screens a bridge with the connection boot read', async () => {
    renderShell();
    await settle();

    fireEvent.click(screen.getByRole('button', { name: /^Sudoku$/ }));
    await settle();

    expect(screen.getByTestId('bridge')).toHaveTextContent('1 connections, can send');
    // The shell hands a game a door and a way out, and nothing else.
    expect(screen.getByTestId('props')).toHaveTextContent(/^entry,onExit$/);
  });

  it('plays a challenge and returns to it in the Club, with no review question', async () => {
    renderShell();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Suzuki Family' }));
    await settle();

    fireEvent.click(screen.getByRole('button', { name: 'Play challenge' }));
    await settle();

    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    // The game opens onto its own daily: no challenge board is handed over (club.md §16-3).
    expect(screen.getByTestId('props')).toHaveTextContent(/^entry,onExit$/);
    expect(screen.getByTestId('bridge')).toHaveTextContent('1 connections, can send');

    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    await settle();

    expect(screen.queryByRole('heading', { name: 'Simple Games' })).not.toBeInTheDocument();
    expect(screen.getByTestId('club-entry')).toHaveTextContent('home');
    expect(screen.getByTestId('club-focus')).toHaveTextContent(`${ENDPOINT} ch-1`);
    expect(reviewMock.markReviewPromptShown).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the way back to a challenge', () => {
  beforeEach(async () => {
    await initClubGate(
      createMemoryKV({
        'sg.club': JSON.stringify({ schemaVersion: 1, connections: [connection] }),
      }),
    );
  });

  it('is only for the game that was opened from the Club: the next game from the collection leaves to the collection', async () => {
    renderShell();
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Suzuki Family' }));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Play challenge' }));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    await settle();
    expect(screen.getByTestId('club-focus')).toHaveTextContent(`${ENDPOINT} ch-1`);

    // Back to the collection by the Club's own control, then an ordinary game.
    fireEvent.click(screen.getByRole('button', { name: 'Leave club' }));
    await settle();
    // Sudoku is on the home twice now: the grid, and the recently played.
    fireEvent.click(screen.getAllByRole('button', { name: /^Sudoku$/ })[0]!);
    await settle();
    expect(screen.getByText('playing sudoku')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All games' }));
    await settle();

    expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();
  });
});

describe('returning from the Web owner-benefit reload', () => {
  const managedOrigin = 'https://managed.example';
  const seedOwner = (origin = managedOrigin, validUntil = '2099-01-01T00:00:00.000Z') =>
    initAdRemoval(
      createMemoryKV({
        'sg.club': JSON.stringify({
          schemaVersion: 1,
          connections: [],
          managedOwner: {
            origin,
            ownerToken: 'a'.repeat(64),
            adRemoval: { requiredMembers: 50, memberCount: 50, active: true, validUntil },
          },
        }),
      }),
    );

  it('returns once to the owner screen with a local valid benefit, including under StrictMode', async () => {
    capacitorMock.platform = 'web';
    flags.managedOrigin = managedOrigin;
    await seedOwner();
    markManagedOwnerReturn();
    const first = render(
      <StrictMode>
        <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
          <App />
        </SettingsProvider>
      </StrictMode>,
    );
    await settle();

    expect(screen.getByTestId('club-entry')).toHaveTextContent('managed');
    expect(loader).toHaveBeenCalledTimes(1);
    expect(consumeManagedOwnerReturn()).toBe(false);
    expect(window.location.href).not.toContain('a'.repeat(64));

    first.unmount();
    loader.mockClear();
    setClubLoaderForTesting(loader);
    renderShell();
    await settle();
    expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
    expect(loader).not.toHaveBeenCalled();
  });

  it.each(['disabled', 'other-origin', 'expired', 'forgotten'] as const)(
    'discards the route hint when the owner benefit is %s',
    async (reason) => {
      capacitorMock.platform = 'web';
      flags.managedOrigin = reason === 'disabled' ? null : managedOrigin;
      if (reason !== 'forgotten') {
        await seedOwner(
          reason === 'other-origin' ? 'https://untrusted.example' : managedOrigin,
          reason === 'expired' ? '2020-01-01T00:00:00.000Z' : undefined,
        );
      }
      markManagedOwnerReturn();
      renderShell();
      await settle();

      expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
      expect(loader).not.toHaveBeenCalled();
      expect(consumeManagedOwnerReturn()).toBe(false);
    },
  );

  it('honours a newly opened invite and consumes the old return hint', async () => {
    capacitorMock.platform = 'web';
    flags.managedOrigin = managedOrigin;
    await seedOwner();
    markManagedOwnerReturn();
    window.history.replaceState(null, '', '/join#invite=abc_DEF-123_ghi-456');
    renderShell();
    await settle();

    expect(screen.getByTestId('club-entry')).toHaveTextContent('invite');
    expect(consumeManagedOwnerReturn()).toBe(false);
  });

  it('falls back to the collection if the resumed Club chunk cannot load', async () => {
    capacitorMock.platform = 'web';
    flags.managedOrigin = managedOrigin;
    await seedOwner();
    markManagedOwnerReturn();
    loader.mockRejectedValueOnce(new Error('offline'));
    renderShell();
    await settle();

    expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();
    expect(consumeManagedOwnerReturn()).toBe(false);
  });
});

describe('an invite link in the browser', () => {
  it('opens the Join entry at boot and takes the token out of the address', async () => {
    capacitorMock.platform = 'web';
    window.history.replaceState(null, '', '/join#invite=abc_DEF-123_ghi-456');

    renderShell();
    await settle();

    expect(loader).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('club-entry')).toHaveTextContent('invite');
    expect(screen.getByTestId('club-invite')).toHaveTextContent('abc_DEF-123_ghi-456');
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/join');
  });

  it('is not acted on while Private Clubs are switched off: the collection opens, no layer loads, the token still leaves', async () => {
    capacitorMock.platform = 'web';
    flags.privateClubs = false;
    window.history.replaceState(null, '', '/join#invite=abc_DEF-123_ghi-456');

    renderShell();
    await settle();

    expect(loader).not.toHaveBeenCalled();
    expect(screen.queryByTestId('club-entry')).not.toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });
});
