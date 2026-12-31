import { TileFaceSvg } from '@/ui/cards/TileFaceSvg';
import type { Face } from '../../game';
export function TutorialFigure({ step }: { step: number }) {
  const tiles: [Face, number, number][] =
    step === 0
      ? [
          ['o3', 17, 31],
          ['o3', 67, 31],
        ]
      : step === 1
        ? [
            ['b2', 9, 10],
            ['o1', 35, 10],
            ['b2', 75, 10],
          ]
        : [
            ['c5', 10, 37],
            ['o6', 31, 37],
            ['o1', 52, 37],
            ['c5', 73, 37],
          ];
  return (
    <div className="sz-example" aria-hidden="true">
      {tiles.map(([face, x, y]) => (
        <span className="sz-demo" key={x} style={{ left: x + '%', top: y + '%' }}>
          <TileFaceSvg className="sz-face" face={face} />
        </span>
      ))}
      <svg viewBox="0 0 260 144" fill="none">
        <path
          d={['M90 73 H170', 'M44 77 V110 H216 V77', 'M47 48 V20 H211 V48'][step]}
          stroke="#ffda7c"
          strokeWidth="5"
          strokeDasharray="6 7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
