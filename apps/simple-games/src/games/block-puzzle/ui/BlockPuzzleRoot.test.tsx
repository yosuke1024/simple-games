import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import { createSession, pieceById, placePiece, toneOfPiece } from '../game';
import { toPersisted } from '../storage/gamePersistence';
import { BP_STORAGE_KEYS } from '../storage/schemas';
import { BlockPuzzleRoot } from './BlockPuzzleRoot';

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

function renderGame(initial: Record<string, string> = {}) {
  const onExit = vi.fn();
  const kv = createMemoryKV(initial);
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <BlockPuzzleRoot onExit={onExit} kv={kv} />
    </SettingsProvider>,
  );
  return { onExit, kv };
}

/** Launches the app against the device store, the way a player's phone does. */
function launch() {
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <BlockPuzzleRoot onExit={vi.fn()} />
    </SettingsProvider>,
  );
}

/** The app goes to background. Android may kill it without another event. */
function background() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  Reflect.deleteProperty(document, 'visibilityState');
}

const tutorialDone = {
  [BP_STORAGE_KEYS.flags]: JSON.stringify({ schemaVersion: 1, tutorialCompleted: true }),
};

/** A pinned board, so the test knows exactly which three pieces are on offer. */
const SEED = 'block-uitest';
const PINNED = createSession(SEED);

const savedGame = {
  ...tutorialDone,
  [BP_STORAGE_KEYS.game]: JSON.stringify(toPersisted(PINNED, 1)),
};

/** Lets the async record loads and the fire-and-forget saves land. */
const settle = () => act(async () => undefined);

/** Total play seconds as they survive on disk. */
const storedPlaySeconds = (): number => {
  const raw = deviceStore.get(BP_STORAGE_KEYS.stats);
  return raw === undefined ? 0 : (JSON.parse(raw) as { totalPlaySeconds: number }).totalPlaySeconds;
};

/** The suspended board's own clock, as it survives on disk (§10). */
const storedElapsedSeconds = (): number => {
  const raw = deviceStore.get(BP_STORAGE_KEYS.game);
  return raw === undefined ? 0 : (JSON.parse(raw) as { elapsedSeconds: number }).elapsedSeconds;
};

const board = () => screen.getByRole('group', { name: 'Block board, 8 by 8' });
const tray = () => screen.getByRole('group', { name: 'Pieces' });

const cell = (row: number, col: number) =>
  within(board()).getByRole('button', { name: `Row ${row}, column ${col}: empty` });

/** How many squares the piece in a slot covers — its score if nothing clears. */
const cellsInSlot = (slot: number) => pieceById(PINNED.tray[slot])!.cells.length;

/** A cell of the pretend board below, in CSS pixels. */
const CELL_PX = 40;

/**
 * jsdom lays nothing out, so the drag is measured against a rectangle handed
 * to the board by force. Everything else about the gesture is real.
 */
