import { useContext, useState } from 'react';
import { BoardHints } from '@/ui/BoardHints';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { useKoiKoi } from '../../state/GameContext';
import { TutorialFigure } from '../components/TutorialFigure';
export function TutorialScreen() {
  const { tutorialCompleted, completeTutorial, startPlaying, goHome } = useKoiKoi();
  const { t } = useSettings();
  const showMonthNumbers = useContext(BoardHints);
  const [step, setStep] = useState(0);
  const steps = [
    {
      title: t('koiKoiStep1Title'),
      body: t(showMonthNumbers ? 'koiKoiStep1Body' : 'koiKoiStep1Flowers'),
    },
    { title: t('koiKoiStep2Title'), body: t('koiKoiStep2Body') },
    { title: t('koiKoiStep3Title'), body: t('koiKoiStep3Body') },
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
      <WebBetaNotice gameId="koi-koi" />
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
