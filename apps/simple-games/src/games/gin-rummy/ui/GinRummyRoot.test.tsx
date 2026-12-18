import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import {
  CARD_COUNT,
  createSession,
  isConsistentLog,
  isValidHand,
  MATCH_TARGET,
  opponentOf,
  restoreSession,
  sortedCards,
  YOU,
  type Card,
  type GinRummySession,
  type HandState,
  type Seat,
} from '../game';
import { toPersisted } from '../storage/gamePersistence';
import { GR_STORAGE_KEYS, type PersistedGame, type Stats } from '../storage/schemas';
import { GinRummyRoot } from './GinRummyRoot';

/**
 * A stand-in for the device store. The `kv` prop below is a load-side seam
 * only — saves always go to Capacitor Preferences — so a test that has to read
 * back what a save actually wrote has to stand behind both.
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

// ---------- positions, dealt by hand ----------

/**
 * A position mid-hand, the same way state/GameContext.test.tsx builds one: the
 * two holdings as given, every other card face down. Playing a match into the
 * position these tests need would take a hundred taps and pin nothing extra.
 *
 * The log has to be a history that really could have produced the position,
 * not only one that adds up: the decoder replays it as a hand and refuses a
 * save whose record does not end where the record says it ended
 * (game/types.ts). The shortest history that leaves the seat to move holding
 * eleven with nothing forbidden is the opening one — both players refuse the
 * turned card, and the non-dealer opens from the stock.
 */
function craft(you: readonly Card[], cpu: readonly Card[], turn: Seat): HandState {
  const held = new Set<Card>([...you, ...cpu]);
  const rest: Card[] = [];
  for (let card = 0; card < CARD_COUNT; card++) if (!held.has(card)) rest.push(card);
  const upcard = rest[0]!;
  const hand: HandState = {
    dealer: opponentOf(turn),
    hands: [sortedCards(you), sortedCards(cpu)],
    stock: rest.slice(1),
    discard: [upcard],
    turn,
    phase: 'discard',
    ending: 'none',
    takenFromDiscard: null,
    mustDrawStock: false,
    log: [
      { kind: 'upcard', card: upcard },
      { kind: 'pass', seat: turn },
      { kind: 'pass', seat: opponentOf(turn) },
      { kind: 'draw-stock', seat: turn },
    ],
  };
  // A crafted position the rules could not produce proves nothing, and neither
  // does one whose history the rules could not have produced.
  if (!isValidHand(hand)) throw new Error('crafted hand is not a hand');
  if (!isConsistentLog(hand)) throw new Error('crafted history is not one that could be played');
  return hand;
}

/**
 * The match around the position. On the first hand the move count is not free:
 * it is exactly the actions this hand's log carries (storage/gamePersistence.ts).
 */
const sessionWith = (hand: HandState, scores: [number, number] = [0, 0]): GinRummySession =>
  restoreSession({
    ...createSession('normal', 'gin-uitest'),
    hand,
    scores,
    moveCount: hand.log.length - 1,
  });

/** Three sets and a king: exactly ten deadwood once 2♣ goes down — a knock. */
const LIMIT_HAND = [0, 1, 2, 13, 14, 15, 26, 27, 28, 40, 51];
/** Three runs and the ace of clubs: one deadwood, and it lays off on the aces. */
const TIGHT_HAND = [3, 4, 5, 16, 17, 18, 29, 30, 31, 39];
/** Four aces, four twos and three threes: gin the moment 2♣ goes down. */
const GIN_HAND = [0, 1, 2, 13, 14, 15, 26, 27, 28, 39, 40];
/** Ten scattered cards: no set, no run, eighty points of deadwood. */
const JUNK_HAND = [4, 8, 12, 19, 23, 30, 33, 37, 44, 48];
/** Eleven scattered cards: nothing melds, so nothing here can ever knock. */
const NO_KNOCK_HAND = [6, 8, 12, 19, 21, 23, 33, 37, 44, 48, 50];
/** The card put down to declare with, in both knocking hands above. */
const TWO_OF_CLUBS = /2 of clubs/;

// ---------- mounting ----------

function renderGame(initial: Record<string, string> = {}) {
  const onExit = vi.fn();
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GinRummyRoot onExit={onExit} kv={createMemoryKV(initial)} />
    </SettingsProvider>,
  );
  return { onExit };
}

/** Launches the app against the device store, the way a player's phone does. */
function launch() {
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GinRummyRoot onExit={vi.fn()} />
    </SettingsProvider>,
  );
}

