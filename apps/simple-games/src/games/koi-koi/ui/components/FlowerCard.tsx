/** Original miniature prints. Repeating the plant across each month makes
 * the suit visible without colour alone. The number is a second cue at 36px. */
import { memo, useContext } from 'react';
import { BoardHints } from '@/ui/BoardHints';
import { kind, month } from '../../game/cards';

const ink = '#252432',
  red = '#c03736',
  gold = '#eca636',
  paper = '#fff6de',
  jade = '#25624e',
  leaf = '#488463',
  blue = '#294a84';
function Blossom({
  x,
  y,
  color = red,
  r = 1,
}: {
  x: number;
  y: number;
  color?: string;
  r?: number;
}) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + r + ')'}>
      {[0, 72, 144, 216, 288].map((a) => (
        <path
          key={a}
          transform={'rotate(' + a + ')'}
          d="M0 1C-10 -3 -7 -14 -1 -12L0 -10L2 -12C9 -12 8 -2 0 1"
          stroke={ink}
          strokeWidth=".75"
          fill={color}
        />
      ))}
      <circle r="3.6" fill={gold} stroke={ink} strokeWidth=".8" />
    </g>
  );
}
function Pine({ x, y, r = 1 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ') scale(' + r + ')'}>
      <path
        d="M-22 1Q-19 -14 -9 -8Q-5 -23 4 -15Q10 -18 13 -9Q22 -10 23 1Q6 7 -22 1"
        fill={jade}
        stroke={ink}
        strokeWidth="1.4"
      />
      <path
        d="M-12 -4L-2 1 M-6 -9L0 0M2 -11V0M9 -7L4 0M17 -4L6 1"
        stroke="#bfd088"
        strokeWidth="1.4"
        fill="none"
      />
    </g>
  );
}
function Leaf({ x, y, a = 0, color = leaf }: { x: number; y: number; a?: number; color?: string }) {
  return (
    <path
      d="M0 0 Q-12 -6 -2 -25 Q8 -14 0 0"
      fill={color}
      stroke={ink}
      strokeWidth="1.3"
      transform={'translate(' + x + ' ' + y + ') rotate(' + a + ')'}
    />
  );
}
function Plant({ m, variant }: { m: number; variant: number }) {
  const flip = variant === 3 ? 'translate(60 0) scale(-1 1)' : undefined;
  const shift = variant === 2 ? 9 : 0;
  const branch = (
    <path
      d="M-7 91Q38 66 24 39M15 72Q29 58 66 57M26 53L7 36"
      fill="none"
      stroke={ink}
      strokeWidth="5"
    />
  );
  switch (m) {
    case 1:
      return (
        <g transform={flip}>
          <path d="M5 102Q8 82 40 69L52 37M30 71L13 50" fill="none" stroke={ink} strokeWidth="6" />
          <Pine x={52} y={48 + shift} />
          <Pine x={10} y={59 - shift} />
          <Pine x={27} y={78} />
          <Pine x={55} y={94} />
          <Pine x={2} y={91} />
        </g>
      );
    case 2:
    case 3:
      return (
        <g transform={flip}>
          {branch}
          <path d="M23 45Q40 41 57 16" fill="none" stroke={ink} strokeWidth="3" />
          <Blossom x={50} y={22 + shift} color={m === 2 ? red : '#f099a2'} r={0.8} />
          <Blossom x={11} y={40 + shift} color={m === 2 ? red : '#f9bccc'} />
          <Blossom x={34} y={55 - shift} color={m === 2 ? 'white' : '#ef889b'} r={1.15} />
          <Blossom x={9} y={79} color={m === 2 ? red : '#fbacbc'} r={1.3} />
          <Blossom x={53} y={72} color={m === 2 ? red : '#ffd6db'} r={1.36} />
        </g>
      );
    case 4:
      return (
        <g transform={flip}>
          <path d="M-4 29Q21 12 64 10" fill="none" stroke={ink} strokeWidth="5" />
          {[8, 21, 35, 50].map((x, n) => (
            <g key={x} transform={'translate(' + x + ' ' + (n === 0 ? 34 : 18) + ')'}>
              <path d="M0 -3Q-8 20 4 58" stroke={jade} fill="none" strokeWidth="2" />
              {Array.from({ length: (n % 2 ? 6 : 4) + (variant === 2 ? 1 : 0) }, (_, j) => (
                <ellipse
                  key={j}
                  cx={j % 2 ? -5 : 2}
                  cy={j * 8}
                  rx={6 - j * 0.5}
                  ry="6"
                  fill={j % 2 ? '#8062aa' : '#9d8bc6'}
                  stroke="#4a3862"
                />
              ))}
            </g>
          ))}
          <Leaf x={36} y={17} a={114} />
        </g>
      );
    case 5:
      return (
        <g transform={flip}>
          <path d="M0 76Q22 63 60 74V94H0Z" fill="#82bab6" />
          {[1, 11, 18, 31, 42, 52].map((x, i) => (
            <path
              key={x}
              d={'M' + x + ' 97q-9 -32 ' + (i % 2 ? 8 : -10) + ' ' + (-52 - i * 4) + 'q-6 30 1 66Z'}
              fill={i % 2 ? jade : leaf}
            />
          ))}
          {[13, 41].map((x, i) => (
            <g key={x} transform={'translate(' + x + ' ' + (43 + shift - i * 18) + ')'}>
              <path
                d="M0 0Q-20 6 -13 -9L-4 -5Q-8 -27 3 -18L5 -4Q23 -13 12 3L3 1Q3 16 -7 9Z"
                fill={blue}
                stroke={ink}
              />
              <path d="M-4 -6L0 1L5 -6" fill={gold} />
            </g>
          ))}
        </g>
      );
    case 6:
    case 9:
      return (
        <g transform={flip}>
          {[5, 14, 35, 52, 41].map((x, i) => (
            <Leaf x={x} y={85 - i * 6} a={i % 2 ? 30 : -31} color={i % 2 ? jade : leaf} key={x} />
          ))}
          {[
            [48, 37],
            [19, 58],
            [46, 82],
            [8, 88],
          ].map(([x, y], i) => (
            <g key={i}>
              <Blossom x={x!} y={y! - shift} color={m === 6 ? red : '#ffd05e'} r={1.5} />
              <Blossom x={x!} y={y! - shift} color={m === 6 ? '#df5753' : paper} r={0.88} />
            </g>
          ))}
        </g>
      );
    case 7:
      return (
        <g transform={flip}>
          <path
            d="M-5 93C23 60 21 33 47 21M60 80Q34 54 6 51"
            fill="none"
            stroke={jade}
            strokeWidth="3"
          />
          {Array.from({ length: 11 }, (_, j) => (
            <g
              key={j}
              transform={
                'translate(' + ((j * 17) % 61) + ' ' + (32 + ((j * 19 + shift) % 59)) + ')'
              }
            >
              <ellipse
                rx="10"
                ry="5"
                fill={j % 2 ? jade : leaf}
                transform="rotate(-34)"
                stroke={ink}
              />
              <ellipse cx="6" cy="-7" rx="4" ry="7" fill="#b24d79" stroke="#85395e" />
            </g>
          ))}
        </g>
      );
    case 8:
      return (
        <g transform={flip}>
          <path d={'M-4 ' + (44 + shift) + 'Q32 33 65 74V99H-4Z'} fill={ink} />
          {Array.from({ length: 8 }, (_, i) => (
            <path
              key={i}
              d={'M' + (2 + i * 9) + ' 99q0 -35 -18 -53'}
              stroke={i % 2 ? '#f4d490' : '#cc7654'}
              strokeWidth="1.4"
              fill="none"
            />
          ))}
        </g>
      );
    case 10:
      return (
        <g transform={flip}>
          {branch}
          {[
            [52, 22],
            [11, 43],
            [35, 45],
            [52, 72],
            [11, 82],
            [32, 91],
          ].map(([x, y], i) => (
            <path
              key={i}
              transform={'translate(' + x + ' ' + (y! + shift) + ') rotate(' + i * 37 + ')'}
              d="M0 -16L4 -6L13 -12L10 0L18 1L8 7L10 13L0 9L-9 13L-8 6L-18 1L-9 -1L-12 -12L-3 -6Z"
              fill={i % 3 ? red : '#ef9439'}
              stroke="#7b3527"
              strokeWidth="1.2"
            />
          ))}
        </g>
      );
    case 11:
      return (
        <g transform={flip}>
          <rect width="60" height="94" fill={variant === 3 ? '#b34537' : '#b0ccbd'} />
          <path d="M0 10Q30 21 60 2M57 -2Q44 39 62 81" stroke={ink} fill="none" strokeWidth="5" />
          {[0, 11, 21, 34, 45].map((x, i) => (
            <path
              key={x}
              d={'M' + x + ' 6Q' + (x + 12) + ' 36 ' + (x - 6) + ' ' + (i % 2 ? 87 : 56)}
              fill="none"
              stroke={jade}
              strokeWidth="3"
            />
          ))}
          {variant === 3 ? (
            <path
              d="M17 -5L39 39H28L53 100L8 41H22L2 0Z"
              fill={gold}
              stroke={ink}
              strokeWidth="2"
            />
          ) : null}
        </g>
      );
    default:
      return (
        <g transform={flip}>
          {[15, 33, 47].map((x, i) => (
            <g key={x}>
              <path d={'M' + x + ' 76V' + (34 - i * 10 + shift)} stroke={ink} strokeWidth="2" />
              {[0, 1, 2, 3].map((j) => (
                <circle
                  key={j}
                  cx={x + (j % 2 ? 3 : -3)}
                  cy={32 - i * 7 + j * 7 + shift}
                  r="4.5"
                  fill={i === 1 ? red : '#6a5995'}
                  stroke={ink}
                />
              ))}
            </g>
          ))}
          <path
            d="M31 96Q-8 81 -3 50Q23 49 31 78Q42 47 66 55Q73 84 31 96"
            fill={variant === 2 ? jade : ink}
          />
          <path d="M31 95L5 59M31 95L58 60" stroke="#adb282" strokeWidth="2" />
        </g>
      );
  }
}
function Special({ card }: { card: number }) {
  switch (card) {
    case 0:
      return (
        <g>
          <circle cx="44" cy="16" r="12" fill={red} />
          <path
            d="M3 63Q24 62 32 47Q35 41 26 29Q18 19 38 16L47 21L31 21Q41 34 42 49Q42 72 3 63"
            fill="#fffdf3"
            stroke={ink}
            strokeWidth="2"
          />
          <path d="M1 65L22 49L32 51Q21 66 1 65M41 17L59 21L41 21Z" fill={ink} />
          <circle cx="34" cy="17" r="3" fill={red} />
        </g>
      );
    case 4:
      return (
        <g transform="translate(28 32) rotate(-22)">
          <path
            d="M-25 2L-9 -2Q-4 -14 11 -9Q21 -22 26 -7L33 -4L25 0Q15 18 -6 8Z"
            fill="#b2b642"
            stroke={ink}
            strokeWidth="1.8"
          />
          <path d="M-16 0Q-1 -8 9 0Q0 12 -16 0" fill={jade} />
          <circle cx="20" cy="-8" r="3" fill={paper} />
          <circle cx="20" cy="-8" r="1.6" fill={ink} />
        </g>
      );
    case 8:
      return (
        <g>
          <path d="M0 43Q31 61 60 43V93H0Z" fill={red} stroke={ink} strokeWidth="2" />
          <path d="M0 53Q32 72 60 53M0 65Q27 83 60 65" fill="none" stroke={paper} strokeWidth="5" />
          {[8, 27, 46].map((x) => (
            <path d={'M' + x + ' 50v43'} key={x} stroke={ink} strokeWidth="2" />
          ))}
        </g>
      );
    case 12:
    case 41:
      return (
        <g transform={'translate(28 ' + (card === 12 ? 56 : 43) + ') rotate(-21)'}>
          <path
            d="M-27 15L-9 1L-24 -18Q-3 -18 6 -3Q14 -6 21 -3L31 0L20 3Q9 8 -5 6L-23 25L-18 11Z"
            fill={ink}
            stroke={paper}
            strokeWidth="1.4"
          />
          <path d="M-8 4L13 0Q0 14 -8 4" fill={red} />
          <circle cx="15" cy="-2" r="1.5" fill={paper} />
        </g>
      );
    case 16:
      return (
        <g transform="translate(-4 0) rotate(-18 30 70)">
          <path d="M-4 53H41V66H78V79H30V66H-4Z" stroke={ink} fill="#b47a3b" strokeWidth="2" />
          <path d="M3 54V66M16 54V66M29 54V66M42 67V79M54 67V79" stroke={ink} strokeWidth="1.5" />
        </g>
      );
    case 20:
      return (
        <g transform="translate(26 28) rotate(24)">
          {[-1, 1].map((i) => (
            <path
              key={i}
              transform={'scale(' + i + ' 1)'}
              d="M0 5Q-31 -28 -27 1Q-27 11 -13 9Q-27 20 -14 23Q-5 21 0 5"
              fill={gold}
              stroke={ink}
              strokeWidth="2"
            />
          ))}
          <path d="M0 13V0L-6 -9M0 0L6 -9" stroke={ink} strokeWidth="2.5" fill="none" />
          <circle cx="-18" cy="1" r="5" fill={blue} />
          <circle cx="18" cy="1" r="5" fill={blue} />
        </g>
      );
    case 24:
      return (
        <g>
          <path
            d="M3 51Q8 27 32 33L42 27L44 35L58 46L56 54L43 53L38 68H33L31 56L18 57L11 69H6L10 55Z"
            fill="#774333"
            stroke={ink}
            strokeWidth="2"
          />
          <path
            d="M12 42L16 49M20 39L23 49M28 39L31 48M46 51L54 45"
            stroke={paper}
            strokeWidth="2.6"
          />
          <circle cx="45" cy="41" r="2" fill={ink} />
        </g>
      );
    case 28:
      return <circle cx="37" cy="24" r="16" fill="#ffdb82" stroke={ink} strokeWidth="1.6" />;
    case 29:
      return (
        <g>
          {[
            [34, 17],
            [17, 35],
            [46, 44],
          ].map(([x, y], i) => (
            <path
              key={i}
              transform={'translate(' + x + ' ' + y + ')'}
              d="M-13 -5Q-4 -6 0 0Q6 -7 13 -5L0 6Z"
              fill={ink}
            />
          ))}
        </g>
      );
    case 32:
      return (
        <g transform="rotate(-12 33 46)">
          <path
            d="M6 38H58Q54 56 38 59V64L47 69H16L25 64V59Q11 56 6 38"
            fill={red}
            stroke={ink}
            strokeWidth="2"
          />
          <ellipse cx="32" cy="38" rx="26" ry="10" fill={paper} stroke={red} strokeWidth="3" />
          <path d="M23 38H41M32 33V44" stroke={gold} strokeWidth="3" />
        </g>
      );
    case 36:
      return (
        <g>
          <path
            d="M12 68L5 55Q12 40 31 49L41 25L32 22L42 19L47 21L58 29L53 34L46 32L42 58L35 65L37 84H31L28 64H20L13 84H8Z"
            fill="#9d5a2b"
            stroke={ink}
            strokeWidth="2"
          />
          <path
            d="M42 22L33 12L33 2M36 16L26 12M40 18L44 9L41 3M44 9L52 5"
            stroke={ink}
            strokeWidth="2.7"
            fill="none"
          />
          <circle cx="47" cy="25" r="2" fill={ink} />
          <path d="M12 55H16M22 54H25M17 59H21" stroke={paper} strokeWidth="3" />
        </g>
      );
    case 40:
      return (
        <g>
          <path d="M22 39L9 89H51L36 40Z" fill={blue} stroke={ink} strokeWidth="2" />
          <circle cx="30" cy="36" r="9" fill={paper} stroke={ink} strokeWidth="2" />
          <path d="M3 32Q31 -3 59 32Z" fill={red} stroke={ink} strokeWidth="2" />
          <path d="M38 33L31 75M26 13L17 30M30 14L38 30" stroke={ink} strokeWidth="2.3" />
        </g>
      );
    case 44:
      return (
        <g>
          <path
            d="M31 47Q3 38 2 6L24 21L19 8Q44 12 42 29L57 21L50 38L59 35Q55 49 38 55L49 78L30 63L10 77Z"
            fill={gold}
            stroke={ink}
            strokeWidth="2"
          />
          <path
            d="M11 21L29 36M14 33L29 43M41 45L54 34M34 57L47 71"
            fill="none"
            stroke={red}
            strokeWidth="4"
          />
          <circle cx="34" cy="21" r="2.6" fill={ink} />
        </g>
      );
    default:
      return null;
  }
}

