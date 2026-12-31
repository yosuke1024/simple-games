import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { useMiniGolf } from '../../state/GameContext';
import { TutorialFigure } from '../components/TutorialFigure';
export function TutorialScreen() {
  const { tutorialCompleted, completeTutorial, startPlaying, goHome } = useMiniGolf();
  const { t } = useSettings();
  const [step, setStep] = useState(0);
  const steps = [
    { title: t('miniGolfStep1Title'), body: t('miniGolfStep1Body') },
    { title: t('miniGolfStep2Title'), body: t('miniGolfStep2Body') },
    { title: t('miniGolfStep3Title'), body: t('miniGolfStep3Body') },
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
      <WebBetaNotice gameId="mini-golf" />
      <div className="tutorial-card" aria-live="polite" aria-atomic="true">
        <div className="tutorial-step-count" aria-hidden="true">
          {steps.map((s, i) => (
            <span key={s.title} className={i === step ? 'dot dot-active' : 'dot'} />
          ))}
        </div>
        <TutorialFigure step={step} />
        <h2 className="tutorial-title">{current.title}</h2>
        <p className="tutorial-body">
          {current.body} {last && t('miniGolfGoal')}
        </p>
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
