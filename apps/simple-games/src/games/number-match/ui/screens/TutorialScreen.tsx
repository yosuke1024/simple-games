import { useState } from 'react';
import { useApp } from '../../state/GameContext';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { gameLandingUrl } from '@/ui/landing';
import { openExternal } from '@/ui/openExternal';

/**
 * Static example tiles used inside the 3-step tutorial.
 * `mark` shows ○ / ✕ so the allowed and blocked cases read at a glance,
 * without any wording to translate.
 */
function ExampleTiles({
  values,
  note,
  mark,
  blockedAt,
}: {
  values: string[];
  note?: string;
  mark?: 'ok' | 'no';
  /** Indices drawn as "in the way" (matches the in-game blocked styling). */
  blockedAt?: number[];
}) {
  return (
    <div className="tutorial-example" aria-hidden="true">
      <div className="tutorial-tiles">
        {mark ? (
          <span className={`tutorial-mark tutorial-mark-${mark}`}>{mark === 'ok' ? '○' : '✕'}</span>
        ) : null}
        {values.map((value, index) =>
          value === '.' ? (
            <span key={index} className="tutorial-tile tutorial-tile-empty" />
          ) : (
            <span
              key={index}
              className={`tutorial-tile ${blockedAt?.includes(index) ? 'tutorial-tile-blocked' : ''}`}
            >
              {value}
            </span>
          ),
        )}
      </div>
      {note ? <span className="tutorial-note">{note}</span> : null}
    </div>
  );
}

/**
 * First run: 3 short steps, then straight into a game (spec §17).
 * Revisited from Home/Settings as "How to Play" with a Close action.
 */
export function TutorialScreen() {
  const {
    tutorialCompleted,
    completeTutorial,
    canResume,
    resumeGame,
    startLevel,
    progress,
    goHome,
  } = useApp();
  const { t, locale } = useSettings();
  const learnMoreUrl = gameLandingUrl('number-match', locale);
  const [step, setStep] = useState(0);

  const steps = [
    {
      title: t('step1Title'),
      body: t('step1Body'),
      example: <ExampleTiles values={['4', '6']} note="4 + 6 = 10" />,
    },
    {
      title: t('step2Title'),
      body: t('step2Body'),
      example: (
        <>
          <ExampleTiles values={['7', '.', '.', '7']} mark="ok" />
          <ExampleTiles values={['7', '3', '7']} mark="no" blockedAt={[1]} />
        </>
      ),
    },
    {
      title: t('step3Title'),
      body: t('step3Body'),
      example: <ExampleTiles values={['.', '.', '.', '.']} />,
    },
  ];
  const current = steps[step] ?? steps[0]!;
  const lastStep = step === steps.length - 1;

  const finish = () => {
    if (!tutorialCompleted) {
      completeTutorial();
      // Onto the level already waiting, if one is, whichever level it is: the
      // flag and the save are separate records, and a lost or unreadable flags
      // record must not cost the player the level they left (§14).
      if (canResume('level')) resumeGame('level');
      else startLevel(progress.highestUnlocked);
    } else {
      goHome();
    }
  };

  return (
    <div className="screen tutorial-screen">
      <TutorialHeader>
        {tutorialCompleted ? (
          <TutorialClose onClick={goHome} />
        ) : !lastStep ? (
          <TutorialStart onClick={finish} />
        ) : null}
      </TutorialHeader>

      <div className="tutorial-card" aria-live="polite" aria-atomic="true">
        <div className="tutorial-step-count" aria-hidden="true">
          {steps.map((_, index) => (
            <span key={index} className={`dot ${index === step ? 'dot-active' : ''}`} />
          ))}
        </div>
        <h2 className="tutorial-title">{current.title}</h2>
        {current.example}
        <p className="tutorial-body">{current.body}</p>
      </div>

      <div className="tutorial-actions">
        {step > 0 ? (
          <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
            {t('back')}
          </button>
        ) : (
          <span />
        )}
        {lastStep ? (
          <button type="button" className="btn btn-primary" onClick={finish}>
            {tutorialCompleted ? t('close') : t('startPlaying')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>
            {t('next')}
          </button>
        )}
      </div>

      {/* Quick Rules live here; the long-form rules live on the game's landing
          page — offered only once that page exists (ui/landing.ts). Offline the
          tap quietly does nothing (openExternal). */}
      {learnMoreUrl ? (
        <div className="home-links">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => openExternal(learnMoreUrl)}
          >
            {t('learnMore')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