/** The suspended board's own clock, as it survives on disk. */
function storedBoardSeconds(): number {
  const raw = deviceStore.get(GR_STORAGE_KEYS.game);
  if (raw === undefined) return 0;
  return (JSON.parse(raw) as { elapsedSeconds: number }).elapsedSeconds;
}

const tutorialDone = {
  [GR_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
};

const saved = (session: GinRummySession) => ({
  ...tutorialDone,
  [GR_STORAGE_KEYS.game]: JSON.stringify(toPersisted(session, 1)),
});

const table = () => screen.getByRole('group', { name: 'Gin Rummy table' });
const hand = () => screen.getByRole('group', { name: 'Your hand' });

/** Resumes the saved match — always dealt against Normal, above. */
async function resume(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /Normal/ }));
}

/** Lets the local reads and the saves they trigger resolve (promises, not
 * timers, so this works under fake timers too). */
const settle = () => act(async () => undefined);

/** The app goes to background. Android may kill it without another event. */
function background() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  Reflect.deleteProperty(document, 'visibilityState');
}

/** Total play seconds as they survive on disk. */
function storedPlaySeconds(): number {
  const raw = deviceStore.get(GR_STORAGE_KEYS.stats);
  if (raw === undefined) return 0;
  return (JSON.parse(raw) as Stats).totalPlaySeconds;
}

/** The saved match's own clock, which the statistics are booked against. */
function storedElapsedSeconds(): number {
  const raw = deviceStore.get(GR_STORAGE_KEYS.game);
  if (raw === undefined) return 0;
  return (JSON.parse(raw) as PersistedGame).elapsedSeconds;
}

afterEach(async () => {
  cleanup();
  // Unmounting saves: the provider runs its leave sync on the way out
  // (docs/GAME_LIFECYCLE.md「アンマウントで計上する」), and saves are
  // fire-and-forget. Let them land before wiping the store, or the next test
  // launches onto a game it never played.
  await act(async () => undefined);
  deviceStore.clear();
});

// ---------- the first launch ----------

describe('first run', () => {
  it('shows Quick Rules and deals a hand right after', async () => {
    const user = userEvent.setup();
    renderGame();

    expect(await screen.findByText('Draw one, throw one')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Sets and runs')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Knock at ten or less')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));

    // Ten cards each, and the twenty-first face up between them.
    expect(within(hand()).getAllByRole('button')).toHaveLength(10);
    expect(within(table()).getByRole('group', { name: /CPU holds 10 cards/ })).toBeInTheDocument();
  });

  it('does not show Quick Rules again once it is done', async () => {
    renderGame(tutorialDone);

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    expect(screen.queryByText('Draw one, throw one')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start Playing' })).not.toBeInTheDocument();
  });
});

describe('Quick Rules shown again over a suspended match (§9)', () => {
  it('resumes that match on Start Playing, rather than replace it unasked', async () => {
    const user = userEvent.setup();
    // The flags record is gone while a match is suspended in `gr.saveGame`: the
    // two are separate records, so Quick Rules show again (§10) over a hand
    // already three actions in, against Normal.
    renderGame({
      [GR_STORAGE_KEYS.game]: JSON.stringify(
        toPersisted(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU)), 1),
      ),
    });

    expect(await screen.findByText('Draw one, throw one')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));
    await settle();

    // The position that was put down: eleven cards in hand, ten of deadwood.
    expect(within(hand()).getAllByRole('button')).toHaveLength(11);
    expect(screen.getByText(/Deadwood\s*10/)).toBeInTheDocument();
    // Resumed, not dealt: no new match over the slot, no play counted for Easy,
    // and the Normal match not finalized (§8).
    expect(deviceStore.get(GR_STORAGE_KEYS.game)).toBeUndefined();
    expect(deviceStore.get(GR_STORAGE_KEYS.stats)).toBeUndefined();
  });
});

// ---------- the table ----------

describe('the table', () => {
  it('counts the deadwood, always, and shows no clock and no undo', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    // Three sets carry ten of the eleven cards; the king is what is left over,
    // and its ten points are on screen without being asked for.
    expect(screen.getByText(/Deadwood\s*10/)).toBeInTheDocument();

    // Nothing on screen is formatted as a running time (the rules, §8 and §11.2).
    expect(screen.queryByText(/\d+:\d\d/)).not.toBeInTheDocument();
    // And there is no take-back: seeing the reply and then handing the card
    // back is a leak no undo can undo (game/session.ts).
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
  });

  it('arranges the hand into melds and deadwood, and names them', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    // The arrangement is announced, not only drawn: three sets — aces, twos
    // and threes — and the one card no meld would take.
    expect(within(hand()).getAllByRole('button', { name: /meld \d/ })).toHaveLength(10);
    expect(within(hand()).getAllByRole('button', { name: /deadwood$/ })).toHaveLength(1);
    expect(
      within(hand()).getByRole('button', { name: 'K of clubs, deadwood' }),
    ).toBeInTheDocument();
    // Eleven cards, over two rows — one row of six cannot hold them at a tap
    // width the series allows (components/GinRummyTable.tsx).
    expect(hand().querySelectorAll('.gr-hand-row')).toHaveLength(2);
  });
});

