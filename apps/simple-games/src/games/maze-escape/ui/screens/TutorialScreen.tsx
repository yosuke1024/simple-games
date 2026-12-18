import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { useMazeEscape } from '../../state/GameContext';
import { TutorialFigure } from '../components/TutorialFigure';
export function TutorialScreen() {
  const { t } = useSettings();
  const {
    tutorialCompleted,
    completeTutorial,
    canResume,
    resumeGame,
    preferredSize,
    startBoard,
    goHome,
  } = useMazeEscape();
  const [step, setStep] = useState(0);
  const rules = [t('mazeEscapeRule1'), t('mazeEscapeRule2'), t('mazeEscapeRule3')];
  const finish = () => {
    if (tutorialCompleted) goHome();
    else {
      completeTutorial();
      if (canResume) resumeGame();
      else startBoard(preferredSize);
    }
  };
  return (
    <div className="screen tutorial-screen">
      <TutorialHeader>
        {tutorialCompleted ? (
          <TutorialClose onClick={goHome} />
        ) : step < 2 ? (
          <TutorialStart onClick={finish} />
        ) : null}
      </TutorialHeader>
      <WebBetaNotice gameId="maze-escape" />
      <div className="tutorial-card tutorial-card-wide" aria-live="polite" aria-atomic="true">
        <div className="tutorial-step-count" aria-hidden="true">
          {step + 1} / 3
        </div>
        <div className="tutorial-example">
          <TutorialFigure step={step} />
        </div>
        <p className="tutorial-body">{rules[step]}</p>
      </div>
      <div className="tutorial-actions">
        {step > 0 ? (
          <button type="button" className="btn btn-secondary" onClick={() => setStep(step - 1)}>
            {t('back')}
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => (step < 2 ? setStep(step + 1) : finish())}
        >
          {step < 2 ? t('next') : tutorialCompleted ? t('close') : t('startPlaying')}
        </button>
      </div>
    </div>
  );
}