function giveBoardALayout(): void {
  vi.spyOn(board(), 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: CELL_PX * 8,
    height: CELL_PX * 8,
    right: CELL_PX * 8,
    bottom: CELL_PX * 8,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

/**
 * Where a finger has to be for the piece in `slot` to land with its top-left
 * corner on (row, col): the board's own arithmetic run backwards. The piece
 * rides with its bottom row one row above the fingertip's cell and centred on
 * it, the same way for every shape (§3).
 */
function pointerFor(slot: number, row: number, col: number) {
  const piece = pieceById(PINNED.tray[slot])!;
  const fingerRow = row + (piece.height - 1) + 1;
  const fingerCol = col + Math.floor((piece.width - 1) / 2);
  // The middle of the fingertip's cell, so rounding cannot pick a neighbour.
  return {
    clientX: CELL_PX * (fingerCol + 0.5),
    clientY: CELL_PX * (fingerRow + 0.5),
  };
}

async function resume(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Resume' }));
}

afterEach(async () => {
  cleanup();
  // Unmounting saves: the provider runs its leave sync on the way out
  // (docs/GAME_LIFECYCLE.md「アンマウントで計上する」), and saves are
  // fire-and-forget. Let them land before wiping the store, or the next test
  // launches onto a game it never played.
  await act(async () => undefined);
  deviceStore.clear();
  vi.restoreAllMocks();
});

describe('first run', () => {
  it('shows Quick Rules and starts a board right after (§11)', async () => {
    const user = userEvent.setup();
    renderGame();

    expect(await screen.findByText('Drag a piece in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Fill a row or column')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Play until nothing fits')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));

    // An empty 8×8 board and three pieces on offer (§1).
    expect(within(board()).getAllByRole('button')).toHaveLength(64);
    expect(within(tray()).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByText(/Score\s*0/)).toBeInTheDocument();
  });
});

describe('Quick Rules shown again over a suspended game (§10)', () => {
  it('resumes that game on Start Playing, rather than replace it unasked', async () => {
    const user = userEvent.setup();
    // The flags record is gone while a game is suspended in the one slot: the
    // two are separate records (§10), so Quick Rules show again over a board
    // with a piece already down.
    const played = placePiece(PINNED, 0, 0, 0)!;
    renderGame({ [BP_STORAGE_KEYS.game]: JSON.stringify(toPersisted(played, 1)) });

    expect(await screen.findByText('Drag a piece in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Start Playing' }));
    await settle();

    // The board that was left: the piece still down, its score still scored,
    // and its slot in the tray still spent.
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(screen.getByText(new RegExp(`Score\\s*${cellsInSlot(0)}`))).toBeInTheDocument();
    expect(within(tray()).getByRole('button', { name: 'Piece 1, already placed' })).toBeDisabled();
    // Resumed, not started: no new board over the slot, and no play counted (§9).
    expect(deviceStore.get(BP_STORAGE_KEYS.game)).toBeUndefined();
    expect(deviceStore.get(BP_STORAGE_KEYS.stats)).toBeUndefined();
  });
});

describe('playing', () => {
  it('places a piece by tapping it and then a cell, and scores it (§3, §5)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    const piece = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    await user.click(piece);
    expect(within(tray()).getByRole('button', { name: 'Piece 1 selected' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // The piece's first filled cell lands on the tapped cell (§3).
    await user.click(cell(3, 3));

    const placed = cellsInSlot(0);
    expect(screen.getByText(new RegExp(`Score\\s*${placed}`))).toBeInTheDocument();
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(placed);
    // The slot is spent, and the tray keeps its three places (§1).
    expect(within(tray()).getByRole('button', { name: 'Piece 1, already placed' })).toBeDisabled();
    expect(within(tray()).getAllByRole('button')).toHaveLength(3);
  });

  it('takes the placement back, whole and for nothing (§7)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    const undo = () => screen.getByRole('button', { name: 'Undo' });
    expect(undo()).toBeDisabled();

    await user.click(within(tray()).getByRole('button', { name: /^Piece 1,/ }));
    await user.click(cell(3, 3));
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(undo()).toBeEnabled();

    await user.click(undo());
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(screen.getByText(/Score\s*0/)).toBeInTheDocument();
    expect(within(tray()).getByRole('button', { name: /^Piece 1,/ })).toBeInTheDocument();
    expect(undo()).toBeDisabled();
  });

  it('paints a placed piece in the tone its tray slot shows, and undo takes it back (§7, §12)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    const tone = `bp-tone-${toneOfPiece(PINNED.tray[0]!)}`;
    const slot = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    expect(slot.querySelector('.bp-piece')).toHaveClass(tone);

    await user.click(slot);
    await user.click(cell(3, 3));
    const filled = Array.from(board().querySelectorAll('.bp-cell-filled'));
    expect(filled).toHaveLength(cellsInSlot(0));
    for (const square of filled) expect(square).toHaveClass(tone);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(board().querySelectorAll('[class*="bp-tone-"]')).toHaveLength(0);
  });

  it('carries the piece on the board while dragging and places it on release (§3)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();

    const piece = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    const target = pointerFor(0, 2, 2);
    // The press starts on the piece, well away from where it will be let go.
    fireEvent.pointerDown(piece, { pointerId: 1, clientX: 40, clientY: 600 });
    fireEvent.pointerMove(piece, { pointerId: 1, ...target });

    // The landing is legal, so the board shows where the piece would go, and
    // nothing has been placed yet.
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(cellsInSlot(0));
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);

    fireEvent.pointerUp(piece, { pointerId: 1, ...target });
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(0);
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(screen.getByText(new RegExp(`Score\\s*${cellsInSlot(0)}`))).toBeInTheDocument();
  });

  it('shares tap previews with a single keyboard entry, Escape and a return to the tray', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    const slots = within(tray()).getAllByRole('button');
    const cells = within(board()).getAllByRole('button');
    expect(cells.filter((cell) => cell.tabIndex === 0)).toHaveLength(1);
    slots[0]!.focus();
    await user.keyboard('{Enter}');
    expect(cells[0]).toHaveFocus();
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowDown}{ArrowRight}');
    expect(cell(3, 3)).toHaveFocus();
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(cellsInSlot(0));
    await user.keyboard('{Escape}');
    expect(slots[0]).toHaveFocus();
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(0);
    await user.keyboard(' ');
    expect(cell(3, 3)).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(slots[1]).toHaveFocus();
    await user.keyboard('{Control>}z{/Control}');
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(cells.filter((cell) => cell.tabIndex === 0)).toHaveLength(1);
  });

  it('ignores extra fingers and accepts the next tap if a captured drag ends without a click', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();
    const [first, second] = within(tray()).getAllByRole('button');
    const start = { pointerId: 1, button: 0, clientX: 40, clientY: 600 };
    const end = { ...start, ...pointerFor(0, 2, 2) };
    fireEvent.pointerDown(first!, start);
    fireEvent.pointerMove(first!, end);
    fireEvent.pointerDown(second!, { ...start, pointerId: 2 });
    fireEvent.pointerUp(second!, { ...end, pointerId: 2 });
    fireEvent.click(second!, { detail: 1 });
    expect(second).not.toHaveAttribute('aria-pressed', 'true');
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(cellsInSlot(0));
    fireEvent.lostPointerCapture(first!, end);
    fireEvent.pointerUp(first!, end);
    expect(board().querySelectorAll('.bp-cell-ghost,.bp-cell-filled')).toHaveLength(0);
    await user.click(second!);
    expect(second).toHaveAttribute('aria-pressed', 'true');
    fireEvent.pointerDown(first!, start);
    fireEvent.pointerMove(first!, end);
    fireEvent.pointerCancel(first!, end);
    fireEvent.click(second!, { detail: 0 });
    expect(second).toHaveAttribute('aria-pressed', 'true');
  });

  /**
   * Pointer capture retargets `pointerup` to the tray button the drag started
   * on, and a real browser still raises the `click` that a press-and-release
   * on a button always leaves behind — on the very button the tap path reads
   * as "select this piece". Nothing may answer that click a second time
   * (issue #120): the drag above was the whole move, placement included.
   */
  it('does not let the click a completed drag leaves behind touch anything again (issue #120)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();

    const piece = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    const target = pointerFor(0, 2, 2);
    fireEvent.pointerDown(piece, { pointerId: 1, clientX: 40, clientY: 600 });
    fireEvent.pointerMove(piece, { pointerId: 1, ...target });
    fireEvent.pointerUp(piece, { pointerId: 1, ...target });
    const placed = cellsInSlot(0);
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(placed);

    fireEvent.click(piece, { detail: 1 });

    // Nothing moved a second time, and the spent slot was not re-selected.
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(placed);
    expect(screen.getByText(new RegExp(`Score\\s*${placed}`))).toBeInTheDocument();
    expect(piece).not.toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the piece on screen where it will not fit, and refuses the drop (§3)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();

    // Put the first piece down, then try to lay the second one across it.
    const first = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    const landing = pointerFor(0, 2, 2);
    fireEvent.pointerDown(first, { pointerId: 1, clientX: 40, clientY: 600 });
    fireEvent.pointerMove(first, { pointerId: 1, ...landing });
    fireEvent.pointerUp(first, { pointerId: 1, ...landing });
    const filled = cellsInSlot(0);
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(filled);

    // Aimed so the second piece's first cell lands on one the first piece
    // took — an overlap by construction, whatever the two shapes are.
    const taken = pieceById(PINNED.tray[0])!.cells[0]!;
    const anchor = pieceById(PINNED.tray[1])!.cells[0]!;
    const onTop = pointerFor(1, 2 + taken.row - anchor.row, 2 + taken.col - anchor.col);
    const second = within(tray()).getByRole('button', { name: /^Piece 2,/ });
    fireEvent.pointerDown(second, { pointerId: 2, clientX: 40, clientY: 600 });
    fireEvent.pointerMove(second, { pointerId: 2, ...onTop });

    // Still drawn — that is the whole point — but as a piece that will not go
    // rather than as a landing.
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(0);
    expect(board().querySelectorAll('.bp-cell-ghost-blocked').length).toBeGreaterThan(0);

    fireEvent.pointerUp(second, { pointerId: 2, ...onTop });
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(filled);

    // The trailing click a browser still raises for the refused drag must
    // not fall through to the tap path and select the piece it just carried
    // (issue #120) — a refusal is not owed a second chance at the same click.
    fireEvent.click(second, { detail: 1 });
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(filled);
    expect(second).not.toHaveAttribute('aria-pressed', 'true');
  });

  it('returns a piece dropped off the board to the tray, silently (§3)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();

    const piece = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    fireEvent.pointerDown(piece, { pointerId: 1, clientX: 40, clientY: 600 });
    // Far below the board: the whole piece is off it, so there is nothing to
    // draw on the board and nothing to commit.
    fireEvent.pointerMove(piece, { pointerId: 1, clientX: 40, clientY: 900 });
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(0);
    expect(board().querySelectorAll('.bp-cell-ghost-blocked')).toHaveLength(0);

    fireEvent.pointerUp(piece, { pointerId: 1, clientX: 40, clientY: 900 });
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(screen.getByText(/Score\s*0/)).toBeInTheDocument();
    // The piece is still on offer, and the drag did not select it either.
    expect(within(tray()).getByRole('button', { name: /^Piece 1,/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    // Same trailing click after an off-board drop: still nothing to see, and
    // the tap path's selection was never reached (issue #120).
    fireEvent.click(piece, { detail: 1 });
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(piece).toHaveAttribute('aria-pressed', 'false');
  });

  it('does nothing at all when the tap has no piece selected (§3)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    await user.click(cell(4, 4));
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(screen.getByText(/Score\s*0/)).toBeInTheDocument();
  });

  it('shows no clock while playing (§12)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    expect(screen.queryByText(/\d+:\d\d/)).not.toBeInTheDocument();
  });

  /**
   * `pointercancel` is the platform pulling a gesture out from under the
   * player — a system edge swipe, the app losing the window — and it must
   * leave exactly what a drag that never happened would (issue #120): no
   * ghost, nothing placed, and the tray slot no longer drawn as lifted out.
   */
  it('ends a cancelled drag cleanly, and leaves the tap path alive (issue #120)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);
    giveBoardALayout();

    const piece = within(tray()).getByRole('button', { name: /^Piece 1,/ });
    const target = pointerFor(0, 2, 2);
    fireEvent.pointerDown(piece, { pointerId: 1, clientX: 40, clientY: 600 });
    fireEvent.pointerMove(piece, { pointerId: 1, ...target });

    // Past the threshold and over a legal cell: the ghost is the piece's own
    // shape, same as any other drag in flight.
    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(cellsInSlot(0));

    fireEvent.pointerCancel(piece, { pointerId: 1, ...target });

    expect(board().querySelectorAll('.bp-cell-ghost')).toHaveLength(0);
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(tray().querySelectorAll('.bp-slot-dragging')).toHaveLength(0);

    // The trailing click a browser still raises for the cancelled gesture is
    // swallowed the same way a completed drag's is.
    fireEvent.click(piece, { detail: 1 });
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(piece).not.toHaveAttribute('aria-pressed', 'true');

    // And the tap path itself was never touched by any of this: a plain tap
    // afterwards still selects the piece.
    await user.click(piece);
    expect(piece).toHaveAttribute('aria-pressed', 'true');
  });

  /**
   * The New Game dialog sits over the board, but its overlay only stops a
   * mouse — a screen reader's virtual cursor or Shift+Tab from the dialog's
   * own Cancel button would still land on a cell behind it unless the board
   * is actually pulled out of the tree (docs/ARCHITECTURE.md「モーダルの間、
   * 盤面は inert」, issue #120).
   */
  it('puts the board out of reach while the New Game dialog is up (issue #120)', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    expect(board().closest('[inert]')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'New Game' }));
    expect(board().closest('[inert]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(board().closest('[inert]')).toBeNull();
  });
});

