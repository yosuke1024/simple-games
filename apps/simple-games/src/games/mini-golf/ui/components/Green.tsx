import { useId, memo } from 'react';
import type { Hole } from '../../game';

const colors = [
  ['#6cba7c', '#62ad74', '#214e3e'],
  ['#72c9a0', '#64bc92', '#13504e'],
  ['#a3bb66', '#94b05c', '#565937'],
  ['#70ae96', '#64a489', '#203e49'],
];
/** Static course art stays mounted throughout aim and shot playback. */
export const Green = memo(function Green({ hole }: { hole: Hole }) {
  const id = useId();
  const [grass, stripe, edge] = colors[hole.season]!;
  const url = (suffix: string) => 'url(#' + id + suffix + ')';
  return (
    <>
      <defs>
        <pattern
          id={id + 'grass'}
          width="64"
          height="64"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(29)"
        >
          <rect width="64" height="64" fill={grass} />
          <rect width="32" height="64" fill={stripe} />
          <path
            d="M7 20l-1 -3m2 3l2 -2m39 37l-1 -3m2 3l2 -2"
            stroke="#315c31"
            strokeOpacity=".23"
            strokeWidth="1.4"
          />
        </pattern>
        <pattern id={id + 'water'} width="30" height="24" patternUnits="userSpaceOnUse">
          <rect width="30" height="24" fill="#268eb5" />
          <path
            d="M2 5q5 3 10 0m2 12q7 3 14 0"
            stroke="#a7ebee"
            strokeOpacity=".72"
            strokeWidth="2"
            fill="none"
          />
        </pattern>
        <pattern id={id + 'sand'} width="23" height="23" patternUnits="userSpaceOnUse">
          <rect width="23" height="23" fill="#f0d293" />
          <path d="M2 4h2m9 12h2m4-8h1M6 19h1" stroke="#bc8a4e" strokeWidth="2" />
        </pattern>
        {(['north', 'east', 'south', 'west'] as const).map((direction, i) => (
          <pattern
            key={direction}
            id={id + direction}
            width="34"
            height="30"
            patternUnits="userSpaceOnUse"
          >
            <rect width="34" height="30" fill="#245f52" fillOpacity=".32" />
            <path
              d="M9 18L17 11L25 18"
              stroke="#eafad3"
              strokeWidth="3"
              transform={'rotate(' + i * 90 + ' 17 15)'}
              strokeOpacity=".76"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </pattern>
        ))}
      </defs>
      <rect width="300" height="400" rx="10" fill={url('grass')} />
      <rect
        x="1.5"
        y="1.5"
        width="297"
        height="397"
        rx="9"
        fill="none"
        stroke={edge}
        strokeWidth="3"
        opacity=".62"
      />
      {hole.patches.map(({ x, y, w, h, kind }, i) => (
        <g key={i}>
          <rect x={x} y={y} width={w} height={h} fill={url(kind)} rx="5" />
          {kind === 'sand' || kind === 'water' ? (
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx="5"
              fill="none"
              stroke={kind === 'sand' ? '#bd9258' : '#a9edf1'}
              strokeWidth="2"
            />
          ) : null}
        </g>
      ))}
      {hole.walls.map(({ x, y, w, h }, i) => (
        <g key={i}>
          <rect x={x} y={y + 3} width={w} height={h} rx="4" fill="#18362d" opacity=".4" />
          <rect
            x={x}
            y={y}
            width={w}
            height={h}
            rx="4"
            fill="#675948"
            stroke="#544638"
            strokeWidth="1.5"
          />
          <rect x={x + 1} y={y + 1} width={w - 2} height={h - 5} rx="3" fill="#ddbc8f" />
          <path
            d={'M' + (x + 4) + ' ' + (y + 3) + 'h' + (w - 8)}
            stroke="#f8e1b8"
            strokeWidth="2"
          />
        </g>
      ))}
      <circle
        cx={hole.tee.x}
        cy={hole.tee.y}
        r="13"
        fill="none"
        stroke="#fbfff3"
        opacity=".6"
        strokeWidth="1.5"
        strokeDasharray="2.3 3"
      />
      <g transform={'translate(' + hole.cup.x + ' ' + hole.cup.y + ')'}>
        <path d="M0 0L-19 -11" stroke="#20462f" strokeWidth="3" opacity=".32" />
        <circle r="11" fill="#182d2e" stroke="#f7ffe9" strokeWidth="2.2" />
        <path d="M-8 2Q0 10 8 2" stroke="#35515a" strokeWidth="2.5" fill="none" />
        <path d="M0 0V-34" stroke="#3d493c" strokeWidth="4" strokeLinecap="round" />
        <path d="M-0.5 0V-34" stroke="#fffaf0" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M1 -34Q10 -36 23 -27L1 -19Z"
          fill="#ca3d39"
          stroke="#fff5dc"
          strokeWidth="1.5"
          strokeLinejoin="round"
          transform={hole.cup.x > 270 ? 'scale(-1 1)' : undefined}
        />
      </g>
    </>
  );
});
