/**
 * The Shape Regions game screen (docs/SHAPE_REGIONS_RULES.md §4, §6, §10).
 *
 * No clock on screen (§10): the elapsed time is recorded and shown on the
 * result card and in the statistics, so nothing here pushes the player to
 * hurry.
 *
 * Two actions, both free and unlimited: Undo, because one tap can take
 * several cells away at once and growing them back is real work (§6), and
 * Hint (§6). The keyboard reaches both — Ctrl/Cmd+Z and H (issue #93) — as
 * adapters over the same handlers the buttons call.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconHint, IconRetry, IconUndo } from '@/ui/components/icons';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import '@/ui/boards/logic-board.css';
import { useBoardReveal } from '@/ui/useBoardReveal';
import { isUndoKey, preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { canUndo, type Hint } from '../../game';
import { useShapeRegions } from '../../state/GameContext';
import { ShapeRegionsBoard } from '../components/ShapeRegionsBoard';
import { ShapeRegionsResultOverlay } from '../components/ShapeRegionsResultOverlay';

/** Long enough to read a full sentence twice, in a second language. */
const TOAST_MS = 5000;

export function ShapeRegionsGameScreen() {
  const {
    session,
    lastResult,
    sessionEpoch,
    stroke,
    remove,
    applyUndo,
    takeHint,
    goHome,
    restartCurrent,
    startDifficulty,
    startNewBoard,
  } = useShapeRegions();
  const { t } = useSettings();

  const [hint, setHint] = useState<Hint | null>(null);
  const area = useBoardReveal(hint, '.sr-cell-hint, .sr-cell-wrong');
  const [toast, setToast] = useState<string | null>(null);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const toastTimeout = useTransientTimeout();

  // A new board is a clean slate.
  useEffect(() => {
    setHint(null);
    setToast(null);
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

  const onStroke = useCallback(
    (region: number, cells: readonly number[], extend: boolean): boolean => {
      const changed = stroke(region, cells, extend);
      if (!changed) return false;
      setHint(null);
      setToast(null);
      // One sound per stroke, not per cell: the first write says it.
      if (!extend) {
        sounds.select();
        void haptics.tap();
      }
      return true;
    },
    [stroke],
  );

  const onTap = useCallback(
    (index: number) => {
      if (!remove(index)) return;
      setHint(null);
      setToast(null);
      sounds.undo();
      void haptics.tap();
    },
    [remove],
  );

  const onUndo = useCallback(() => {
    if (!applyUndo()) return;
    setHint(null);
    setToast(null);
    sounds.undo();
  }, [applyUndo]);

  /** The hint points; it never writes to the board for the player (§6). */
  const onHint = useCallback(() => {
    const next = takeHint();
    if (next === null) {
      showToast(t('shapeRegionsHintNone'));
      return;
    }
    setHint(next);
    sounds.select();
    if (next.kind === 'wrong') {
      showToast(t('shapeRegionsHintWrong'));
      return;
    }
    const technique = next.step.technique;
    showToast(
      t(
        technique === 'forced-cell'
          ? 'shapeRegionsHintForced'
          : technique === 'sole-placement'
            ? 'shapeRegionsHintSole'
            : 'shapeRegionsHintCommon',
      ),
    );
  }, [showToast, t, takeHint]);

  /* Keyboard as an adapter over the handlers above (issue #93): H asks for
     the hint and Ctrl/Cmd+Z undoes, the same one-shot actions the two buttons
     trigger, so key repeat is ignored for both. */
  const onKey = (event: KeyboardEvent): boolean => {
    if (session === null) return false;
    if (isUndoKey(event)) {
      if (!event.repeat && canUndo(session)) onUndo();
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key === 'h' || event.key === 'H') {
      if (!event.repeat) onHint();
      return true;
    }
    return false;
  };
  useGameKeys(onKey, session !== null && session.status === 'playing' && !confirmRestart);

  if (!session) return null;

  const finished = session.status !== 'playing';

  return (
    <div className="screen game-screen sg-logic-screen" onKeyDownCapture={preventRepeatActivation}>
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
          <div className="game-status">
            <span className="game-mode">
              {session.mode === 'daily'
                ? t('modeDaily')
                : t(`shapeRegionsDifficulty_${session.difficulty}`)}
            </span>
            <span className="sr-size-tag">
              {t('shapeRegionsBoardNote', { width: session.width, height: session.height })}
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

        <div className="sr-board-scroll sg-logic-area" ref={area}>
          <ShapeRegionsBoard
            key={sessionEpoch}
            session={session}
            hint={hint}
            onStroke={onStroke}
            onTap={onTap}
            solved={session.status === 'solved'}
          />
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
          <button type="button" className="action-btn" onClick={onHint}>
            <span className="action-icon" aria-hidden="true">
              <IconHint />
            </span>
            {t('hint')}
          </button>
        </div>
      </div>
      <BannerSlot />

      <ShapeRegionsResultOverlay
        session={session}
        lastResult={lastResult}
        onRetry={restartCurrent}
        onNewBoard={() => startDifficulty(session.difficulty)}
        onHome={goHome}
      />

      <RestartDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onRetry={restartCurrent}
        newBoard={
          session.mode === 'difficulty'
            ? { label: t('shapeRegionsNewBoard'), start: () => startNewBoard(session.difficulty) }
            : undefined
        }
      />
    </div>
  );
}
