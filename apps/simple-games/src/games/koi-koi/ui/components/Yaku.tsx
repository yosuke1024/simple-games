import { useMemo, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import { IconChevronRight, IconClose } from '@/ui/components/icons';
import {
  progress,
  points,
  yaku,
  kind,
  month,
  opposite,
  type Seat,
  type Session,
  type Yaku as YakuName,
} from '../../game';
import { FlowerCard } from './FlowerCard';

const categories = {
  light: 'koiKoiLight',
  seed: 'koiKoiSeed',
  ribbon: 'koiKoiRibbon',
  plain: 'koiKoiPlain',
} as const;

export function useFlowerLabel() {
  const { t, locale } = useSettings();
  const months = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2020, i, 1))));
  }, [locale]);
  return (card: number) => months[month(card) - 1]! + ' · ' + t(categories[kind(card)]);
}

export function Made({
  cards,
  selected,
  select,
}: {
  cards: number[];
  selected?: YakuName;
  select?: (name: YakuName) => void;
}) {
  const { t } = useSettings();
  return (
    <span className="ko-made">
      {yaku(cards).map(({ name, points: n }) => {
        const badge = (
          <>
            {t(`koiKoiY_${name}`)} <b>{t('koiKoiValue', { n })}</b>
          </>
        );
        return select ? (
          <button
            type="button"
            key={name}
            aria-pressed={selected === name}
            onClick={() => select(name)}
          >
            {badge}
          </button>
        ) : (
          <span key={name}>{badge}</span>
        );
      })}
    </span>
  );
}

function groups(cards: number[]) {
  return (['light', 'seed', 'ribbon', 'plain'] as const)
    .map((type) => ({
      type,
      cards: cards.filter((c) => kind(c) === type).sort((a, b) => a - b),
    }))
    .filter((group) => group.cards.length);
}

export function Captures({ cards, open }: { cards: number[]; open: () => void }) {
  const { t } = useSettings();
  const made = yaku(cards);
  const scoring = new Set(made.flatMap((row) => row.cards));
  return (
    <button type="button" className="ko-taken" aria-haspopup="dialog" onClick={open}>
      <span className="ko-tally">
        <span className="ko-earned" aria-live="polite" aria-atomic="true">
          <strong>
            {t('matchReviewYou')} · {t('koiKoiValue', { n: points(cards) })}
          </strong>
          {made.length ? (
            <Made cards={cards} />
          ) : (
            <span className="ko-none">{t('koiKoiNoYaku')}</span>
          )}
        </span>
        <span className="ko-more">
          {t('koiKoiCaptured', { n: cards.length })}
          <IconChevronRight />
        </span>
      </span>
      {cards.length ? (
        <span className="ko-rack" aria-hidden="true">
          {groups(cards).flatMap((group) =>
            group.cards.map((card, i) => (
              <span
                key={card}
                className={
                  'ko-capture' +
                  (i === 0 ? ' ko-first' : '') +
                  (scoring.has(card) ? ' ko-scoring' : '')
                }
              >
                <FlowerCard card={card} />
              </span>
            )),
          )}
        </span>
      ) : null}
    </button>
  );
}

export type BookPage = Seat | 'guide';

