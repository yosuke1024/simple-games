import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NearbyBrowser } from './NearbyBrowser';
import type { NearbyGameId } from './gameTypes';
import { en } from './i18n/en';
import { INTERNAL_BUILD, PREVIEW_GAMES } from '../app/internalGames';
import { NEARBY_GAME_CODES } from '../app/nearbyGameIds';
import { GAME_TITLES } from './games';
import type { NativeEvent, NearbyPlugin } from './native';
import { PROTOCOL_VERSION } from './session';

const fixtures = vi.hoisted(() => ({
  controllers: [] as Array<{
    state: string;
    peers: Array<{ id: string; name: string; roomName: string; gameId: NearbyGameId }>;
    changed: () => void;
    stop: ReturnType<typeof vi.fn>;
    connectToGame: ReturnType<typeof vi.fn>;
    setup: { transport: string };
    storageFailed: boolean;
  }>,
  loadGame: vi.fn(),
  loadHistory: vi.fn(),
  joined: vi.fn(),
  joinedGroup: vi.fn(),
  exited: vi.fn(),
  openedGame: vi.fn(),
  // 'web' is jsdom's own answer; 'android' and 'ios' are the two apps.
  platform: 'web' as 'web' | 'android' | 'ios',
  /**
   * Set by a test that needs the real discovery intake (labels and listings
   * decoded the way the app decodes them): the browser then gets the real
   * controller over this fake radio instead of the fake controller below.
   */
  radio: null as NearbyPlugin | null,
  nativeBack: null as (() => void) | null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
}));
vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => fixtures.platform !== 'web',
      getPlatform: () => fixtures.platform,
    },
  };
});
vi.mock('@capacitor/app', () => ({ App: { addListener: fixtures.addListener } }));
vi.mock('../state/SettingsContext', async () => {
  const { translate } = await import('../i18n');
  return {
    useSettings: () => ({
      locale: 'en',
      t: (key: Parameters<typeof translate>[1]) => translate('en', key),
    }),
  };
});
vi.mock('./history', () => ({ readLocalHistory: fixtures.loadHistory }));
vi.mock('./games', async (original) => ({
  ...(await original<typeof import('./games')>()),
  loadNearbyGame: fixtures.loadGame,
}));
vi.mock('./controller', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./controller')>();
  class FakeController {
    state = 'idle';
    storageFailed = false;
    reason = 'ended';
    peers: Array<{ id: string; name: string; roomName: string; gameId: NearbyGameId }> = [];
    constructor(
      readonly setup: { transport: string },
      readonly changed: () => void,
    ) {
      fixtures.controllers.push(this);
    }
    start = vi.fn(async () => {
      this.state = 'discovering';
      this.changed();
    });
    stop = vi.fn(async () => {
      this.state = 'ended';
      this.changed();
    });
    connectToGame = vi.fn(async () => {
      this.state = 'connecting';
      this.changed();
      return true;
    });
  }
  return {
    NearbyController: function NearbyController(
      setup: ConstructorParameters<typeof actual.NearbyController>[0],
      changed: () => void,
    ) {
      return fixtures.radio
        ? new actual.NearbyController(setup, changed, fixtures.radio)
        : new FakeController(setup as { transport: string }, changed);
    },
  };
});

function Harness({ visible = true }: { visible?: boolean }) {
  const [, render] = useState(0);
  return (
    <NearbyBrowser
      visible={visible}
      onExit={fixtures.exited}
      onOpenGame={fixtures.openedGame}
      onJoin={fixtures.joined}
      onJoinGroup={fixtures.joinedGroup}
      onChanged={() => render((v) => v + 1)}
    />
  );
}
const peer = {
  id: 'chess-host',
  name: 'P-8A1234',
  roomName: 'Friday games',
  gameId: 'chess' as const,
};
async function search() {
  fireEvent.click(screen.getByRole('button', { name: 'Find gatherings' }));
  await act(async () => {
    await Promise.resolve();
  });
  const controller = fixtures.controllers.at(-1)!;
  act(() => {
    controller.peers = [
      peer,
      { id: 'nim-host', name: 'F-8D1234', roomName: 'Nim club', gameId: 'nim' },
    ];
    controller.changed();
  });
  return controller;
}
function fillJoin() {
  fireEvent.click(screen.getByRole('button', { name: /Friday games Chess/ }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Your display name' }), {
    target: { value: 'Guest' },
  });
  fireEvent.click(screen.getByRole('checkbox', { name: 'I agree and want to continue' }));
}
beforeEach(() => {
  vi.clearAllMocks();
  fixtures.controllers.length = 0;
  fixtures.platform = 'web';
  fixtures.radio = null;
  fixtures.nativeBack = null;
  fixtures.addListener.mockImplementation(async (_event, callback: () => void) => {
    fixtures.nativeBack = callback;
    return { remove: fixtures.removeListener };
  });
  fixtures.loadHistory.mockResolvedValue({ displayName: undefined });
  fixtures.loadGame.mockResolvedValue({ adapter: { id: 'chess' }, Board: () => null });
});
afterEach(cleanup);