/* Keyboard undo is the same action after a tap, key or drag placement. */
describe('keyboard (issue #93)', () => {
  it('Ctrl+Z undoes the same as the Undo button', async () => {
    const user = userEvent.setup();
    renderGame(savedGame);
    await resume(user);

    const undo = () => screen.getByRole('button', { name: 'Undo' });
    expect(undo()).toBeDisabled();

    await user.click(within(tray()).getByRole('button', { name: /^Piece 1,/ }));
    await user.click(cell(3, 3));
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(undo()).toBeEnabled();

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });

    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(0);
    expect(screen.getByText(/Score\s*0/)).toBeInTheDocument();
    expect(within(tray()).getByRole('button', { name: /^Piece 1,/ })).toBeInTheDocument();
    expect(undo()).toBeDisabled();
  });
});

describe('home', () => {
  it('exits to the collection', async () => {
    const user = userEvent.setup();
    const { onExit } = renderGame(tutorialDone);

    await user.click(await screen.findByRole('button', { name: 'All games' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('reports the local record, and no streak (§9)', async () => {
    const user = userEvent.setup();
    renderGame(tutorialDone);
    await user.click(await screen.findByRole('button', { name: 'Statistics' }));

    expect(screen.getByText('Best score')).toBeInTheDocument();
    expect(screen.getByText('Lines cleared')).toBeInTheDocument();
    expect(screen.getByText('Total play time')).toBeInTheDocument();
    expect(screen.queryByText(/streak/i)).not.toBeInTheDocument();
  });
});

describe('play time (§9)', () => {
  // Replacing a running board is the one exit that nothing else comes back
  // for: `activate` resets the clock refs to the new game's zero, so seconds
  // not booked before that are gone. A player who taps New Game after ten
  // minutes without once leaving the screen kept none of them.
  it('books the running board’s seconds before a new one replaces it', async () => {
    // The play clock is a plain interval, so it has to be faked before the
    // game screen mounts — which rules out userEvent here.
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
      await settle();

      act(() => vi.advanceTimersByTime(7_000));
      expect(storedPlaySeconds()).toBe(0);

      // New Game, from the top bar, without ever leaving the game screen.
      fireEvent.click(screen.getByRole('button', { name: 'New Game' }));
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      await settle();
      expect(storedPlaySeconds()).toBe(7);

      // And the seven are not booked a second time by the next exit.
      act(() => vi.advanceTimersByTime(2_000));
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();
      expect(storedPlaySeconds()).toBe(9);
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
    deviceStore.set(BP_STORAGE_KEYS.flags, tutorialDone[BP_STORAGE_KEYS.flags]!);
    // The play clock is a plain interval, so it has to be faked before the game
    // screen mounts — which rules out userEvent here (it waits on real timers).
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /New Game/ }));

      act(() => vi.advanceTimersByTime(9_000));
      background();
      await settle();
      expect(storedElapsedSeconds()).toBe(9);

      // The process dies here. Relaunch and stop on the game's own home.
      cleanup();
      launch();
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
 * A pinned home-screen shortcut, and what Block Puzzle does about it (issue
 * #113). The shell says only which door the launch came through; every
 * decision below is this game's, taken from its one save slot (§10).
 *
 * One slot is why there is no ambiguity to resolve here: "the game they were
 * playing" cannot have two answers, and `loadSavedGame` already returns null
 * for a board that is out of room or unreadable. So the whole question is
 * whether there is a board to come back to — and whether Quick Rules are
 * behind the player yet (§11).
 */
describe('a home-screen shortcut', () => {
  /**
   * The records the next launch reads. The `kv` prop is a load-side seam
   * only, so what the game actually saved has to be handed back to it; the
   * flag alongside is the one a first run wrote long before any of this.
   */
  const stored = () => ({ ...tutorialDone, ...Object.fromEntries(deviceStore) });

  /** The same records a launch reads, entered by the other door. */
  function launchFromShortcut(initial: Record<string, string> = stored()) {
    const onExit = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <BlockPuzzleRoot onExit={onExit} entry="shortcut" kv={createMemoryKV(initial)} />
      </SettingsProvider>,
    );
    return { onExit };
  }

  /**
   * Leaves one suspended board on the device store the way a player leaves
   * one: resume the pinned game, put a piece down so the board is
   * recognisably the one that was left, then go back to the game's home (§10).
   */
  async function suspendOneBoard(user: ReturnType<typeof userEvent.setup>) {
    renderGame(savedGame);
    await resume(user);
    await user.click(within(tray()).getByRole('button', { name: /^Piece 1,/ }));
    await user.click(cell(3, 3));
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await settle();
    cleanup();
  }

  const boardOrNull = () => screen.queryByRole('group', { name: 'Block board, 8 by 8' });
  const resumeButton = () => screen.queryByRole('button', { name: 'Resume' });

  it('opens the suspended game straight onto its board', async () => {
    const user = userEvent.setup();
    await suspendOneBoard(user);

    launchFromShortcut();
    await settle();

    // The board that was left, not a fresh one: the piece is still down and
    // the score it scored is still on the screen (§10).
    expect(boardOrNull()).toBeInTheDocument();
    expect(board().querySelectorAll('.bp-cell-filled')).toHaveLength(cellsInSlot(0));
    expect(screen.getByText(new RegExp(`Score\\s*${cellsInSlot(0)}`))).toBeInTheDocument();
    expect(resumeButton()).not.toBeInTheDocument();
  });

  it('leaves that board for this game’s home, not the collection', async () => {
    const user = userEvent.setup();
    await suspendOneBoard(user);

    const { onExit } = launchFromShortcut();
    await settle();
    await user.click(screen.getByRole('button', { name: 'Home' }));

    // One step back from a board is this game's home, whichever door the
    // board was reached through: the way in did not add a screen to undo.
    expect(resumeButton()).toBeInTheDocument();
    expect(onExit).not.toHaveBeenCalled();
  });

  it('opens the home screen when nothing is suspended', async () => {
    launchFromShortcut(tutorialDone);
    await settle();

    // Nothing to come back to is not a reason to start something: a new board
    // spends a play and writes it to the statistics (§9), and nobody asked.
    expect(boardOrNull()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Game/ })).toBeInTheDocument();
  });

  it('is the only door that resumes: a tile on the collection still opens the home', async () => {
    const user = userEvent.setup();
    await suspendOneBoard(user);

    renderGame(stored());
    await settle();

    expect(boardOrNull()).not.toBeInTheDocument();
    expect(resumeButton()).toBeInTheDocument();
  });

  it('teaches the game first on a launch that has never seen Quick Rules', async () => {
    const user = userEvent.setup();
    await suspendOneBoard(user);

    // A saved board with the flag gone is reachable — the two are separate
    // records and a corrupt one reads back as its default. The shortcut must
    // not become the way past Quick Rules (§11); if it did, the flag would
    // never be written and every later launch would show them again.
    launchFromShortcut(Object.fromEntries(deviceStore));

    expect(await screen.findByText('Drag a piece in')).toBeInTheDocument();
    expect(boardOrNull()).not.toBeInTheDocument();
  });

  // The counterpart of the play-time test above. Mounting straight onto the
  // board is the one way onto it that skips `activate`, so it is the one way
  // the two clock refs can be left at zero — and neither mistake it allows
  // shows up on screen.
  it('does not book the resumed board’s play seconds a second time', async () => {
    // The play clock is a plain interval, so it has to be faked before the
    // game screen mounts — which rules out userEvent here.
    vi.useFakeTimers();
    try {
      renderGame(savedGame);
      await settle();
      fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
      await settle();
      act(() => vi.advanceTimersByTime(5_000));
      // Home saves the board and books what it played, same as backgrounding.
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();
      expect(storedPlaySeconds()).toBe(5);
      expect(storedElapsedSeconds()).toBe(5);
      cleanup();

      launchFromShortcut();
      await settle();
      expect(boardOrNull()).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(3_000));
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await settle();

      // Eight seconds played, counted once. Booking the restored five again
      // would read 13; and had the board's own clock restarted at zero, the
      // save would have written those five away.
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
  // the board's clock and from the statistics both.
  it('books the seconds played since the last sync, once, and not again on remount', async () => {
    deviceStore.set(BP_STORAGE_KEYS.flags, tutorialDone[BP_STORAGE_KEYS.flags]!);
    vi.useFakeTimers();
    try {
      launch();
      await settle();
      fireEvent.click(screen.getByRole('button', { name: /New Game/ }));

      // A background books the first five, as it always has.
      act(() => vi.advanceTimersByTime(5_000));
      background();
      await settle();
      expect(storedPlaySeconds()).toBe(5);

      // Three more, then Back: the Root is simply unmounted.
      act(() => vi.advanceTimersByTime(3_000));
      cleanup();
      await settle();
      expect(storedPlaySeconds()).toBe(8);
      expect(storedElapsedSeconds()).toBe(8);

      // Forward again, and away again at once: the board still says eight,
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
