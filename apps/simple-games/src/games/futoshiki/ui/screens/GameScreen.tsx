/**
 * The Futoshiki game screen (docs/FUTOSHIKI_RULES.md §4, §5, §6, §10).
 *
 * No clock and no mistake counter on screen: both are recorded and shown on
 * the clear screen instead, so nothing here pushes the player to hurry or
 * keeps a tally in front of them while they think.
 *
 * Four actions, all free and unlimited: undo, erase, notes and hint (§5, §6).
 * Undo exists here where Takuzu has none, and for a concrete reason: writing a
 * digit clears the notes under it and in its whole row and column (§4), so a
 * move is non-obviously irreversible and no amount of tapping brings those
 * pencil marks back.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import type { MessageKey } from '@/i18n';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconHint, IconRetry, IconUndo } from '@/ui/components/icons';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import '@/ui/boards/logic-board.css';
import { useBoardReveal } from '@/ui/useBoardReveal';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import {
  canUndo,
  colOf,
  indexOf,
  isGiven,
  remainingOf,
  rowOf,
  type Digit,
  type FutoshikiSession,
  type Hint,
} from '../../game';
import { useFutoshiki } from '../../state/GameContext';
import { DigitPad } from '../components/DigitPad';
import { FutoshikiBoard } from '../components/FutoshikiBoard';
import { FutoshikiResultOverlay } from '../components/FutoshikiResultOverlay';

/**
 * Long enough to read a full sentence twice — a hint explains a reason, not a
 * single word, and plenty of players are reading it in a second language.
 */
const TOAST_MS = 5000;

/**
 * One plain sentence per hint shape. No technique name ever reaches the screen
 * (§6), and no sentence names an axis: the same deduction can come off a row,
 * a column or the signs, so "row" would be wrong a third of the time.
 */
function hintMessage(hint: Hint): MessageKey {
  if (hint.kind === 'violation') {
    return hint.constraints.length > 0 ? 'futoshikiHintBrokenSign' : 'futoshikiHintBrokenLine';
  }
  return hint.step.kind === 'placement' ? 'futoshikiHintPlacement' : 'futoshikiHintElimination';
}

/** The square a hint wants the player looking at. */
function hintFocus(hint: Hint): number | null {
  if (hint.kind === 'violation') return hint.cells[0] ?? null;
  if (hint.step.kind === 'placement') return hint.step.index;
  return hint.step.eliminations[0]?.index ?? null;
}

/** Which way each arrow key walks the board, as (row, column) steps. */
const ARROW_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/**
 * The square an arrow lands on from `from`, or null when that direction runs
 * off the board.
 *
 * Givens are walked past rather than landed on, because a given is a disabled
 * button on this board (`FutoshikiBoard`) — a tap cannot select one either,
 * and the keyboard is the same pad by another route. That is the one place
 * this differs from Sudoku's arrows, where every square is selectable.
 */
function stepFrom(
  session: FutoshikiSession,
  from: number,
  [rowStep, colStep]: readonly [number, number],
): number | null {
  const { size } = session;
  let row = rowOf(from, size);
  let col = colOf(from, size);
  for (;;) {
    row += rowStep;
    col += colStep;
    if (row < 0 || row >= size || col < 0 || col >= size) return null;
    const index = indexOf(row, col, size);
    if (!isGiven(session.board, index)) return index;
  }
}

/**
 * Where the first arrow lands: the middle of the board — where the eyes
 * already are — or the nearest square to it a tap could have selected.
 */