describe('collection-wide nearby browser', () => {
  it('keeps the current search and Stop in the header while the list scrolls', async () => {
    render(<Harness />);
    await search();
    const header = screen
      .getByRole('heading', { name: 'Find nearby opponents' })
      .closest('header')!;
    const controls = within(header);
    const status = controls.getByRole('status');
    expect(status).toHaveFocus();
    expect(status).toHaveTextContent(en.bluetooth);
    expect(status).toHaveTextContent(en.searching);
    expect(controls.getByRole('button', { name: en.stopSearch })).toBeEnabled();
    expect(screen.getAllByRole('button', { name: en.stopSearch })).toHaveLength(1);
    fillJoin();
    expect(controls.queryByRole('button', { name: en.stopSearch })).toBeNull();
    expect(controls.getByRole('heading', { name: en.join })).toHaveFocus();
  });

  it('keeps the name visible when a keyboard opens without resizing the page', async () => {
    const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', viewport);
    try {
      const view = render(<Harness />);
      await search();
      fillJoin();
      const name = screen.getByRole('textbox', { name: en.name });
      const body = name.closest<HTMLElement>('.nearby-browser-body')!;
      vi.spyOn(body, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 48, 600, viewport.height - 48),
      );
      vi.spyOn(name, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 180 - body.scrollTop, 520, 50),
      );
      name.focus();
      act(() => {
        viewport.height = 192;
        viewport.dispatchEvent(new Event('resize'));
      });
      expect(name.getBoundingClientRect().bottom).toBeLessThanOrEqual(192);
      expect(name).toHaveFocus();
      const scroll = body.scrollTop;
      act(() => {
        viewport.scale = 1.5;
        viewport.height = 120;
        viewport.dispatchEvent(new Event('resize'));
      });
      expect(view.container.querySelector('.nearby-browser')).toHaveStyle({ height: '192px' });
      expect(body.scrollTop).toBe(scroll);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('returns to the chosen gathering, preserves the typed name and asks again for a new selection', async () => {
    render(<Harness />);
    const controller = await search();
    fillJoin();
    fireEvent.keyDown(window, { key: 'Escape', isComposing: true });
    expect(screen.getByRole('checkbox', { name: en.accept })).toBeChecked();
    fireEvent.keyDown(window, { key: 'Escape', repeat: true });
    expect(screen.getByRole('checkbox', { name: en.accept })).toBeChecked();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /Friday games Chess/ })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: /Nim club Nim/ }));
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('Guest');
    expect(screen.getByRole('checkbox', { name: en.accept })).not.toBeChecked();
    expect(screen.getByRole('button', { name: en.join })).toBeDisabled();
    expect(controller.stop).not.toHaveBeenCalled();
    expect(controller.connectToGame).not.toHaveBeenCalled();
  });

  it('puts focus on the next available gathering when the original has gone', async () => {
    render(<Harness />);
    const controller = await search();
    fillJoin();
    act(() => {
      controller.peers.shift();
      controller.changed();
    });
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(screen.getByRole('button', { name: /Nim club Nim/ })).toHaveFocus();
    expect(fixtures.controllers).toHaveLength(1);
    expect(fixtures.loadGame).not.toHaveBeenCalled();
  });

  it('undoes a local hide in place without another search or touching player data', async () => {
    render(<Harness />);
    const controller = await search();
    const listing = () => screen.getByRole('button', { name: /Friday games Chess/ });
    fireEvent.click(
      within(listing().closest('article')!).getByRole('button', { name: en.hideListing }),
    );
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveFocus();
    fireEvent.click(undo);
    expect(listing()).toHaveFocus();
    expect(screen.queryByText(en.hideListingHint)).toBeNull();
    expect(fixtures.controllers).toHaveLength(1);
    expect(controller.connectToGame).not.toHaveBeenCalled();
    expect(fixtures.loadHistory).not.toHaveBeenCalled();
  });

  it('counts Unicode characters like the displayed-name validator and exposes invalid text', async () => {
    render(<Harness />);
    await search();
    fillJoin();
    const input = screen.getByRole('textbox', { name: en.name });
    const button = screen.getByRole('button', { name: en.join });
    fireEvent.change(input, { target: { value: '🌻'.repeat(24) } });
    expect(screen.getByText('24 / 24')).toBeVisible();
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(button).toBeEnabled();
    fireEvent.change(input, { target: { value: '🍀' + 'a'.repeat(24) } });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('25 / 24')).toBeVisible();
    expect(button).toBeDisabled();
    fireEvent.change(input, { target: { value: '  Guest  ' } });
    expect(screen.getByText('5 / 24')).toBeVisible();
    expect(button).toBeEnabled();
  });

  it('keeps the submitted identity fixed while an explicit join is pending', async () => {
    let finish!: () => void;
    fixtures.loadGame.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    render(<Harness />);
    const controller = await search();
    fillJoin();
    fireEvent.click(screen.getByRole('button', { name: en.join }));
    expect(screen.getByRole('textbox', { name: en.name })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: en.accept })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    await act(async () => finish());
    expect(controller.connectToGame).not.toHaveBeenCalled();
  });

  it('reports only a selected listing, and hiding it neither connects nor blocks a player', async () => {
    const view = render(<Harness />);
    const controller = await search();
    const listing = screen.getByRole('button', { name: /Friday games Chess/ }).closest('article')!;
    fireEvent.click(within(listing).getByRole('button', { name: en.report }));
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByRole('textbox', { name: en.reportContent })).toHaveValue(
      'Simple Games — Chess\n\n\n\nFriday games',
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fixtures.exited).not.toHaveBeenCalled();
    fireEvent.click(within(listing).getByRole('button', { name: en.hideListing }));
    expect(screen.queryByRole('button', { name: /Friday games Chess/ })).not.toBeInTheDocument();
    expect(screen.getByText(en.hideListingHint)).toBeVisible();
    act(() => controller.changed());
    expect(screen.queryByRole('button', { name: /Friday games Chess/ })).not.toBeInTheDocument();
    expect(controller.connectToGame).not.toHaveBeenCalled();
    expect(fixtures.loadHistory).not.toHaveBeenCalled();
    expect(fixtures.loadGame).not.toHaveBeenCalled();
    view.unmount();
    render(<Harness />);
    await search();
    expect(screen.getByRole('button', { name: /Friday games Chess/ })).toBeVisible();
  });

  it('links every supported game to its home without starting discovery or loading boards', async () => {
    render(<Harness />);
    const region = screen.getByRole('region', { name: en.supportedGames });
    const links = within(region).getAllByRole('link');
    expect(links).toHaveLength(Object.keys(NEARBY_GAME_CODES).length);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      Object.keys(NEARBY_GAME_CODES).map((id) => `?game=${id}`),
    );
    for (const id of Object.keys(NEARBY_GAME_CODES) as NearbyGameId[]) {
      expect(within(region).getByRole('link', { name: GAME_TITLES[id] })).toBeVisible();
    }
    await act(async () => {
      fireEvent.click(within(region).getByRole('link', { name: 'Chess' }));
    });
    expect(fixtures.openedGame).toHaveBeenCalledExactlyOnceWith('chess');
    expect(fixtures.controllers).toHaveLength(0);
    expect(fixtures.loadGame).not.toHaveBeenCalled();
    expect(fixtures.loadHistory).not.toHaveBeenCalled();
    expect(fixtures.joined).not.toHaveBeenCalled();
  });

  it('waits for active discovery to stop before opening a game home', async () => {
    render(<Harness />);
    const controller = await search();
    let finish!: () => void;
    controller.stop.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(screen.getByRole('link', { name: 'Nim' }));
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(fixtures.openedGame).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Chess' })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('link', { name: 'Chess' }));
    await act(async () => {
      finish();
    });
    expect(fixtures.openedGame).toHaveBeenCalledExactlyOnceWith('nim');
    expect(controller.connectToGame).not.toHaveBeenCalled();
    expect(fixtures.loadGame).not.toHaveBeenCalled();
  });

  it.each(['back', 'hidden', 'unmounted'] as const)(
    'does not navigate after a delayed stop when the browser was %s',
    async (exit) => {
      const view = render(<Harness />);
      const controller = await search();
      let finish!: () => void;
      const stopped = new Promise<void>((resolve) => {
        finish = resolve;
      });
      controller.stop.mockImplementation(() => stopped);
      fireEvent.click(screen.getByRole('link', { name: 'Yacht' }));
      if (exit === 'back') fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      if (exit === 'hidden') view.rerender(<Harness visible={false} />);
      if (exit === 'unmounted') view.unmount();
      await act(async () => {
        finish();
      });
      expect(fixtures.openedGame).not.toHaveBeenCalled();
      expect(fixtures.loadGame).not.toHaveBeenCalled();
    },
  );

  it('reports persistence failures when saving a participant name prevents joining', async () => {
    render(<Harness />);
    const controller = await search();
    fillJoin();
    expect(screen.queryByRole('region', { name: en.supportedGames })).not.toBeInTheDocument();
    controller.connectToGame.mockImplementation(async () => {
      controller.storageFailed = true;
      return false;
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join a gathering' }));
    });
    expect(screen.getByText(en.storageError)).toBeVisible();
    expect(fixtures.joined).not.toHaveBeenCalled();
  });

  it('prefills the saved personal name after selecting a gathering without starting a connection', async () => {
    fixtures.loadHistory.mockResolvedValue({ displayName: 'Remembered player' });
    render(<Harness />);
    const controller = await search();
    expect(fixtures.loadHistory).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Friday games Chess/ }));
    });
    expect(screen.getByRole('heading', { name: 'Friday games' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Your display name' })).toHaveValue(
      'Remembered player',
    );
    expect(controller.connectToGame).not.toHaveBeenCalled();
  });

  it('keeps typed personal names when a delayed saved name arrives', async () => {
    let finish!: (value: unknown) => void;
    fixtures.loadHistory.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<Harness />);
    await search();
    fillJoin();
    await act(async () => {
      finish({ displayName: 'Old player' });
    });
    expect(screen.getByRole('textbox', { name: 'Your display name' })).toHaveValue('Guest');
  });

  it('only scans after an explicit choice and shows hosts across games without loading boards', async () => {
    render(<Harness />);
    expect(fixtures.controllers).toHaveLength(0);
    fireEvent.click(screen.getByRole('radio', { name: 'Same Wi-Fi' }));
    const controller = await search();
    expect(controller.setup.transport).toBe('lan');
    expect(screen.getByRole('button', { name: /Friday games Chess/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Nim club Nim/ })).toBeVisible();
    expect(fixtures.loadGame).not.toHaveBeenCalled();
    expect(controller.connectToGame).not.toHaveBeenCalled();
  });
  it('loads only the selected game and hands off the same controller without stopping it', async () => {
    const view = render(<Harness />);
    const controller = await search();
    fillJoin();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join a gathering' }));
    });
    expect(fixtures.loadGame).toHaveBeenCalledExactlyOnceWith('chess');
    expect(controller.connectToGame).toHaveBeenCalledWith('chess-host', 'Guest', { id: 'chess' });
    expect(fixtures.joined).toHaveBeenCalledWith(
      controller,
      'chess',
      expect.objectContaining({ adapter: { id: 'chess' } }),
    );
    view.unmount();
    expect(controller.stop).not.toHaveBeenCalled();
  });
  it('prevents joining a listing that disappears while entering a name', async () => {
    render(<Harness />);
    const controller = await search();
    fillJoin();
    act(() => {
      controller.peers = [];
      controller.changed();
    });
    expect(screen.getByRole('button', { name: 'Join a gathering' })).toBeDisabled();
    expect(screen.getByText(/no longer available/)).toBeVisible();
    expect(controller.connectToGame).not.toHaveBeenCalled();
  });
  it('stops a scan on exit and cancels a delayed board load before it can connect', async () => {
    let finish!: (value: unknown) => void;
    fixtures.loadGame.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(<Harness />);
    const controller = await search();
    fillJoin();
    fireEvent.click(screen.getByRole('button', { name: 'Join a gathering' }));
    view.unmount();
    await act(async () => {
      finish({ adapter: { id: 'chess' }, Board: () => null });
    });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(controller.connectToGame).not.toHaveBeenCalled();
    expect(fixtures.joined).not.toHaveBeenCalled();
  });

  it.each([
    { id: 'another-device' },
    { name: 'P-8A5678' },
    { roomName: 'Someone else' },
    { gameId: 'nim' as const },
  ])('rechecks the exact displayed listing after its board loads: %j', async (change) => {
    let finish!: (value: unknown) => void;
    fixtures.loadGame.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(<Harness />);
    const controller = await search();
    fillJoin();
    fireEvent.click(screen.getByRole('button', { name: 'Join a gathering' }));
    act(() => {
      controller.peers = [{ ...peer, ...change }];
      controller.changed();
    });
    await act(async () => {
      finish({ adapter: { id: 'chess' }, Board: () => null });
    });
    expect(controller.connectToGame).not.toHaveBeenCalled();
    expect(fixtures.joined).not.toHaveBeenCalled();
    expect(screen.getByText(/no longer available/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Join a gathering' })).toBeDisabled();
  });

  it('stops when hidden, releases native Back, and ignores both keyboard and late native callbacks', async () => {
    fixtures.platform = 'android';
    const view = render(<Harness />);
    const controller = await search();
    const oldBack = fixtures.nativeBack!;
    await act(async () => {
      view.rerender(<Harness visible={false} />);
    });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(fixtures.removeListener).toHaveBeenCalledOnce();
    act(() => {
      oldBack();
    });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fixtures.exited).not.toHaveBeenCalled();
    view.rerender(<Harness />);
    expect(fixtures.controllers).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Find gatherings' })).toBeEnabled();
  });

  it.each(['board', 'connection'] as const)(
    'does not revive a pending %s handoff after hide and show',
    async (stage) => {
      let finish!: (value: unknown) => void;
      const deferred = () =>
        new Promise((resolve) => {
          finish = resolve;
        });
      if (stage === 'board') fixtures.loadGame.mockImplementation(deferred);
      const view = render(<Harness />);
      const controller = await search();
      if (stage === 'connection') controller.connectToGame.mockImplementation(deferred);
      fillJoin();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Join a gathering' }));
      });
      if (stage === 'connection') expect(controller.connectToGame).toHaveBeenCalledOnce();
      await act(async () => {
        view.rerender(<Harness visible={false} />);
      });
      view.rerender(<Harness />);
      await act(async () => {
        finish(stage === 'board' ? { adapter: { id: 'chess' }, Board: () => null } : true);
      });
      expect(controller.stop).toHaveBeenCalledOnce();
      if (stage === 'board') expect(controller.connectToGame).not.toHaveBeenCalled();
      expect(fixtures.joined).not.toHaveBeenCalled();
      expect(fixtures.controllers).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Find gatherings' })).toBeEnabled();
    },
  );
});