export const FlowerCard = memo(function FlowerCard({ card }: { card: number }) {
  const showMonthNumbers = useContext(BoardHints);
  const m = month(card),
    type = kind(card);
  const ribbon = type === 'ribbon',
    poem = [1, 5, 9].includes(card);
  return (
    <svg className="ko-print" viewBox="0 0 64 98" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="62" height="96" rx="4" stroke={ink} strokeWidth="2" fill={paper} />
      <svg x="2" y="2" width="60" height="94" viewBox="0 0 60 94" overflow="hidden">
        <Plant m={m} variant={card % 4} />
        {ribbon ? (
          <g transform="rotate(-16 30 44)">
            <path
              d="M18 8H43V83L30 72L18 83Z"
              fill={[21, 33, 37].includes(card) ? blue : red}
              stroke={paper}
              strokeWidth="2"
            />
            {poem ? (
              <path
                d="M24 24H36M31 17L28 32Q37 25 37 34Q36 40 26 38L33 45L26 52L34 58"
                fill="none"
                stroke={paper}
                strokeWidth="2.7"
              />
            ) : null}
          </g>
        ) : (
          <Special card={card} />
        )}
      </svg>
      {showMonthNumbers && (
        <g className="ko-month">
          <rect x="2" y="2" width="24" height="23" rx="3" fill={ink} />
          <text x="14" y="20" fontWeight="800" fontSize="18" fill="white" textAnchor="middle">
            {m}
          </text>
        </g>
      )}
      {type !== 'plain' ? (
        <g transform="translate(51 85)">
          <circle r="10" fill={ink} stroke={paper} strokeWidth="1.6" />
          <path
            d={
              type === 'light'
                ? 'M0 -8L2 -2L8 0L2 2L0 8L-2 2L-8 0L-2 -2Z'
                : type === 'seed'
                  ? 'M-5 5Q-8 -6 6 -6Q8 6 -5 5'
                  : 'M-4 -6H4V6L0 3L-4 6Z'
            }
            fill={type === 'light' ? '#ffd15a' : paper}
          />
        </g>
      ) : null}
    </svg>
  );
});
