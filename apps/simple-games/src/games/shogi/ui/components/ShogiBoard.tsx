import { useSettings } from '@/state/SettingsContext';
import { useCellKeys } from '@/ui/boards/useCellKeys';
import { HAND, KING, PIECES, base, other, type Side, type Move } from '../../game/position';
import type { Frame } from '../../game/session';

const letters = ['', 'P', 'L', 'N', 'S', 'G', 'B', 'R', 'K'];
const labels = [
  'shogiPawn',
  'shogiLance',
  'shogiKnight',
  'shogiSilver',
  'shogiGold',
  'shogiBishop',
  'shogiRook',
  'shogiKing',
] as const;
export function usePieceName() {
  const { t, locale } = useSettings();
  return (p: number) => {
    if (locale === 'ja' && Math.abs(p) > 8) {
      return (['と金', '成香', '成桂', '成銀', '', '馬', '龍王'] as const)[Math.abs(p) - 9]!;
    }
    const piece = t(labels[base(p) - 1]!);
    return Math.abs(p) > 8 ? t('shogiPromoted', { piece }) : piece;
  };
}
export function Piece({ piece, side = 1 }: { piece: number; side?: Side }) {
  const { locale } = useSettings();
  const code = Math.abs(piece),
    promoted = code > 8;
  const kanji = locale === 'ja' || locale === 'zh-hans' || locale === 'zh-hant';
  const text = kanji
    ? piece === -KING
      ? '王'
      : PIECES[code]
    : (promoted ? '+' : '') + letters[base(piece)];
  return (
    <svg
      className={'sh-piece' + (side * piece < 0 ? ' sh-away' : '')}
      viewBox="0 0 46 50"
      aria-hidden="true"
    >
      <path
        d="M3 48L7 10L23 3L39 10L43 48Z"
        fill="#956335"
        stroke="#6e4525"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M3 45L7 9L23 2L39 9L43 45Z"
        fill={side * piece < 0 ? '#f4cd87' : '#fee1a1'}
        stroke="#875126"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M7 12L23 5L39 12" fill="none" stroke="#fff1c2" opacity=".65" strokeWidth="2" />
      <text
        x="23"
        y="36"
        textAnchor="middle"
        fill={promoted ? '#ab2b22' : '#302016'}
        fontFamily={kanji ? '"Yu Mincho", "Noto Serif CJK JP", serif' : 'Georgia,serif'}
        fontWeight="700"
        fontSize={promoted && !kanji ? 21 : 29}
      >
        {text}
      </text>
    </svg>
  );
}

export function ShogiBoard({
  frame,
  side,
  last,
  selected = null,
  choices = [],
  onPick,
  opponent,
}: {
  frame: Frame;
  side: Side;
  last?: Move;
  selected?: number | null;
  choices?: Move[];
  onPick?: (from: number) => void;
  opponent?: string;
}) {
  const { t } = useSettings();
  const { board, hands, turn } = frame.position;
  const name = usePieceName();
  const rival = opponent ?? t('matchReviewCpu');
  const keys = useCellKeys(9);
  const toIndex = (i: number) => (side === 1 ? i : 80 - i);
  const rack = (owner: Side) => {
    const own = owner === side;
    const pieces = HAND.filter((k) => hands[owner][k]);
    const label = (own ? t('matchReviewYou') : rival) + ' · ' + t('shogiHand');
    return (
      <div className="sh-rack" role="group" aria-label={label}>
        {pieces.length ? (
          pieces.map((k) => {
            const count = hands[owner][k]!;
            const content = (
              <>
                <Piece piece={k * owner} side={side} />
                <b>{count}</b>
              </>
            );
            const text = name(k) + ' × ' + count;
            return own && onPick ? (
              <button
                type="button"
                key={k}
                className="sh-held"
                aria-label={text}
                aria-pressed={selected === -k}
                onClick={() => onPick(-k)}
              >
                {content}
              </button>
            ) : (
              <span className="sh-held" key={k} role="img" aria-label={text}>
                {content}
              </span>
            );
          })
        ) : (
          <span className="sh-empty">{label} · 0</span>
        )}
      </div>
    );
  };
  return (
    <div className="tt-board sh-position" role="group" aria-label={t('shogiName')}>
      {rack(other(side))}
      <div className="sh-squares" {...(onPick ? keys : {})}>
        {board.map((_, order) => {
          const i = toIndex(order),
            piece = board[i]!;
          const target = choices.some((m) => m.to === i);
          const square = String(9 - (i % 9)) + String(Math.floor(i / 9) + 1);
          const selectedHere = selected === i;
          const check = frame.check && piece === KING * turn;
          const cls =
            'sh-cell' +
            (last?.to === i ? ' sh-last' : last?.from === i ? ' sh-origin' : '') +
            (target ? ' sh-target' : '') +
            (check ? ' sh-check' : '') +
            (selectedHere ? ' sh-picked' : '');
          const label = piece
            ? t(
                target
                  ? 'shogiSquareCaptureHere'
                  : selectedHere
                    ? 'shogiSquareSelected'
                    : 'shogiSquarePiece',
                {
                  square,
                  piece: (piece * side > 0 ? t('matchReviewYou') : rival) + ' ' + name(piece),
                },
              )
            : t(target ? 'shogiSquareMoveHere' : 'shogiSquareEmpty', { square });
          const content = (
            <>
              {piece ? <Piece piece={piece} side={side} /> : null}
              {target ? <i aria-hidden="true" className={piece ? 'sh-ring' : 'sh-dot'} /> : null}
            </>
          );
          return onPick ? (
            <button
              type="button"
              key={i}
              className={cls}
              aria-label={label}
              aria-pressed={selectedHere}
              tabIndex={
                i === (selected !== null && selected >= 0 ? selected : toIndex(58)) ? 0 : -1
              }
              onClick={() => onPick(i)}
            >
              {content}
            </button>
          ) : (
            <span key={i} role="img" className={cls} aria-label={label}>
              {content}
            </span>
          );
        })}
      </div>
      {rack(side)}
    </div>
  );
}
