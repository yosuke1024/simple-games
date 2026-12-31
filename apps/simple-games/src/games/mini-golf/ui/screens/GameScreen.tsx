import { courses, relative, signed, HOLES } from '../../game/round';
import { useEffect, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { RestartDialog } from '@/ui/components/RestartDialog';
import { IconBack, IconRetry } from '@/ui/components/icons';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { useMovePlayback } from '@/ui/useMovePlayback';
import { shoot, type Aim, type Session, type Shot } from '../../game';
import { useMiniGolf } from '../../state/GameContext';
import { ResultOverlay } from '../components/ResultOverlay';
import { playbackTime } from '../components/GolfBall';

import { PuttBoard } from '../components/PuttBoard';

export function GameScreen() {
  const { session, goHome, begin, practice, setPaused, active, commit } = useMiniGolf();
  const { t } = useSettings();
  const [confirmRestart, setConfirmRestart] = useState(false);
  const { playback, busy, start } = useMovePlayback<{
    before: Session;
    shot: Shot;
    angle: number;
    power: number;
  }>(active && !confirmRestart);
  const s = playback?.before ?? session;
  const over = s?.status !== 'playing';
  const ready = active && !over && !playback;
  const disabled = !ready || confirmRestart;
  useEffect(() => {
    setPaused(confirmRestart);
    return () => setPaused(false);
  }, [confirmRestart, setPaused]);

  // Save on release even if the tab closes. Present the win only when the
  // ball has actually dropped, never at the start of the winning stroke.
  const won = useRef(false);
  useEffect(() => {
    if (s?.status !== 'won' || won.current) return;
    won.current = true;
    if (active && !document.hidden) {
      sounds.clear();
      void haptics.clear();
    }
  }, [s?.status, active]);

  function putt({ angle, power }: Aim) {
    if (!session || disabled || busy.current) return;
    const { session: next, shot } = shoot(session, { angle, power });
    if (!commit(next)) return;
    start({ before: session, shot, angle, power }, playbackTime(shot));
    if (busy.current || !shot.sunk) {
      sounds.select();
      void haptics.tap();
    }
  }

  if (!s) return null;
  const round = s.round;
  const index = round?.index ?? courses.findIndex((c) => c.levels.some((n) => n === s.level));
  const circuit = courses[index];
  const hole = round?.scores.length ?? circuit?.levels.findIndex((n) => n === s.level) ?? -1;
  const practiceMode = s.mode === 'practice';
  return (
    <div
      className="screen game-screen sg-tabletop mg-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content" inert={over || confirmRestart}>
        <PuttBoard
          session={s}
          playback={playback}
          disabled={disabled}
          putt={putt}
          header={(par) => (
            <header className="game-topbar">
              <button
                className="icon-btn"
                type="button"
                aria-label={t('backHome')}
                onClick={goHome}
              >
                <IconBack />
              </button>
              <div className="tt-caption">
                {s.mode === 'daily' ? (
                  t('dailyChallenge')
                ) : round || practiceMode ? (
                  <span>
                    {practiceMode ? t('miniGolfPractice') + ' · ' : null}
                    {t('miniGolfHole', { n: hole + 1 })} / {HOLES}
                  </span>
                ) : (
                  t('miniGolfHole', { n: s.level })
                )}
                <small className="tt-score" role="status">
                  <span>
                    {t('miniGolfPar', { n: round || practiceMode ? circuit!.pars[hole]! : par })}
                  </span>
                  <span>{t('miniGolfShots', { n: s.strokes + (playback ? 1 : 0) })}</span>
                  {round && (
                    <strong>
                      {t('miniGolfTotal')}{' '}
                      {signed(relative(index, over ? [...round.scores, s.strokes] : round.scores))}
                    </strong>
                  )}
                </small>
              </div>
              {round ? (
                <span className="icon-btn-placeholder" />
              ) : (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('tryAgain')}
                  disabled={!!playback}
                  onClick={() => setConfirmRestart(true)}
                >
                  <IconRetry />
                </button>
              )}
            </header>
          )}
        />
      </div>
      <BannerSlot />
      <ResultOverlay session={s} />
      <RestartDialog
        open={confirmRestart}
        onRetry={() => (practiceMode ? practice(index, hole) : begin(s.level, s.dailyDate))}
        onClose={() => setConfirmRestart(false)}
      />
    </div>
  );
}
