/**
 * Quick Rules (docs/MINESWEEPER_RULES.md §11): three steps, one sentence each,
 * shown as a picture rather than explained in prose. The long-form rules live
 * on the game's landing page behind "Learn More", which quietly does nothing
 * offline (docs/OFFLINE_POLICY.md).
 */
import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { gameLandingUrl } from '@/ui/landing';
import { openExternal } from '@/ui/openExternal';
import { useMinesweeper } from '../../state/GameContext';

/**
 * A 3x3 figure. Each token is one cell: '#' closed, 'F' flagged, '*' a mine,
 * '.' opened and empty, a digit opened with that number. Decorative — the
 * sentence beside it carries the meaning.
 */
function MiniBoard({ cells, focus }: { cells: readonly string[]; focus?: number }) {
  return (
    <div className="tutorial-example" aria-hidden="true">
      <div className="mines-tutorial-board">
        {cells.map((token, index) => {
          const open = token !== '#' && token !== 'F';
          const classes = [
            'mines-cell',
            open ? 'mines-cell-open' : 'mines-cell-shut',
            token === '*' ? 'mines-cell-mine' : '',
            index === focus ? 'mines-cell-hint' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <span
              key={index}
              className={classes}
              data-count={/^[1-8]$/.test(token) ? token : undefined}
            >
              {token === 'F'
                ? '⚑'
                : token === '*'
                  ? '✸'
                  : token === '#' || token === '.'
                    ? ''
                    : token}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function MinesTutorialScreen() {
  const { tutorialCompleted, completeTutorial, canResume, resumeGame, startDifficulty, goHome } =
    useMinesweeper();
  const { t, locale } = useSettings();
  const learnMoreUrl = gameLandingUrl('minesweeper', locale);
  const [step, setStep] = useState(0);

  const steps = [
    {
      title: t('minesStep1Title'),
      body: t('minesStep1Body'),
      // A 2 with exactly two mines around it: the rule, drawn once.
      example: <MiniBoard cells={['#', '*', '#', '#', '2', '#', '*', '#', '#']} focus={4} />,
    },
    {
      title: t('minesStep2Title'),
      body: t('minesStep2Body'),
      // The same board with one of them flagged, and the 1 that justified it.
      example: <MiniBoard cells={['#', 'F', '#', '1', '1', '1', '.', '.', '.']} focus={1} />,
    },
    {
      title: t('minesStep3Title'),
      body: t('minesStep3Body'),
      // Everything open but the flagged mine: what winning looks like.
      example: <MiniBoard cells={['1', 'F', '1', '1', '1', '1', '.', '.', '.']} />,
    },
  ];
  const current = steps[step] ?? steps[0]!;
  const lastStep = step === steps.length - 1;

  const finish = () => {
    if (!tutorialCompleted) {
      completeTutorial();
      // Onto the board already waiting, if one is, whatever its difficulty: the
      // flag and the save are separate records, and a lost or unreadable flags
      // record must not cost the player the board they left (§10).
      if (canResume('difficulty')) resumeGame('difficulty');
      else startDifficulty('easy');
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
