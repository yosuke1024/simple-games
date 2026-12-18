/**
 * Quick Rules (docs/BUNNY_HOP_RULES.md §11): three steps, one sentence each,
 * shown with a figure rather than explained in prose. The long-form rules
 * live on the game's landing page behind "Learn More", which quietly does
 * nothing offline (docs/OFFLINE_POLICY.md).
 *
 * The figures are the same blocky vocabulary the board draws in, so what is
 * learned here is what appears on the track.
 */
import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { TutorialHeader, TutorialClose, TutorialStart } from '@/ui/components/TutorialHeader';
import { gameLandingUrl } from '@/ui/landing';
import { openExternal } from '@/ui/openExternal';
import { useBunnyHop } from '../../state/GameContext';
import {
  BIRD_FRAMES,
  CARROT,
  OBSTACLE_SHAPES,
  RUNNER_BODY,
  RUNNER_LEGS,
  type Rect,
} from '../components/sprites';

/**
 * The figures are drawn from the board's own sprites, at the board's own
 * scale: what is learned here is exactly what appears on the meadow, and a
 * redrawn rabbit cannot drift out of step with the one that runs.
 */
function Sprite({
  rects,
  x,
  y,
  fill = 'var(--accent)',
}: {
  rects: readonly Rect[];
  x: number;
  y: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${FIGURE_SCALE})`} fill={fill}>
      {rects.map(([rx, ry, rw, rh], index) => (
        // A shade wider and taller than the cell: the sprites are rows of
        // rectangles that abut exactly, and at a fractional scale SVG leaves
        // a hairline of background between them. The overlap is invisible.
        <rect key={index} x={rx} y={ry} width={rw + 0.3} height={rh + 0.3} />
      ))}
    </g>
  );
}

/** Board pixels are 40px tall for the rabbit; the figures are 90 units high. */
const FIGURE_SCALE = 0.62;
/** Where the ground sits in every figure, and how tall the rabbit stands. */
const GROUND = 70;
const RABBIT_TOP = GROUND - 42 * FIGURE_SCALE;

function Rabbit({ x }: { x: number }) {
  return (
    <>
      <Sprite rects={RUNNER_BODY} x={x} y={RABBIT_TOP} fill="var(--ink)" />
      <Sprite rects={RUNNER_LEGS[0]!} x={x} y={RABBIT_TOP} fill="var(--ink)" />
    </>
  );
}

/** Tap, and the rabbit clears what is standing on the meadow (§3, §4). */
function HopFigure() {
  return (
    <div className="tutorial-example" aria-hidden="true">
      <svg className="bh-figure" viewBox="0 0 160 90" role="presentation">
        <path d="M0 71 H160" stroke="var(--ink-soft)" strokeWidth="2" fill="none" />
        <path
          d="M28 62 Q68 16 108 62"
          stroke="var(--ink-soft)"
          strokeWidth="2"
          strokeDasharray="4 5"
          fill="none"
        />
        <Rabbit x={12} />
        <Sprite rects={OBSTACLE_SHAPES.bush} x={104} y={GROUND - 36 * FIGURE_SCALE} />
      </svg>
    </div>
  );
}

/** Birds come at two heights: one to hop, one to ignore (§5). */
function BirdFigure() {
  return (
    <div className="tutorial-example" aria-hidden="true">
      <svg className="bh-figure" viewBox="0 0 160 90" role="presentation">
        <path d="M0 71 H160" stroke="var(--ink-soft)" strokeWidth="2" fill="none" />
        {/* High: over the rabbit's ears, harmless while it stays down. */}
        <Sprite rects={BIRD_FRAMES[0]!} x={100} y={GROUND - 98 * FIGURE_SCALE} />
        {/* Low: in the rabbit's path, so it is hopped like a bush. */}
        <Sprite rects={BIRD_FRAMES[1]!} x={100} y={GROUND - 46 * FIGURE_SCALE} />
        <path
          d="M28 62 Q66 22 104 56"
          stroke="var(--ink-soft)"
          strokeWidth="2"
          strokeDasharray="4 5"
          fill="none"
        />
        <Rabbit x={12} />
      </svg>
    </div>
  );
}

/** A carrot takes a bump for you, up to three held; run out and one touch
    ends it, and the meadow only gets faster (§5, §7). */
function SpeedFigure() {
  return (
    <div className="tutorial-example" aria-hidden="true">
      <svg className="bh-figure" viewBox="0 0 160 90" role="presentation">
        <path d="M0 71 H160" stroke="var(--ink-soft)" strokeWidth="2" fill="none" />
        <g fill="var(--ink-soft)">
          <rect x="2" y="40" width="10" height="3" />
          <rect x="0" y="48" width="14" height="3" />
          <rect x="4" y="56" width="8" height="3" />
        </g>
        <Rabbit x={18} />
        {/* Friendly, like the rabbit — ink, not the obstacles' accent (§12). */}
        <Sprite rects={CARROT} x={54} y={GROUND - 22 * FIGURE_SCALE} fill="var(--ink)" />
        {/* The gaps close up towards the right: the meadow gets faster (§5). */}
        <Sprite rects={OBSTACLE_SHAPES.bush} x={74} y={GROUND - 36 * FIGURE_SCALE} />
        <Sprite rects={OBSTACLE_SHAPES.hedge} x={104} y={GROUND - 50 * FIGURE_SCALE} />
        <Sprite rects={OBSTACLE_SHAPES.bush} x={140} y={GROUND - 36 * FIGURE_SCALE} />
      </svg>
    </div>
  );
}

export function BunnyTutorialScreen() {
  const { tutorialCompleted, completeTutorial, startRun, goHome } = useBunnyHop();
  const { t, locale } = useSettings();
  const learnMoreUrl = gameLandingUrl('bunny-hop', locale);
  const [step, setStep] = useState(0);

  const steps = [
    { title: t('bunnyStep1Title'), body: t('bunnyStep1Body'), example: <HopFigure /> },
    { title: t('bunnyStep2Title'), body: t('bunnyStep2Body'), example: <BirdFigure /> },
    { title: t('bunnyStep3Title'), body: t('bunnyStep3Body'), example: <SpeedFigure /> },
  ];
  const current = steps[step] ?? steps[0]!;
  const lastStep = step === steps.length - 1;

  const finish = () => {
    if (!tutorialCompleted) {
      completeTutorial();
      startRun();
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