// ---------- the knock ----------

describe('the Knock button', () => {
  it('lets the keyboard move between legal cards without committing the lifted card', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);
    const cards = within(hand())
      .getAllByRole('button')
      .filter((card) => !card.hasAttribute('disabled'));
    const first = cards[0]!;
    first.focus();
    await user.keyboard('{Enter}{ArrowLeft}');
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(document.activeElement).toBe(cards.at(-1));
    await user.keyboard('{Enter}');
    expect(first).toHaveAttribute('aria-pressed', 'false');
    expect(cards.at(-1)).toHaveAttribute('aria-pressed', 'true');
    expect(within(hand()).getAllByRole('button')).toHaveLength(11);
    expect(screen.getByRole('button', { name: 'Knock' })).toBeEnabled();
  });

  it('appears only while a knock is actually available', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(NO_KNOCK_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    // Ninety-six points of deadwood and nothing melds: no card put down would
    // leave a hand allowed to declare, so there is nothing to press. Its
    // absence is the answer, and it is never a greyed-out button.
    expect(screen.getByText(/Deadwood\s*96/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Knock' })).not.toBeInTheDocument();
  });

  it('appears the moment one is', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    expect(screen.getByRole('button', { name: 'Knock' })).toBeInTheDocument();
  });
});

// ---------- a hand, and then the next ----------

describe('a hand that settles', () => {
  it('lays the settlement out and waits for the next deal to be asked for', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    await user.click(screen.getByRole('button', { name: 'Knock' }));
    // Two taps, not one: the first lifts the card, the second declares.
    const declare = within(hand()).getByRole('button', { name: TWO_OF_CLUBS });
    await user.click(declare);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await user.click(declare);

    // Ten deadwood knocked into a hand that lays its last card off onto the
    // knocker's own aces: an undercut, and the points go the other way.
    const settlement = screen.getByRole('alertdialog', { name: 'Undercut' });
    expect(within(settlement).getByText('The CPU takes 35')).toBeInTheDocument();
    // The lay-off is shown as the card it was, not folded into a total.
    expect(within(settlement).getByText('Laid off')).toBeInTheDocument();
    expect(within(settlement).getByText('A of clubs')).toBeInTheDocument();

    // Nothing deals the next hand on a timer; the result is the one thing here
    // worth reading.
    await user.click(within(settlement).getByRole('button', { name: 'Next hand' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    // The hand's winner deals the next one, so the upcard is offered here
    // first — and that offer is two named buttons, not a tap on the pile.
    expect(screen.getByRole('button', { name: 'Take' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pass' })).toBeInTheDocument();
  });
});

/**
 * The hand-settlement overlay ("Undercut" above, or a knock/gin result more
 * generally) is not a ConfirmDialog, so it falls outside
 * modalIsolationWiring.test.ts's static gate (issue #120) — `deciding` is
 * folded into the same `.game-content` `inert` expression by hand
 * (GameScreen.tsx `inert={matchOver || deciding || confirmNewGame}`). Gin
 * Rummy has no keyboard input to swallow (it does not call `useGameKeys`), so
 * the contract here is only the pointer half: the table behind the overlay
 * must not be reachable while it is up.
 */
describe('the hand-settlement overlay (issue #120)', () => {
  it('inerts the table behind the settlement, and frees it once the next hand deals', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU))));
    await resume(user);

    await user.click(screen.getByRole('button', { name: 'Knock' }));
    const declare = within(hand()).getByRole('button', { name: TWO_OF_CLUBS });
    await user.click(declare);
    await user.click(declare);

    const settlement = screen.getByRole('alertdialog', { name: 'Undercut' });

    // `.game-content` wraps the whole table, so the table's own group
    // reaching a `[inert]` ancestor says the same thing the table itself is
    // inert to.
    expect(table().closest('[inert]')).not.toBeNull();

    await user.click(within(settlement).getByRole('button', { name: 'Next hand' }));

    // The next deal is on screen and the table answers again.
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(table().closest('[inert]')).toBeNull();
  });
});