/**
 * The titles the iOS app leaves out (app/iosWithheldGames.ts). The browser's
 * list of supported games has no link to them there, and a table an Android
 * host opens for one — Texas Hold'em advertises code 1A, Blackjack 1B — is
 * what a code the app does not know already is: dropped at discovery, so it is
 * never listed and nothing can join it. These run the real controller over a
 * fake radio, so the label and the listing are decoded the way the app decodes
 * them. Android lists and joins the same tables.
 */
describe('titles the iOS app leaves out', () => {
  const withheld = ['texas-holdem', 'blackjack'] as const;
  const offered = (Object.keys(NEARBY_GAME_CODES) as NearbyGameId[]).filter(
    (id) =>
      !(withheld as readonly string[]).includes(id) &&
      (INTERNAL_BUILD || !PREVIEW_GAMES.includes(id)),
  );

  function fakeRadio() {
    let listener: ((event: NativeEvent) => void) | null = null;
    const plugin = {
      start: vi.fn(async () => {}),
      connect: vi.fn(async () => {}),
      send: vi.fn(async () => {}),
      stop: vi.fn(async () => {}),
      addListener: vi.fn(async (_event: 'nearbyEvent', callback: (event: NativeEvent) => void) => {
        listener = callback;
        return {
          remove: async () => {
            listener = null;
          },
        };
      }),
      readHistory: vi.fn(async () => ({ data: null })),
      writeHistory: vi.fn(async () => {}),
      clearHistory: vi.fn(async () => {}),
    } satisfies NearbyPlugin;
    fixtures.radio = plugin;
    return { plugin, emit: (event: NativeEvent) => listener?.(event) };
  }
  /** A host's advertisement as the native layer reports it: its label and public listing. */
  const host = (id: string, label: string, roomName: string, gameId: NearbyGameId) => ({
    type: 'peer' as const,
    id,
    name: label,
    listing: JSON.stringify({
      v: 2,
      label,
      roomName,
      gameId,
      protocol: PROTOCOL_VERSION,
      available: true,
    }),
  });
  const pokerNight = host('holdem-host', 'P-9A1234', 'Poker night', 'texas-holdem');
  const cardNight = host('blackjack-host', 'P-9B1234', 'Card night', 'blackjack');
  const heartsNight = host('hearts-host', 'P-8F1234', 'Hearts night', 'hearts');

  async function discover(radio: ReturnType<typeof fakeRadio>, ...events: NativeEvent[]) {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.search }));
    });
    expect(radio.plugin.start).toHaveBeenCalledOnce();
    await act(async () => {
      for (const event of events) radio.emit(event);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
  }
  async function join(listing: RegExp) {
    fireEvent.click(screen.getByRole('button', { name: listing }));
    fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
      target: { value: 'Guest' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.join }));
    });
  }

  it('links only the supported games in the iOS app', () => {
    fixtures.platform = 'ios';
    render(<Harness />);
    const region = screen.getByRole('region', { name: en.supportedGames });
    const links = within(region).getAllByRole('link');
    expect(links).toHaveLength(INTERNAL_BUILD ? 30 : 26);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      offered.map((id) => `?game=${id}`),
    );
    for (const id of withheld) {
      expect(within(region).queryByRole('link', { name: GAME_TITLES[id] })).not.toBeInTheDocument();
    }
  });

  it('links the supported catalogue on Android', () => {
    fixtures.platform = 'android';
    render(<Harness />);
    const region = screen.getByRole('region', { name: en.supportedGames });
    const links = within(region).getAllByRole('link');
    expect(links).toHaveLength(INTERNAL_BUILD ? 32 : 28);
    for (const id of withheld) {
      expect(within(region).getByRole('link', { name: GAME_TITLES[id] })).toBeVisible();
    }
  });

  it('never lists an Android host’s table for either in the iOS app, so nothing can join it', async () => {
    fixtures.platform = 'ios';
    const radio = fakeRadio();
    render(<Harness />);
    await discover(radio, pokerNight, cardNight);
    expect(screen.getByText(en.noPeers)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Poker night/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Card night/ })).not.toBeInTheDocument();
    for (const id of withheld) expect(screen.queryByText(GAME_TITLES[id])).not.toBeInTheDocument();

    // A table for a title the iOS app offers, found by the same search, still
    // lists and joins — the two above were dropped, not the search.
    await act(async () => {
      radio.emit(heartsNight);
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(screen.queryByRole('button', { name: /Poker night/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Card night/ })).not.toBeInTheDocument();
    await join(/Hearts night Hearts/);
    expect(fixtures.joinedGroup).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ gameId: 'hearts', label: 'P-8F1234' }),
    );
    expect(radio.plugin.connect).not.toHaveBeenCalled();
    expect(fixtures.joined).not.toHaveBeenCalled();
    expect(fixtures.loadGame).not.toHaveBeenCalled();
  });

  it('lists and joins the same tables on Android', async () => {
    fixtures.platform = 'android';
    const radio = fakeRadio();
    render(<Harness />);
    await discover(radio, pokerNight, cardNight);
    expect(screen.queryByText(en.noPeers)).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`Poker night ${GAME_TITLES['texas-holdem']}`),
      }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: /Card night Blackjack/ })).toBeVisible();
    await join(/Card night Blackjack/);
    expect(fixtures.joinedGroup).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ gameId: 'blackjack', label: 'P-9B1234', roomName: 'Card night' }),
    );
  });
});
