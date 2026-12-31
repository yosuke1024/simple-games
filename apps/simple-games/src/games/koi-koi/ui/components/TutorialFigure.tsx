import { FlowerCard } from './FlowerCard';
export function TutorialFigure({ step }: { step: number }) {
  const cards = step === 0 ? [8, 9] : step === 1 ? [20, 21, 22] : [24, 36, 20];
  return (
    <div className="ko-example" aria-hidden="true">
      {step === 1 ? <i /> : null}
      {cards.map((card, i) => (
        <span key={card} className={step === 1 && i === 1 ? 'ko-choice' : ''}>
          <FlowerCard card={card} />
        </span>
      ))}
    </div>
  );
}
