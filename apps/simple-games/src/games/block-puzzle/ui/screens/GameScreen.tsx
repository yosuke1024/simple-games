/**
 * The Block Puzzle game screen (docs/BLOCK_PUZZLE_RULES.md §3, §7, §12).
 *
 * Two ways in, one move. A drag carries the piece on the board's own grid,
 * one row above the fingertip, and the board shows it there for the whole
 * gesture — fitting or not (§3). A tap picks a piece and then a cell, which
 * is how this game is played without a drag at all — by assistive technology,
 * by an external input, by anyone whose hands do not do drags today. Both end
 * in the same pure `placePiece`, so neither can drift into being the one that
 * really works.
 *
 * The drag used to show the piece only where it would fit, which meant the
 * screen went blank exactly while the player was hunting for a place to put
 * it — "I cannot tell where I am aiming" was the whole of it. What the board
 * draws now is the piece itself, so aiming is looking rather than predicting.
 *
 * A drop that is not legal still does nothing and says nothing (§3): the
 * piece is back in the tray, the board is untouched, and the game has no
 * opinion about it. The mistake was free, so it needs no scolding — but it is
 * visible before it happens, which is a different thing.
 *
 * The score is on screen because it is the game's own measure. The clock is
 * not, at all (§12) — elapsed time exists only in the statistics.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconRetry, IconUndo } from '@/ui/components/icons';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import '@/ui/boards/tray.css';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { AnimatedNumber } from '@/ui/components/AnimatedNumber';
import {
  BOARD_SIZE,
  canPlace,
  clearPreview,
  pieceById,
  pieceCellsOnBoard,
  type Board,
  type Piece,
} from '../../game';
import { useBlockPuzzle } from '../../state/GameContext';
import { BlockBoard } from '../components/BlockBoard';
import { BlockResultOverlay } from '../components/BlockResultOverlay';
import { BlockTray } from '../components/BlockTray';

/**
 * How many empty rows sit between the fingertip's cell and the bottom of the
 * carried piece (§3). It is a whole number of cells, and it is the same for
 * every shape: the rule the player learns is "the piece rides one row above
 * my finger", which holds for a single square and for a five-tall bar alike.
 *
 * The first version scaled the offset with the shape's height, so a tall
 * piece sat much further from the finger than a short one and the mapping had
 * to be relearned per shape. That, and a preview that vanished wherever the
 * piece did not fit, is what made this screen impossible to aim.
 */
const DRAG_LIFT_ROWS = 1;

/**
 * How far the pointer must travel before a press counts as a drag rather than
 * a tap. Without it, the tremor in an ordinary tap would swallow the tap path.
 */
const DRAG_THRESHOLD_PX = 8;

/** How long a cleared line stays visible as it fades (§12). */
const CLEAR_FADE_MS = 150;

/**
 * How much later each cell of a clearing line goes than the one before it,
 * measured outward from the piece that finished the line (§12). Small on
 * purpose: enough that the line reads as leaving from where the piece landed,
 * not so much that the board is waiting on a wave.
 */
const CLEAR_STAGGER_MS = 20;

/** How long the score wears the accent after it moves (§12). */
const SCORE_BUMP_MS = 260;

const NO_CELLS: readonly number[] = [];

/** Where a dragged piece would put its top-left corner. */
interface Landing {
  readonly row: number;
  readonly col: number;
}

/**
 * The live values of one drag. A ref, not state: these change with every
 * pointer event, and only the ghost below is worth a render. Nothing here
 * survives the pointer being released, cancelled, or the screen unmounting.
 */
interface DragState {
  readonly slot: number;
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  moved: boolean;
  /** Where the carried piece is, fitting or not. Null only before it moves. */
  landing: Landing | null;
  /** Whether releasing at `landing` would place the piece. */
  fits: boolean;
  /** What the board is already drawing, so an unchanged hand costs no render. */
  handKey: string;
}

