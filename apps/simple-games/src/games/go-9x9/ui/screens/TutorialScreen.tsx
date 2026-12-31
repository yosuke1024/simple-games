import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { useGo9x9 } from '../../state/GameContext';
import { TutorialFigure } from '../components/TutorialFigure';
export function TutorialScreen() {
  const { tutorialCompleted, completeTutorial, startPlaying, goHome } = useGo9x9();
  const { t } = useSettings();
  const [step, setStep] = useState(0);
  const steps = [
    { title: t('go9x9Step1Title'), body: t('go9x9Step1Body') },
    { title: t('go9x9Step2Title'), body: t('go9x9Step2Body') },
    { title: t('go9x9Step3Title'), body: t('go9x9Step3Body') },
  ];
  const current = steps[step]!,
    last = step === steps.length - 1;
  const finish = () => {
    if (tutorialCompleted) {
      goHome();
      return;
    }
    completeTutorial();
    startPlaying();
  };
  return (
    <div className="screen tutorial-screen">
      <TutorialHeader>
        {tutorialCompleted ? (
          <TutorialClose onClick={goHome} />
        ) : last ? null : (
          <TutorialStart onClick={finish} />
        )}
      </TutorialHeader>
      <WebBetaNotice gameId="go-9x9" />
      <div className="tutorial-card" aria-live="polite" aria-atomic="true">
        <div className="tutorial-step-count" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.title} className={i === step ? 'dot dot-active' : 'dot'} />
          ))}
        </div>
        <TutorialFigure step={step} />
        <h2 className="tutorial-title">{current.title}</h2>
        <p className="tutorial-body">{current.body}</p>
      </div>
      <div className="tutorial-actions">
        {step ? (
          <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
            {t('back')}
          </button>
        ) : (
          <span />
        )}
        {last ? (
          <button type="button" className="btn btn-primary" onClick={finish}>
            {tutorialCompleted ? t('close') : t('startPlaying')}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setStep(step + 1)}>
            {t('next')}
          </button>
        )}
      </div>
    </div>
  );
}
