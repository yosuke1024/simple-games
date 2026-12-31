import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { useShisenSho } from '../../state/GameContext';
import { TutorialFigure } from '../components/TutorialFigure';
export function TutorialScreen() {
  const { tutorialCompleted, completeTutorial, startPlaying, goHome } = useShisenSho();
  const { t } = useSettings();
  const [step, setStep] = useState(0);
  const steps = [
    { title: t('shisenShoStep1Title'), body: t('shisenShoStep1Body') },
    { title: t('shisenShoStep2Title'), body: t('shisenShoStep2Body') },
    { title: t('shisenShoStep3Title'), body: t('shisenShoStep3Body') },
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
      <WebBetaNotice gameId="shisen-sho" />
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
