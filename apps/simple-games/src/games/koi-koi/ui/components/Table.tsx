import { useState, type ReactNode } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { IconBack } from '@/ui/components/icons';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { CALL, STOP, isPicking, matches, opposite } from '../../game/session';
import { points } from '../../game/cards';
import type { Table } from '../../game/table';
import { FlowerCard } from './FlowerCard';
import { Captures, useFlowerLabel, type BookPage } from './Yaku';

// Classify the actual felt, not the viewport. Ads, two rows of hand cards
// and the nearby status can all change how much room remains for play.
function measureFelt(element: HTMLElement | null) {
  if (!element || typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    // Compact mode changes the padding. Measuring the inner height would
    // switch back and forth on every frame for a 388–391px felt.
    const height = entry.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight;
    element.dataset.density = height < 220 ? 'short' : height < 392 ? 'compact' : 'normal';
  });
  observer.observe(element, { box: 'border-box' });
  return () => observer.disconnect();
}

// Let modern engines size the cards in the same layout pass as the
// banner or rotation. Older WebViews still need the measured dimensions.
function measureCards(element: HTMLElement | null) {
  if (globalThis.CSS?.supports?.('(container-type: size) and (width: 1cqw)')) return;
  return measurePlaySpace(element);
}

interface Props {
  s: Table;
  opponent: string;
  canAct: boolean;
  onBack?: () => void;
  onChoose: (card: number) => void;
  showBook: (page: BookPage) => void;
  result?: ReactNode;
}

export function FlowerTable({ s, opponent, canAct, onBack, onChoose, showBook, result }: Props) {
  const { t } = useSettings();
  const label = useFlowerLabel();
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const seat = s.seat;
  const other = opposite(seat);
  const rival = s.taken[other];
  const picking = isPicking(s) && s.turn === seat;
  const myHand = s.turn === seat && s.phase === 'hand';
  const offer = s.phase === 'offer' && s.turn === seat;
  const preview = myHand && selected !== null && s.hand.includes(selected) ? selected : null;
  const target = s.pending ?? (myHand ? (preview ?? hover) : null);
  const available = target === null ? [] : matches(s.table, target);
  const status =
    preview !== null
      ? t('koiKoiConfirmCard')
      : picking
        ? t('koiKoiPick')
        : s.phase === 'draw'
          ? t('koiKoiDraw')
          : s.turn !== seat
            ? t('koiKoiOtherTurn', { name: opponent })
            : s.called
              ? t('koiKoiCalled', { name: opponent })
              : t('koiKoiLineYourTurn');
  function choose(action: number) {
    if (!canAct || s.turn !== seat) return;
    setSelected(null);
    onChoose(action);
    setHover(null);
  }
  // The reveal is a card awaiting a choice. A resolved card is already on
  // the table or in a captured pile, never show a second copy of it.
  const fieldSize = s.table.length + (s.pending !== null ? 1 : 0);
  const cards = Math.max(1, fieldSize);
  return (
    <div className={'ko-layout' + (offer ? ' ko-offer' : '')}>
      <header className="game-topbar">
        {onBack ? (
          <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={onBack}>
            <IconBack />
          </button>
        ) : null}
        <div className="tt-caption">
          {t('koiKoiRound', { n: s.round, total: s.rounds })}
          <small className="tt-score">
            <span>
              {opponent} {s.scores[other]}
            </span>
            <span>
              {t('matchReviewYou')} {s.scores[seat]}
            </span>
          </small>
        </div>
        <button
          className="btn btn-secondary ko-open"
          type="button"
          aria-haspopup="dialog"
          onClick={() => showBook('guide')}
        >
          {t('koiKoiView')}
        </button>
      </header>
      <section
        ref={measureFelt}
        className="ko-felt"
        aria-label={t('koiKoiTable')}
        data-both-scoring={points(rival) > 0 && points(s.taken[seat]) > 0}
      >
        <div className="ko-opponent">
          <span role="img" aria-label={t('koiKoiOtherHand', { name: opponent, n: s.otherCount })}>
            {Array.from({ length: s.otherCount }, (_, c) => (
              <i key={c} aria-hidden="true" />
            ))}
          </span>
          <span className="ko-deck" aria-label={t('koiKoiDraw')}>
            <i aria-hidden="true" />
            {s.deckCount}
          </span>
        </div>
        <Captures cards={rival} opponent={opponent} open={() => showBook(1)} />
        <div
          ref={measureCards}
          className="ko-field"
          style={
            {
              '--ko-count': cards,
              '--ko-half': Math.ceil(cards / 2),
            } as React.CSSProperties
          }
        >
          {s.pending !== null ? (
            <span role="img" aria-label={label(s.pending)} className="ko-reveal">
              <FlowerCard card={s.pending} />
            </span>
          ) : null}
          {s.table.map((c) => {
            const matched = available.includes(c);
            return (
              <button
                key={c}
                className={
                  'ko-card' + (matched ? ' ko-match' : '') + (s.latest === c ? ' ko-latest' : '')
                }
                type="button"
                disabled={!canAct || !picking || !matched}
                aria-label={label(c)}
                onClick={() => choose(c)}
              >
                <FlowerCard card={c} />
              </button>
            );
          })}
        </div>
        <Captures cards={s.taken[seat]} open={() => showBook(0)} />
      </section>
      <div className="ko-decision">
        {s.phase === 'round' ? (
          result
        ) : offer ? (
          <div className="tt-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canAct}
              onClick={() => choose(STOP)}
            >
              {t('koiKoiStop')} · {t('koiKoiValue', { n: points(s.taken[seat]) })}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!canAct}
              onClick={() => choose(CALL)}
            >
              {t('koiKoiCall')}
            </button>
          </div>
        ) : (
          <p role="status" className="ko-prompt">
            {status}
          </p>
        )}
      </div>
      <div
        ref={measureCards}
        className={'ko-hand' + (s.hand.length <= 6 ? ' ko-one-row' : '')}
        role="group"
        aria-label={t('koiKoiHandLabel')}
      >
        {s.hand.map((c) => {
          const canTake = matches(s.table, c).length > 0;
          return (
            <button
              key={c}
              type="button"
              disabled={!canAct || !myHand}
              className={'ko-card' + (canTake && myHand ? ' ko-ready' : '')}
              aria-label={label(c)}
              aria-pressed={preview === c}
              onFocus={() => setHover(c)}
              onBlur={() => setHover(null)}
              onMouseEnter={() => setHover(c)}
              onMouseLeave={() => setHover(null)}
              onClick={() => (preview === c ? choose(c) : setSelected(c))}
            >
              <FlowerCard card={c} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