describe('a match that ends', () => {
  it('states the score and offers a free rematch', async () => {
    const user = userEvent.setup();
    renderGame(saved(sessionWith(craft(GIN_HAND, JUNK_HAND, YOU))));
    await resume(user);

    await user.click(screen.getByRole('button', { name: 'Knock' }));
    const declare = within(hand()).getByRole('button', { name: TWO_OF_CLUBS });
    await user.click(declare);
    await user.click(declare);

    // Gin against eighty points of deadwood is a hundred and five — past the
    // target in one hand, so the match ends rather than dealing another.
    const result = screen.getByRole('alertdialog', { name: 'You win!' });
    expect(within(result).getByText('You take 105')).toBeInTheDocument();
    expect(within(result).getByText(String(MATCH_TARGET + 5))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next hand' })).not.toBeInTheDocument();
    expect(within(result).getByRole('button', { name: 'New Game' })).toBeInTheDocument();
  });
});

// ---------- the play clock ----------

describe('backgrounding', () => {
  // Play, background the app, let Android kill it, come back: the match
  // returns, and so must the seconds. The session save alone cannot carry them
  // — `activate` treats a restored session's elapsedSeconds as already
  // counted, so anything not booked before the kill is gone for good.
  it('books play time before the app can be killed, and never twice', async () => {
    deviceStore.set(GR_STORAGE_KEYS.flags, tutorialDone[GR_STORAGE_KEYS.flags]!);
    // The play clock is a plain interval, so it has to be faked before the game
    // screen mounts — which rules out userEvent here (it waits on real timers).
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      background();
      await settle();
      expect(storedPlaySeconds()).toBe(5);

      // The process dies here; nothing else runs. Relaunch and resume.
      cleanup();
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Resume/ }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_000);
      });
      background();
      await settle();
      // Eight seconds of play, counted once: the restored five are neither
      // lost nor booked a second time.
      expect(storedPlaySeconds()).toBe(8);
    } finally {
      vi.useRealTimers();
    }
  });
});

// ---------- the shortcut door ----------

/**
 * A pinned home-screen shortcut, and what Gin Rummy does about it (issue #113).
 * The shell says only which door was used; every decision below is this game's,
 * taken from its own one match slot (§9).
 */
