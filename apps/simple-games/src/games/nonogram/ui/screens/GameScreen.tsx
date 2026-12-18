/**
 * The Nonogram game screen (docs/NONOGRAM_RULES.md §3, §7, §8).
 *
 * No clock on screen (§8): the elapsed time is recorded and shown on the
 * result card and in the statistics, so nothing here pushes the player to
 * hurry.
 *
 * Two actions, both free and unlimited: X mode, so a long press is never the
 * only way to cross a cell (§3), and Hint (§7) — the keyboard reaches both
 * too, X (issue #115) and H (issue #93). There is no undo button, because
 * every mark already toggles off with the tap that put it down (§7).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconHint, IconRetry } from '@/ui/components/icons';
import { useTransientTimeout } from '@/ui/useTransientTimeout';
import '@/ui/boards/logic-board.css';
import { useBoardReveal } from '@/ui/useBoardReveal';
import { preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import type { Hint, Mark } from '../../game';
import { useNonogram } from '../../state/GameContext';
import { NonoBoard } from '../components/NonoBoard';
import { NonoResultOverlay } from '../components/NonoResultOverlay';

/** Long enough to read a full sentence twice, in a second language. */
const TOAST_MS = 5000;

export function NonoGameScreen() {
  const {
    session,
    prefs,
    lastResult,
    sessionEpoch,
    paint,
    cross,
    markCells,
    takeHint,
    setXMode,
    goHome,
    restartCurrent,
    startNextLevel,
    startFree,
  } = useNonogram();
  const { t } = useSettings();

  const [hint, setHint] = useState<Hint | null>(null);
  const area = useBoardReveal(hint, '.nono-cell-hint, .nono-cell-broken');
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

  const onPaint = useCallback(
    (index: number) => {
      setHint(null);
      setToast(null);
      if (!paint(index)) return;
      sounds.select();
      void haptics.tap();
    },
    [paint],
  );

  const onCross = useCallback(
    (index: number) => {
      setHint(null);
      setToast(null);
      if (!cross(index)) return;
      sounds.select();
      void haptics.tap();
    },
    [cross],
  );

  /* One drag stroke reports the cells it has just crossed, all set to the one
     mark it decided on when it started (§3). Feedback is per batch rather than
     per cell: a fast finger crossing three cells in one frame is one event to
     the player, not three. */
  const onStroke = useCallback(
    (indices: readonly number[], mark: Mark) => {
      setHint(null);
      setToast(null);
      if (!markCells(indices, mark)) return;
      sounds.select();
      void haptics.tap();
    },
    [markCells],
  );

  /** Turning X mode on says what it changed; turning it off needs no words. */
  const onToggleXMode = useCallback(() => {
    const next = !prefs.xMode;
    setXMode(next);
    if (next) showToast(t('nonoXModeNote'));
    else setToast(null);
  }, [prefs.xMode, setXMode, showToast, t]);

  const onHint = useCallback(() => {
    const next = takeHint();
    if (next === null) {
      showToast(t('nonoHintNone'));
      return;
    }
    setHint(next);
    sounds.select();
    showToast(t(next.kind === 'cell' ? 'nonoHintFound' : 'nonoHintBroken'));
  }, [showToast, t, takeHint]);

  /* Keyboard as an adapter over the tap handlers above (issue #93): H asks
     for the hint and X toggles X mode (issue #115), the same one-shot
     actions the two buttons trigger, so key repeat is ignored for both — a
     held X must not flap the mode on every repeat frame. */
  const onKey = (event: KeyboardEvent): boolean => {
    if (session === null) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    if (event.key === 'h' || event.key === 'H') {
      if (!event.repeat) onHint();
      return true;
    }
    if (event.key === 'x' || event.key === 'X') {
      if (!event.repeat) onToggleXMode();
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
                : session.mode === 'free'
                  ? t('freePlay')
                  : t('modeLevel', { n: session.level ?? 1 })}
            </span>
            <span className="nono-size-tag">{t('nonoSizeLabel', { n: session.size })}</span>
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

        <div className="nono-board-scroll sg-logic-area" ref={area}>
          <NonoBoard
            key={sessionEpoch}
            session={session}
            hint={hint}
            xMode={prefs.xMode}
            onPaint={onPaint}
            onCross={onCross}
            onStroke={onStroke}
          />
        </div>

        <div className="action-bar">
          <button
            type="button"
            className="action-btn"
            aria-pressed={prefs.xMode}
            onClick={onToggleXMode}
          >
            <span className="action-icon" aria-hidden="true">
              ×
            </span>
            {t('nonoXMode')}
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

      <NonoResultOverlay
        session={session}
        lastResult={lastResult}
        onRetry={restartCurrent}
        onNextLevel={startNextLevel}
        onNewFree={() => startFree(session.freeTier)}
        onHome={goHome}
      />

      <RestartDialog
        open={confirmRestart}
        onClose={() => setConfirmRestart(false)}
        onRetry={restartCurrent}
        newBoard={
          session.mode === 'free'
            ? { label: t('newGame'), start: () => startFree(session.freeTier) }
            : undefined
        }
      />
    </div>
  );
}
