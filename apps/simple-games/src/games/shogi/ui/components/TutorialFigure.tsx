import { Piece } from './ShogiBoard';
export function TutorialFigure({ step }: { step: number }) {
  const pieces = [
    [[4, 4]],
    [
      [1, 7],
      [9, 1],
    ],
    [
      [-8, 1],
      [5, 4],
      [7, 7],
    ],
  ][step]!;
  return (
    <svg viewBox="0 0 260 144" className="tt-figure" aria-hidden="true">
      <rect x="58" y="1" width="144" height="142" fill="#f2ce90" rx="4" />
      <path d="M106 1V143 M154 1V143 M58 48H202 M58 96H202" stroke="#966432" />
      {pieces.map(([piece, i]) => (
        <svg
          x={59 + (i! % 3) * 48}
          y={1 + Math.floor(i! / 3) * 48}
          width="45"
          height="45"
          key={i}
          viewBox="0 0 46 50"
        >
          <Piece piece={piece!} />
        </svg>
      ))}
      {step === 0 ? (
        [0, 1, 2, 6, 8].map((i) => (
          <circle
            key={i}
            cx={82 + (i % 3) * 48}
            cy={24 + Math.floor(i / 3) * 48}
            r="7"
            fill="#206041"
          />
        ))
      ) : step === 1 ? (
        <path d="M130 90V55M118 67L130 55L142 67" stroke="#855220" strokeWidth="4" fill="none" />
      ) : (
        <circle cx="130" cy="24" r="22" stroke="#aa3420" strokeWidth="3" fill="none" />
      )}
    </svg>
  );
}