describe('a home-screen shortcut', () => {
  /** The same launch as `renderGame`, entered by the other door. */
  function renderShortcut(initial: Record<string, string> = {}) {
    const onExit = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <GinRummyRoot onExit={onExit} entry="shortcut" kv={createMemoryKV(initial)} />
      </SettingsProvider>,
    );
    return { onExit };
  }

  /** The same as `launch`, against the device store, by the shortcut door. */
  function launchFromShortcut() {
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <GinRummyRoot onExit={vi.fn()} entry="shortcut" />
      </SettingsProvider>,
    );
  }

  const suspended = () => saved(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU)));
  const anyTable = () => screen.queryByRole('group', { name: 'Gin Rummy table' });
  /** The opponent picker is the whole home screen, and Easy is always on it. */
  const anyHome = () => screen.queryByRole('button', { name: /Easy/ });

  it('opens the suspended match straight onto the table', async () => {
    renderShortcut(suspended());

    // No opponent to choose, because the match already has one: the shortcut
    // lands on the position, mid-hand, exactly as it was put down.
    expect(await screen.findByRole('group', { name: 'Gin Rummy table' })).toBeInTheDocument();
    expect(screen.getByText(/Deadwood\s*10/)).toBeInTheDocument();
    expect(anyHome()).not.toBeInTheDocument();
  });

  it('leaves the table for this game’s home, not the collection', async () => {
    const user = userEvent.setup();
    const { onExit } = renderShortcut(suspended());
    await screen.findByRole('group', { name: 'Gin Rummy table' });

    await user.click(screen.getByRole('button', { name: 'Home' }));

    // One step back from the table is this game's home, whichever door the
    // table was reached through: the way in did not add a screen to undo.
    expect(anyHome()).toBeInTheDocument();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('opens the home screen when there is no match to come back to', async () => {
    renderShortcut(tutorialDone);

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    expect(anyTable()).not.toBeInTheDocument();
  });

  // The single-slot form of "do not guess". With one slot there is never a
  // second candidate to rank — the only way the answer can be "no match" is
  // the loader refusing this one, and a refused save is read past, never
  // replaced: §9「壊れた保存は読み捨ててホームへ戻る(勝手に新しい対局を始めない)」.
  it('opens the home screen when the save cannot be trusted, and deals nothing', async () => {
    const session = sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU));
    // One move that left no trace in the hand's own history. On the first hand
    // the count is not free — it is the log, exactly — so the record is
    // claiming a turn that never happened, and the loader refuses it.
    const tampered = { ...toPersisted(session, 1), moveCount: session.moveCount + 1 };
    renderShortcut({ ...tutorialDone, [GR_STORAGE_KEYS.game]: JSON.stringify(tampered) });

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    expect(anyTable()).not.toBeInTheDocument();
    // Nothing was dealt to fill the gap: the opponent buttons are an offer,
    // and a launch that found no match has not played one.
    expect(screen.queryByRole('button', { name: /Resume/ })).not.toBeInTheDocument();
  });

  it('is the only door that resumes: a tile on the collection still opens the home', async () => {
    renderGame(suspended());

    expect(await screen.findByRole('button', { name: /Normal.*Resume/ })).toBeInTheDocument();
    expect(anyTable()).not.toBeInTheDocument();
  });

  it('teaches the game first on a launch that has never seen Quick Rules', async () => {
    // The flag is missing while the match is not: a failed flag write, or
    // flags cleared on their own. The shortcut is still not a way past §10.
    //
    // Both halves have to be seeded together for this to pin anything. A
    // shortcut against an empty store lands on Quick Rules whatever the gate
    // says — there is no match to open — so only a launch that *could* have
    // resumed shows that it deliberately did not.
    renderShortcut({
      [GR_STORAGE_KEYS.game]: JSON.stringify(
        toPersisted(sessionWith(craft(LIMIT_HAND, TIGHT_HAND, YOU)), 1),
      ),
    });

    expect(await screen.findByText('Draw one, throw one')).toBeInTheDocument();
    expect(anyTable()).not.toBeInTheDocument();
  });

  // The counterpart of the backgrounding test above, and the reason the two
  // clock refs are seeded at all: mounting onto the table skips `activate`, so
  // the seconds already played have to arrive as *already booked* some other
  // way, or they are counted twice (§9).
  it('does not book the resumed match’s play seconds a second time', async () => {
    deviceStore.set(GR_STORAGE_KEYS.flags, tutorialDone[GR_STORAGE_KEYS.flags]!);
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /Easy/ }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
      background();
      await settle();
      expect(storedPlaySeconds()).toBe(5);

      // The process dies here. The next launch is the shortcut, straight onto
      // the table — no Resume tap in between.
      cleanup();
      launchFromShortcut();
      await settle();
      expect(anyTable()).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3_000);
      });
      background();
      await settle();
      // Eight seconds of play, counted once: the restored five are not booked
      // a second time (that would read 13).
      expect(storedPlaySeconds()).toBe(8);
      // And the match's own clock carried on from five rather than restarting
      // at zero — a live clock left at zero writes the save *down* to three
      // here, losing the five for good while the total above still reads 8.
      expect(storedElapsedSeconds()).toBe(8);
    } finally {
      vi.useRealTimers();
    }
  });
});

// ---------- home ----------

describe('home', () => {
  it('reports a record per opponent, and no streak', async () => {
    const user = userEvent.setup();
    renderGame(tutorialDone);
    await user.click(await screen.findByRole('button', { name: 'Statistics' }));

    expect(screen.getAllByText('Games played')).toHaveLength(3);
    expect(screen.getAllByText('Wins')).toHaveLength(3);
    expect(screen.getAllByText('Losses')).toHaveLength(3);
    // A match ends when somebody passes a hundred: there is no draw to report.
    expect(screen.queryByText('Draws')).not.toBeInTheDocument();
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
  });

  it('exits to the collection', async () => {
    const user = userEvent.setup();
    const { onExit } = renderGame(tutorialDone);

    expect(await screen.findByRole('button', { name: /Easy/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All games' }));
    expect(onExit).toHaveBeenCalledTimes(1);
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
    deviceStore.set(GR_STORAGE_KEYS.flags, tutorialDone[GR_STORAGE_KEYS.flags]!);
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
      background();
      await settle();
      expect(storedBoardSeconds()).toBe(9);

      // The process dies here. Relaunch and stop on the game's own home.
      cleanup();
      launch();
      await settle();
      expect(screen.getByRole('button', { name: 'Statistics' })).toBeInTheDocument();

      // Away again without ever resuming: the nine seconds are still there.
      background();
      await settle();
      expect(storedBoardSeconds()).toBe(9);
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
    deviceStore.set(GR_STORAGE_KEYS.flags, tutorialDone[GR_STORAGE_KEYS.flags]!);
    vi.useFakeTimers();
    try {
      launch();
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