function Combinations({ s, page }: { s: Session; page: BookPage }) {
  const { t } = useSettings();
  const label = useFlowerLabel();
  const guide = page === 'guide';
  const cards = guide ? [] : s.taken[page];
  const other = guide ? [] : s.taken[opposite(page)];
  const rows = progress(cards).filter((row) => guide || row.count < row.goal);
  return (
    <>
      <h3>{guide ? t('koiKoiGuide') : t('koiKoiProgress')}</h3>
      {guide ? <p className="ko-rule">{t('koiKoiLightRule')}</p> : null}
      <ul>
        {rows.map((r) => {
          const increasing = r.name === 'seeds' || r.name === 'ribbons' || r.name === 'plain';
          return (
            <li key={r.name}>
              {guide && r.name === 'seeds' ? (
                <p className="ko-rule">{t('koiKoiExtraRule')}</p>
              ) : null}
              <div className="ko-goal">
                <strong>{t(`koiKoiY_${r.name}`)}</strong>
                <span>{guide ? t('koiKoiCount', { n: r.goal }) : r.count + ' / ' + r.goal}</span>
                <strong>
                  {t('koiKoiValue', { n: r.value })}
                  {increasing ? '+' : ''}
                </strong>
              </div>
              {!increasing ? (
                <div className="ko-targets">
                  {r.cards.map((c) => (
                    <span
                      key={c}
                      className={
                        guide
                          ? 'ko-example-card'
                          : cards.includes(c)
                            ? 'ko-owned'
                            : other.includes(c)
                              ? 'ko-missed'
                              : ''
                      }
                      role="img"
                      aria-label={label(c)}
                    >
                      <FlowerCard card={c} />
                    </span>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Breakdown({ cards }: { cards: number[] }) {
  const { t } = useSettings();
  const label = useFlowerLabel();
  const [selected, setSelected] = useState<YakuName>();
  const made = yaku(cards);
  const focus = selected ? made.filter((r) => r.name === selected) : made;
  const select = (name: YakuName) =>
    setSelected((current) => (name === current ? undefined : name));
  return (
    <>
      <div className="ko-breakdown">
        <h3>
          {t('koiKoiMade')} <strong>{t('koiKoiValue', { n: points(cards) })}</strong>
        </h3>
        {made.length ? (
          <Made cards={cards} selected={selected} select={made.length > 1 ? select : undefined} />
        ) : (
          <p className="ko-empty">{t('koiKoiNoYaku')}</p>
        )}
        {made.length > 1 ? <p className="ko-tip">{t('koiKoiShowCards')}</p> : null}
      </div>
      <h3>{t('koiKoiCaptured', { n: cards.length })}</h3>
      {groups(cards).map((group) => (
        <div className="ko-group" key={group.type}>
          <h4>
            {t(categories[group.type])} <span>{t('koiKoiCount', { n: group.cards.length })}</span>
          </h4>
          <div className="ko-collected">
            {group.cards.map((c) => {
              const names = focus
                .filter((r) => r.cards.includes(c))
                .map((r) => t(`koiKoiY_${r.name}`));
              return (
                <span
                  key={c}
                  role="img"
                  aria-label={[label(c), ...names].join(' · ')}
                  className={names.length ? 'ko-highlight' : selected ? 'ko-dim' : undefined}
                >
                  <FlowerCard card={c} />
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

export function Yaku({ s, close, initial }: { s: Session; close: () => void; initial: BookPage }) {
  const { t } = useSettings();
  const dialog = useDialogDismiss(close);
  const [page, setPage] = useState<BookPage>(initial);
  return (
    <div className="overlay ko-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('koiKoiView')}
        ref={dialog}
        className="dialog ko-book"
      >
        <div className="ko-book-title">
          <h2 className="dialog-title">{t('koiKoiView')}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('close')}
            onClick={close}
            autoFocus
          >
            <IconClose />
          </button>
        </div>
        <div className="segmented tt-options" role="group" aria-label={t('koiKoiView')}>
          {([0, 1, 'guide'] as const).map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={page === i}
              className={page === i ? 'segment segment-active' : 'segment'}
              onClick={() => setPage(i)}
            >
              {i === 'guide' ? (
                t('koiKoiGuide')
              ) : (
                <>
                  {i === 0 ? t('matchReviewYou') : t('matchReviewCpu')} ·{' '}
                  {t('koiKoiValue', { n: points(s.taken[i]) })}
                </>
              )}
            </button>
          ))}
        </div>
        <div key={page} className="ko-book-body" tabIndex={0}>
          {page !== 'guide' ? <Breakdown cards={s.taken[page]} /> : null}
          <Combinations s={s} page={page} />
          <button type="button" className="btn btn-secondary" onClick={close}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