export function BlockGameScreen() {
  const { session, stats, lastResult, canUndoNow, play, applyUndo, goHome, startNewGame } =
    useBlockPuzzle();
  const { t } = useSettings();
  const reducedMotion = useReducedMotion();
  const fadeTimeout = useTransientTimeout();

  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [dragSlot, setDragSlot] = useState<number | null>(null);
  const [hand, setHand] = useState<readonly number[]>(NO_CELLS);
  const [handFits, setHandFits] = useState(false);
  /** The lines this placement would take — the aim, one step before it (§4). */
  const [willClear, setWillClear] = useState<readonly number[]>(NO_CELLS);
  const [clearing, setClearing] = useState<readonly number[]>(NO_CELLS);
  const [clearFrom, setClearFrom] = useState<Landing | null>(null);
  const [scoreBump, setScoreBump] = useState(false);
  const bumpTimeout = useTransientTimeout();

  const boardElRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  /** A drag ends with a click too; that click must not also count as a tap. */
  const suppressTapRef = useRef(false);
  const keyboardFrom = useRef<HTMLButtonElement | null>(null);
  const returnToTray = useRef(false);

  const sessionRef = useRef(session);
  sessionRef.current = session;

  const setBoardEl = useCallback((element: HTMLDivElement | null) => {
    boardElRef.current = element;
  }, []);

  // Enter on a tray piece starts the same aiming preview as hover.
  // A completed placement goes to the next available piece. Pointer
  // selection leaves focus up to the platform.
  useLayoutEffect(() => {
    const board = boardElRef.current;
    if (returnToTray.current) {
      returnToTray.current = false;
      board?.parentElement?.querySelector<HTMLButtonElement>('.bp-slot:enabled')?.focus();
    } else if (selected !== null && keyboardFrom.current) {
      board?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
    }
  }, [selected]);

  // A new tray — placement, undo, refill, new board — invalidates a selection
  // that pointed into the old one.
  const tray = session?.tray;
  useEffect(() => {
    setSelected(null);
  }, [tray]);

  /** Runs a placement and everything it sounds and looks like (§12). */
  const commit = useCallback(
    (slot: number, row: number, col: number) => {
      const outcome = play(slot, row, col);
      // Not legal: the board is unchanged, so there is nothing to say (§3).
      if (!outcome.placed) return;

      returnToTray.current =
        !outcome.over &&
        keyboardFrom.current !== null &&
        !!boardElRef.current?.contains(document.activeElement);
      keyboardFrom.current = null;
      setSelected(null);
      sounds.select();
      void haptics.tap();
      if (!reducedMotion) {
        setScoreBump(true);
        bumpTimeout(() => setScoreBump(false), SCORE_BUMP_MS);
      }
      // A clear and an ending are their own events, not louder placements —
      // each adds its own note rather than replacing the one before it (§12).
      if (outcome.lines > 0) {
        // Two lines at once is one event, and the chime says so: a rung
        // higher per extra line, ringing together at the end (§12).
        sounds.clear(outcome.lines);
        void haptics.clear();
      }
      if (outcome.over) {
        sounds.gameOver();
        void haptics.invalid();
      }

      // The board has already settled; this is the trace of what was there.
      // Reduced Motion skips it entirely and the line is simply gone (§12).
      if (outcome.cleared.length > 0 && !reducedMotion) {
        // The line leaves from where the piece landed and runs outward, so
        // the placement and the clear read as one movement rather than two
        // events that happened to coincide (§12).
        setClearing(outcome.cleared);
        setClearFrom({ row, col });
        fadeTimeout(() => setClearing(NO_CELLS), CLEAR_FADE_MS + CLEAR_STAGGER_MS * BOARD_SIZE);
      }
    },
    [bumpTimeout, fadeTimeout, play, reducedMotion],
  );

  /**
   * Where the carried piece sits for a pointer at (clientX, clientY): its
   * bottom row one row above the fingertip's cell, centred left to right on
   * it (§3). The result is not clamped and may be off the board — that is
   * how a piece hangs over an edge while it is being lined up, and
   * `pieceCellsOnBoard` draws whatever part of it is on the board.
   */
  const resolveLanding = useCallback(
    (clientX: number, clientY: number, piece: Piece): Landing | null => {
      const element = boardElRef.current;
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      // A board with no layout yet (a first frame, a hidden tab) can answer
      // nothing honest about where a cell is.
      if (rect.width === 0 || rect.height === 0) return null;
      const cellWidth = rect.width / BOARD_SIZE;
      const cellHeight = rect.height / BOARD_SIZE;
      const fingerRow = Math.floor((clientY - rect.top) / cellHeight);
      const fingerCol = Math.floor((clientX - rect.left) / cellWidth);
      return {
        row: fingerRow - DRAG_LIFT_ROWS - (piece.height - 1),
        // Odd widths centre exactly; even ones lean left, which is the half
        // cell the finger is already on.
        col: fingerCol - Math.floor((piece.width - 1) / 2),
      };
    },
    [],
  );

  /**
   * Puts a piece on the board as held rather than placed: where it is, whether
   * it fits, and — the point of it — which lines it would take (§3, §4). Both
   * ways of aiming end here, so the drag and the hover cannot come to show
   * different things about the same position.
   */
  const paintHand = useCallback(
    (board: Board, piece: Piece, landing: Landing | null, fits: boolean) => {
      setHandFits(fits);
      setHand(landing === null ? NO_CELLS : pieceCellsOnBoard(piece, landing.row, landing.col));
      setWillClear(
        landing !== null && fits ? clearPreview(board, piece, landing.row, landing.col) : NO_CELLS,
      );
    },
    [],
  );

  const clearHand = useCallback(() => {
    setHand(NO_CELLS);
    setHandFits(false);
    setWillClear(NO_CELLS);
  }, []);

  const onSlotPointerDown = useCallback((event: PointerEvent<HTMLButtonElement>, slot: number) => {
    if (event.button > 0 || dragRef.current !== null) return;
    const current = sessionRef.current;
    if (!current || current.status !== 'playing') return;
    if (pieceById(current.tray[slot]) === null) return;

    dragRef.current = {
      slot,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      landing: null,
      fits: false,
      handKey: '',
    };
    // Capture is an improvement (a finger that leaves the tray keeps
    // steering the piece), never a precondition — it throws if the pointer
    // is already gone, and losing the drag to that would be absurd.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The drag still works from the events we do get.
    }
  }, []);

  /**
   * Bound to the body, not to the tray slot the drag started on. Pointer
   * capture retargets the events to that slot, so they arrive here either
   * way — and on the rare engine where capture is refused, a finger moving
   * over the board still reaches this handler by bubbling. Two mechanisms for
   * one thing, but the second one costs nothing and the first one failing
   * would otherwise freeze the piece in mid-air.
   */
  const onBodyPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const current = sessionRef.current;
      if (!drag || drag.pointerId !== event.pointerId || !current) return;
      const piece = pieceById(current.tray[drag.slot]);
      if (piece === null) return;

      if (!drag.moved) {
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) return;
        drag.moved = true;
        keyboardFrom.current = null;
        setDragSlot(drag.slot);
        // Picking a piece up supersedes whatever the tap path had selected.
        setSelected(null);
      }

      const landing = resolveLanding(event.clientX, event.clientY, piece);
      const fits = landing !== null && canPlace(current.board, piece, landing.row, landing.col);
      drag.landing = landing;
      drag.fits = fits;

      // Only a different position is worth a render; a pointer moving inside
      // one cell would otherwise re-render the whole board per event.
      const key = landing === null ? '' : `${landing.row},${landing.col},${fits ? 1 : 0}`;
      if (key === drag.handKey) return;
      drag.handKey = key;
      paintHand(current.board, piece, landing, fits);
    },
    [paintHand, resolveLanding],
  );

  const endDrag = useCallback((): DragState | null => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragSlot(null);
    clearHand();
    return drag;
  }, [clearHand]);

  useEffect(() => {
    const cancel = () => {
      if (dragRef.current) {
        endDrag();
        suppressTapRef.current = true;
      }
    };
    if (confirmNewGame) cancel();
    const onVisibility = () => {
      if (document.hidden) cancel();
    };
    window.addEventListener('blur', cancel);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', cancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [endDrag, confirmNewGame]);

  const onBodyPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      endDrag();
      // Never moved: this was a tap, and the click that follows selects.
      if (!drag.moved) return;
      suppressTapRef.current = true;
      // Released where it does not fit: the piece is back in the tray,
      // silently (§3). The board already showed that it would not go.
      if (drag.fits && drag.landing !== null) {
        commit(drag.slot, drag.landing.row, drag.landing.col);
      }
    },
    [commit, endDrag],
  );

  const onBodyPointerCancel = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      endDrag();
      if (drag.moved) suppressTapRef.current = true;
    },
    [endDrag],
  );

  /** The tap path's first half: pick a piece, or put the picked one back (§3). */
  const onSlotActivate = useCallback((slot: number, from: HTMLButtonElement | null) => {
    const current = sessionRef.current;
    if (!current || current.status !== 'playing') return;
    if (pieceById(current.tray[slot]) === null) return;
    keyboardFrom.current = from;
    setSelected((picked) => (picked === slot ? null : slot));
  }, []);

  /**
   * The tap path's second half: the piece's first filled cell lands on the
   * tapped cell (§3). With nothing selected the tap does nothing at all — the
   * board is being read, not played.
   */
  const onCellTap = useCallback(
    (row: number, col: number) => {
      const current = sessionRef.current;
      if (selected === null || !current) return;
      const piece = pieceById(current.tray[selected]);
      if (piece === null) return;
      const anchor = piece.cells[0]!;
      commit(selected, row - anchor.row, col - anchor.col);
    },
    [commit, selected],
  );

  /**
   * The tap path's aim, for a device that has a pointer to hover with. A
   * finger cannot hover, so on a phone this never runs and the drag is the
   * whole story; on a desktop browser (docs/WEB_VERSION.md) it is what stops
   * the tap path from being blind where the drag is not.
   *
   * It previews the same arithmetic `onCellTap` commits — the piece's first
   * cell on the cell under the pointer — so what is drawn is what a click
   * does, not a second guess at it.
   */
  const onCellHover = useCallback(
    (row: number, col: number) => {
      const current = sessionRef.current;
      if (dragRef.current || selected === null || !current) return;
      const piece = pieceById(current.tray[selected]);
      if (piece === null) return;
      const anchor = piece.cells[0]!;
      const landing = { row: row - anchor.row, col: col - anchor.col };
      paintHand(
        current.board,
        piece,
        landing,
        canPlace(current.board, piece, landing.row, landing.col),
      );
    },
    [paintHand, selected],
  );

  const onBoardLeave = useCallback(() => {
    if (!dragRef.current) clearHand();
  }, [clearHand]);

  // A piece put back (or used up) takes its preview with it.
  useEffect(() => {
    if (selected === null && !dragRef.current) clearHand();
  }, [clearHand, selected]);

  const onUndo = useCallback(() => {
    if (dragRef.current) endDrag();
    if (applyUndo()) sounds.undo();
  }, [applyUndo, endDrag]);

  // Arrow keys move between cells in BlockBoard. Escape puts a piece
  // back, just like tapping its slot again.
  const onKey = (event: KeyboardEvent): boolean => {
    if (event.key === 'Escape' && selected !== null) {
      keyboardFrom.current?.focus();
      keyboardFrom.current = null;
      setSelected(null);
      return true;
    }
    if (isUndoKey(event)) {
      if (!event.repeat && canUndoNow) onUndo();
      return true;
    }
    return false;
  };
  useGameKeys(onKey, session !== null && session.status !== 'over' && !confirmNewGame);

  if (!session) return null;

  const over = session.status === 'over';

  return (
    <div
      className="screen game-screen sg-tray-screen bp-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmNewGame}>
        <header className="game-topbar">
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
            <IconBack />
          </button>
          <div className="game-status">
            {/* The score counts up rather than jumping, and the number takes
                the accent for a beat when it moves — the placement's small
                acknowledgement. Nothing is added to the screen to say it. */}
            <span className={`game-score bp-score ${scoreBump ? 'bp-score-bump' : ''}`}>
              {t('score')} <AnimatedNumber value={session.score} />
            </span>
            {/* The record to beat, stated once and quietly — never a target. */}
            <span className="bp-best">
              {t('blockBestScore')} {stats.bestScore}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('newGame')}
            onClick={() => setConfirmNewGame(true)}
          >
            <IconRetry />
          </button>
        </header>

        {/* The drag lives on this wrapper, not on the piece it started from:
            the pointer spends the whole gesture over the board. */}
        <div
          className="bp-body"
          onPointerDownCapture={() => {
            suppressTapRef.current = false;
          }}
          onClickCapture={(event) => {
            // A trailing pointer click belongs to the drop. A fresh touch
            // or a keyboard/assistive click is a new action.
            if (dragRef.current || (event.detail > 0 && suppressTapRef.current)) {
              event.stopPropagation();
              suppressTapRef.current = false;
            }
          }}
          onPointerMove={onBodyPointerMove}
          onPointerUp={onBodyPointerUp}
          onPointerCancel={onBodyPointerCancel}
          onLostPointerCapture={onBodyPointerCancel}
        >
          <BlockBoard
            board={session.board}
            tones={session.tones}
            hand={hand}
            handFits={handFits}
            willClear={willClear}
            clearing={clearing}
            clearFrom={clearFrom}
            onCellTap={onCellTap}
            onCellHover={onCellHover}
            onLeave={onBoardLeave}
            boardRef={setBoardEl}
          />
          <BlockTray
            tray={session.tray}
            batchIndex={session.batchIndex}
            selected={selected}
            dragging={dragSlot}
            onSlotPointerDown={onSlotPointerDown}
            onSlotActivate={onSlotActivate}
          />
        </div>

        <div className="action-bar bp-actions">
          <button type="button" className="action-btn" onClick={onUndo} disabled={!canUndoNow}>
            <span className="action-icon" aria-hidden="true">
              <IconUndo />
            </span>
            {t('undo')}
          </button>
        </div>
      </div>
      <BannerSlot />

      <BlockResultOverlay
        session={session}
        lastResult={lastResult}
        onNewGame={startNewGame}
        onHome={goHome}
      />

      <ConfirmDialog
        open={confirmNewGame}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setConfirmNewGame(false)}
        onConfirm={() => {
          setConfirmNewGame(false);
          startNewGame();
        }}
      />
    </div>
  );
}
