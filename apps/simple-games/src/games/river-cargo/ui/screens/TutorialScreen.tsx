/**
 * Quick Rules (docs/RIVER_CARGO_RULES.md): at most three steps, one sentence
 * each, leading straight into play (docs/PRODUCT_PRINCIPLES.md「初回体験の原則」).
 *
 * Two things here are the shell's contract rather than this game's taste
 * (src/test/tutorialBackWiring.test.tsx, issue #142): the heading is the
 * shared `howToPlay` string, and the close button exists only once the
 * tutorial has been completed — the first pass ends by starting a game, and
 * hardware Back marks it seen on the way out (state/GameContext.tsx). The
 * long-form rules live on the game's landing page behind "Learn More", which
 * is absent until the page exists (ui/landing.ts) and quietly does nothing
 * offline (docs/OFFLINE_POLICY.md).
 *
 * The early-release notice under the header is the shell's too
 * (docs/WEB_VERSION.md「先行公開(ベータ)」): a first visit opens here rather
 * than on the home, and the last step's button writes the first save, so the
 * notice is read before anything is saved — on every step, in one place.
 */
import { useState } from 'react';
import { TutorialFigure } from '../components/TutorialFigure';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { WebBetaNotice } from '@/ui/components/WebBetaNotice';
import { gameLandingUrl } from '@/ui/landing';
import { openExternal } from '@/ui/openExternal';
import { useRiverCargo } from '../../state/GameContext';

export function TutorialScreen() {
  const { tutorialCompleted, completeTutorial, canResume, resumeGame, startBoard, goHome } =
    useRiverCargo();
  const { t, locale } = useSettings();
  const learnMoreUrl = gameLandingUrl('river-cargo', locale);
  const [step, setStep] = useState(0);

  const steps = [
    { title: t('riverCargoStep1Title'), body: t('riverCargoStep1Body') },
    { title: t('riverCargoStep2Title'), body: t('riverCargoStep2Body') },
    { title: t('riverCargoStep3Title'), body: t('riverCargoStep3Body') },
  ];
  const current = steps[step] ?? steps[0]!;
  const lastStep = step === steps.length - 1;

  const finish = () => {
    if (!tutorialCompleted) {
      completeTutorial();
      if (canResume) resumeGame();
      else startBoard('easy');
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

      <WebBetaNotice gameId="river-cargo" />

      <div className="tutorial-card" aria-live="polite" aria-atomic="true">
        <div className="tutorial-step-count" aria-hidden="true">
          {steps.map((_, index) => (
            <span key={index} className={`dot ${index === step ? 'dot-active' : ''}`} />
          ))}
        </div>
        <TutorialFigure step={step} />
        <h2 className="tutorial-title">{current.title}</h2>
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
