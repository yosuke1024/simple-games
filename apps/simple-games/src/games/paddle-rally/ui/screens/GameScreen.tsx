import { useHeldDirection } from '@/ui/boards/useHeldDirection';
import '@/ui/boards/arcade.css';
import { useEffect, useId, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { IconBack, IconRetry } from '@/ui/components/icons';
import { preventRepeatActivation, useGameKeys } from '@/ui/useGameKeys';
import { usePaddleRally } from '../../state/GameContext';
import { ResultOverlay } from '../components/ResultOverlay';
export function GameScreen() {
  const { t } = useSettings();
  const courtId = useId();
  const {
    session,
    updatePaddle,
    advanceFrame,
    serveBall,
    goHome,
    startNewGame,
    paused,
    pauseGame,
    resumeGame,
  } = usePaddleRally();
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const pausedBeforePrompt = useRef(false);
  const pointerRef = useRef<number | null>(null);
  const pointerTypeRef = useRef('mouse');
  const touchStart = useRef<{ x: number; y: number; time: number; moved: boolean } | null>(null);
  const lastTap = useRef<{ x: number; y: number; time: number } | null>(null);
  const running = !!session && session.status === 'playing' && !paused && !confirmNewGame;
  const { direction, hold, release, clear } = useHeldDirection(running);
  useGameKeys(
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return false;
      const key = event.key.toLowerCase();
      if (key === 'p') {
        if (!event.repeat) {
          if (paused) resumeGame();
          else pauseGame();
        }
        return true;
      }
      if (!running) return false;
      if (key === 'arrowleft' || key === 'a') {
        if (!event.repeat) hold(event.code || key, -1);
        if (session?.serving) updatePaddle(session.player - 18);
        return true;
      }
      if (key === 'arrowright' || key === 'd') {
        if (!event.repeat) hold(event.code || key, 1);
        if (session?.serving) updatePaddle(session.player + 18);
        return true;
      }
      if (event.key === ' ' && (event.target as HTMLElement)?.tagName !== 'BUTTON') {
        if (!event.repeat) serveBall();
        return true;
      }
      return false;
    },
    session?.status === 'playing' && !confirmNewGame,
  );
  useEffect(() => {
    pointerRef.current = null;
    touchStart.current = null;
    lastTap.current = null;
  }, [running, session?.serving]);
  useEffect(() => {
    if (!running || session?.serving) return;
    let frame = 0,
      previous = 0;
    const tick = (now: number) => {
      const dt = previous ? Math.min((now - previous) / 1000, 1 / 30) : 0;
      previous = now;
      if (dt) advanceFrame(dt, direction.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      clear();
    };
  }, [running, session?.serving, advanceFrame, direction, clear]);
  if (!session) return null;
  const over = session.status !== 'playing';
  const move = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!running || pointerRef.current !== event.pointerId) return;
    const start = touchStart.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) {
      start.moved = true;
      lastTap.current = null;
    }
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) updatePaddle(((event.clientX - box.left) / box.width) * 320);
  };
  const releasePointer = (event: React.PointerEvent<SVGSVGElement>) => {
    if (pointerRef.current !== event.pointerId) return;
    if (event.type === 'pointerup') move(event);
    pointerRef.current = null;
    const start = touchStart.current;
    touchStart.current = null;
    if (event.type !== 'pointerup') lastTap.current = null;
    else if (event.pointerType === 'touch' && start && running && session.serving) {
      const now = event.timeStamp;
      const tap = lastTap.current;
      if (!start.moved && now - start.time <= 300) {
        if (
          tap &&
          now - tap.time <= 350 &&
          Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 24
        ) {
          lastTap.current = null;
          serveBall();
        } else lastTap.current = { x: event.clientX, y: event.clientY, time: now };
      } else lastTap.current = null;
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return (
    <div
      className="screen game-screen sg-arcade sg-arcade-side paddle-rally-screen"
      onKeyDownCapture={preventRepeatActivation}
      data-state={paused ? 'paused' : session.serving ? 'ready' : 'running'}
    >
      <div className="game-content" inert={confirmNewGame || over}>
        <header className="game-topbar">
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
            <IconBack />
          </button>
          <div className="game-title">{t('paddleRallyName')}</div>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('newGame')}
            onClick={() => {
              pausedBeforePrompt.current = paused;
              pauseGame();
              setConfirmNewGame(true);
            }}
          >
            <IconRetry />
          </button>
        </header>
        <div className="pr-play-area">
          <div className="pr-score" aria-live="polite">
            <span className="pr-player-score">
              {t('paddleRallyYou')} <strong>{session.playerScore}</strong>
            </span>
            <span className="pr-target">{t('paddleRallyGoal')}</span>
            <span>
              <strong>{session.cpuScore}</strong> CPU
            </span>
          </div>
          <svg
            className="pr-board"
            viewBox="0 0 320 420"
            role="img"
            aria-label={t('paddleRallyBoard')}
            onPointerDown={(event) => {
              if (!running || event.button !== 0) return;
              if (pointerRef.current !== null) {
                touchStart.current = null;
                lastTap.current = null;
                return;
              }
              pointerTypeRef.current = event.pointerType;
              pointerRef.current = event.pointerId;
              touchStart.current =
                event.pointerType === 'touch'
                  ? { x: event.clientX, y: event.clientY, time: event.timeStamp, moved: false }
                  : null;
              event.currentTarget.setPointerCapture?.(event.pointerId);
              move(event);
            }}
            onPointerMove={move}
            onPointerUp={releasePointer}
            onPointerCancel={releasePointer}
            onLostPointerCapture={releasePointer}
            onDoubleClick={() => {
              if (pointerTypeRef.current !== 'touch' && running && session.serving) serveBall();
            }}
          >
            <defs>
              <linearGradient id={courtId} x2="0" y2="1">
                <stop stopColor="var(--surface)" />
                <stop offset="1" stopColor="var(--paper)" />
              </linearGradient>
            </defs>
            <rect
              x="1"
              y="1"
              width="318"
              height="418"
              rx="13"
              className="pr-court"
              fill={`url(#${courtId})`}
            />
            <rect x="9" y="9" width="302" height="402" rx="6" className="pr-court-inset" />
            <path d="M24 57h272M24 363h272" className="pr-service-line" />
            <path d="M12 210 H308" className="pr-net" />
            <circle cx="160" cy="210" r="38" className="pr-ring" />
            <circle cx="160" cy="210" r="3" className="pr-center" />
            {/* Contact shadow: drawn before the paddles so a ball slipping past one goes under it. */}
            <circle className="pr-ball-shade" cx={session.x + 0.7} cy={session.y + 2} r="6" />
            <rect x={session.cpu - 34} y="24" width="68" height="8" rx="4" className="pr-cpu" />
            <path d={`M${session.cpu - 27} 26h54`} className="pr-paddle-edge" />
            <rect
              x={session.player - 34}
              y="388"
              width="68"
              height="8"
              rx="4"
              className="pr-player"
            />
            <path d={`M${session.player - 27} 390h54`} className="pr-paddle-edge" />
            {/* The body keeps r=6 (the hit geometry); the arc is the top light, not a mark. */}
            <g transform={`translate(${session.x} ${session.y})`}>
              <circle r="6" className="pr-ball" />
              <path className="pr-ball-glint" d="M-3.8 -1.8A4.2 4.2 0 0 1 -1.4 -3.9" />
            </g>
          </svg>
          <p className="pr-status" role="status">
            {paused
              ? t('paddleRallyPaused')
              : session.serving
                ? t('paddleRallyReady')
                : t('paddleRallyControls')}
          </p>
          <div className="pr-controls">
            {([-1, 0, 1] as const).map((dir) =>
              dir === 0 ? (
                <button
                  key="serve"
                  type="button"
                  className="btn btn-primary"
                  onClick={paused ? resumeGame : session.serving ? serveBall : pauseGame}
                >
                  {paused
                    ? t('resume')
                    : session.serving
                      ? t('paddleRallyServe')
                      : t('paddleRallyPause')}
                </button>
              ) : (
                <button
                  key={dir}
                  type="button"
                  className="btn btn-secondary"
                  disabled={!running}
                  aria-label={t(dir === -1 ? 'paddleRallyLeft' : 'paddleRallyRight')}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.currentTarget.setPointerCapture?.(event.pointerId);
                    hold(event.pointerId, dir);
                    updatePaddle(session.player + dir * 18);
                  }}
                  onPointerUp={(event) => release(event.pointerId)}
                  onPointerCancel={(event) => release(event.pointerId)}
                  onLostPointerCapture={(event) => release(event.pointerId)}
                  onClick={(event) => {
                    if (event.detail === 0) updatePaddle(session.player + dir * 22);
                  }}
                >
                  <IconBack className={dir === -1 ? undefined : 'pr-key-arrow-right'} />
                </button>
              ),
            )}
          </div>
        </div>
      </div>
      {/* Outside .game-content, which scrolls on a short screen: the reserved
          strip stays put under the play area instead of scrolling with it. */}
      <BannerSlot />
      <ConfirmDialog
        open={confirmNewGame}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => {
          setConfirmNewGame(false);
          if (!pausedBeforePrompt.current) resumeGame();
        }}
        onConfirm={() => {
          setConfirmNewGame(false);
          startNewGame(session.mode);
        }}
      />
      <ResultOverlay
        session={session}
        onNewGame={() => startNewGame(session.mode)}
        onHome={goHome}
      />
    </div>
  );
}