function centreOf(session: FutoshikiSession): number | null {
  const { size } = session;
  const middle = Math.floor(size / 2);
  let best: number | null = null;
  let bestDistance = Infinity;
  for (let index = 0; index < size * size; index++) {
    if (isGiven(session.board, index)) continue;
    const distance = Math.abs(rowOf(index, size) - middle) + Math.abs(colOf(index, size) - middle);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

export function FutoshikiGameScreen() {
  const {
    session,
    prefs,
    lastResult,
    sessionEpoch,
    place,
    erase,
    toggleNote,
    applyUndo,
    takeHint,
    goHome,
    restartCurrent,
    startNextLevel,
    startFree,
    freeTier,
  } = useFutoshiki();
  const { t } = useSettings();

  const [selected, setSelected] = useState<number | null>(null);
  const [notesMode, setNotesMode] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const playArea = useBoardReveal(hint ?? selected, '.futoshiki-cell-selected');
  const [toast, setToast] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const toastTimeout = useTransientTimeout();

  // A new board is a clean slate.
  useEffect(() => {
    setSelected(null);
    setHint(null);
    setToast(null);
    setNotesMode(false);
  }, [sessionEpoch]);

  // Result feedback (sound / vibration) exactly once per transition.
  const previousStatus = useRef(session?.status ?? 'playing');
  useEffect(() => {
    const status = session?.status ?? 'playing';
    if (status === 'solved' && previousStatus.current === 'playing') {
      sounds.clear();
      void haptics.clear();
    }
    previousStatus.current = status;
  }, [session?.status]);

  const showToast = useCallback(
    (message: string) => {
      setToast(message);
      // Re-showing restarts the clock; unmount cancels it (useTransientTimeout).
      toastTimeout(() => setToast(null), TOAST_MS);
    },
    [toastTimeout],
  );

  const onCellTap = useCallback((index: number) => {
    setSelected(index);
    setHint(null);
    setToast(null);
    sounds.select();
    void haptics.tap();
  }, []);

  const onDigit = useCallback(
    (digit: Digit) => {
      if (selected === null || session === null) return;
      if (isGiven(session.board, selected)) return;
      setHint(null);
      setToast(null);
      if (notesMode) {
        if (toggleNote(selected, digit)) sounds.select();
        return;
      }
      if (!place(selected, digit)) return;
      // A wrong digit gets a quieter sound and nothing else: it is counted, not
      // punished, and the board is never blocked because of one (§5).
      if (session.solution[selected] !== digit) {
        sounds.invalid();
        void haptics.invalid();
      } else {
        sounds.match();
        void haptics.match();
      }
    },
    [notesMode, place, selected, session, toggleNote],
  );

  const onErase = useCallback(() => {
    if (selected === null) return;
    setHint(null);
    setToast(null);
    if (erase(selected)) sounds.undo();
  }, [erase, selected]);

  const onUndo = useCallback(() => {
    setHint(null);
    setToast(null);
    if (applyUndo()) sounds.undo();
  }, [applyUndo]);

  /** The hint points; it never writes the digit for the player (§6). */
  const onHint = useCallback(() => {
    const next = takeHint();
    if (next === null) {
      showToast(t('futoshikiHintNone'));
      return;
    }
    setHint(next);
    setSelected(hintFocus(next));
    sounds.select();
    showToast(t(hintMessage(next)));
  }, [showToast, t, takeHint]);

  /* Keyboard as an adapter over the tap handlers above (issue #93, #143):
     arrows move the selection, 1-N place (or note), Backspace/Delete erase,
     N flips notes, H asks for the hint, Ctrl/Cmd+Z undoes. Every one of them
     calls the handler its own on-screen control calls, so nothing here is
     reachable by keyboard alone.

     State-changing keys ignore key repeat — holding 3 must not place a digit
     per repeat frame — while arrows accept it, because held-arrow travel is
     the point of arrows. Backspace answers `true` even when there is nothing
     to erase, so the browser never treats it as "navigate back" mid-game.

     The digit keys stop where the pad stops: 1-N and no further, because a
     board this size has no key for the rest (§4), and a digit already placed
     N times writes nothing outside Notes — that is the state its key on the
     pad is in, and the keyboard is that same pad by another route. */
  const onKey = (event: KeyboardEvent): boolean => {
    if (session === null) return false;
    if (isUndoKey(event)) {
      if (!event.repeat && canUndo(session)) onUndo();
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const { key } = event;
    const step = ARROW_STEPS[key];
    if (step) {
      // Edges clamp instead of wrapping: an arrow that runs out of board
      // leaves the selection where it is.
      setSelected((current) =>
        current === null ? centreOf(session) : (stepFrom(session, current, step) ?? current),
      );
      setHint(null);
      setToast(null);
      return true;
    }
    if (key.length === 1 && key >= '1' && key <= String(session.size)) {
      const digit = Number(key) as Digit;
      if (!event.repeat && (notesMode || remainingOf(session, digit) > 0)) onDigit(digit);
      return true;
    }
    if (key === 'Backspace' || key === 'Delete') {
      if (!event.repeat) onErase();
      return true;
    }
    if (key === 'n' || key === 'N') {
      if (!event.repeat) setNotesMode((current) => !current);
      return true;
    }
    if (key === 'h' || key === 'H') {
      if (!event.repeat) onHint();
      return true;
    }
    return false;
  };
  useGameKeys(onKey, session !== null && session.status === 'playing' && !confirmRestart);

  if (!session) return null;

  const finished = session.status !== 'playing';

  return (
    <div
      className="screen game-screen sg-logic-screen sg-digit-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={finished || confirmRestart}>
        <header className="game-topbar game-notice-bar">
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
            <IconBack />
          </button>
          {toast ? (
            <div className="toast" role="status" aria-atomic="true">
              {toast}
            </div>
          ) : null}
          <div className="futoshiki-status">
            <span className="futoshiki-mode">
              {session.mode === 'daily'
                ? t('modeDaily')
                : session.mode === 'free'
                  ? t('freePlay')
                  : t('modeLevel', { n: session.level ?? 1 })}
            </span>
            <span className="futoshiki-size-tag">
              {t('futoshikiSizeLabel', { n: session.size })}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('tryAgain')}
            onClick={() => setConfirmRestart(true)}
          >
            <IconRetry />
          </button>
        </header>

        <div className="futoshiki-body sg-digit-body">
          <div className="futoshiki-board-scroll sg-logic-port" ref={playArea}>
            <FutoshikiBoard
              session={session}
              selected={selected}
              hint={hint}
              highlightMistakes={prefs.highlightMistakes}
              onCellTap={onCellTap}
            />
          </div>
          <DigitPad session={session} notesMode={notesMode} onDigit={onDigit} />
        </div>

        <div className="action-bar">
          <button
            type="button"
            className="action-btn"
            onClick={onUndo}
            disabled={!canUndo(session)}
          >
            <span className="action-icon" aria-hidden="true">
              <IconUndo />
            </span>
            {t('undo')}
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={onErase}
            disabled={selected === null || isGiven(session.board, selected)}
          >
            <span className="action-icon" aria-hidden="true">
              ⌫
            </span>
            {t('futoshikiErase')}
          </button>
          <button
            type="button"
            className="action-btn"
            aria-pressed={notesMode}
            onClick={() => setNotesMode((current) => !current)}
          >
            <span className="action-icon" aria-hidden="true">
              ✎
            </span>
            {t('futoshikiNotes')}
          </button>
          <button type="button" className="action-btn" onClick={onHint}>
            <span className="action-icon" aria-hidden="true">
              <IconHint />
            </span>
            {t('hint')}
          </button>
        </div>
      </div>
      <BannerSlot />

      <FutoshikiResultOverlay
        session={session}
        lastResult={lastResult}
        onRetry={restartCurrent}
        onNextLevel={startNextLevel}
        onNewFree={() => startFree(session.freeTier ?? freeTier)}
        onHome={goHome}
      />

      <RestartDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onRetry={restartCurrent}
        newBoard={
          session.mode === 'free'
            ? { label: t('newGame'), start: () => startFree(session.freeTier ?? freeTier) }
            : undefined
        }
      />
    </div>
  );
}
