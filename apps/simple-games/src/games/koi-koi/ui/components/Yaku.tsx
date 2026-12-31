import { useMemo, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import { IconClose } from '@/ui/components/icons';
import { progress, points, yaku, kind, month, type Seat, type Session } from '../../game';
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
export function Made({ cards }: { cards: number[] }) {
  const { t } = useSettings();
  return (
    <div className="ko-made">
      {yaku(cards).map(({ name, points: n }) => (
        <span key={name}>
          {t(`koiKoiY_${name}`)} <b>{t('koiKoiValue', { n })}</b>
        </span>
      ))}
    </div>
  );
}
export function Yaku({ s, close }: { s: Session; close: () => void }) {
  const { t } = useSettings();
  const label = useFlowerLabel();
  const dialog = useDialogDismiss(close);
  const [seat, setSeat] = useState<Seat>(0);
  const cards = s.taken[seat];
  const rows = progress(cards).filter((r) => r.count < r.goal || r.points > 0);
  return (
    <div className="overlay">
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
        <div className="segmented tt-options">
          {([0, 1] as const).map((i) => (
            <button
              key={i}
              type="button"
              aria-pressed={seat === i}
              className={seat === i ? 'segment segment-active' : 'segment'}
              onClick={() => setSeat(i)}
            >
              {i === 0 ? t('matchReviewYou') : t('matchReviewCpu')} ·{' '}
              {t('koiKoiValue', { n: points(s.taken[i]) })}
            </button>
          ))}
        </div>
        {cards.length ? (
          <div className="ko-collected">
            {cards
              .slice()
              .sort((a, b) => a - b)
              .map((c) => (
                <span role="img" aria-label={label(c)} key={c}>
                  <FlowerCard card={c} />
                </span>
              ))}
          </div>
        ) : null}
        <ul>
          {rows.map((r) => (
            <li key={r.name} className={r.points ? 'ko-complete' : ''}>
              <div className="ko-goal">
                <strong>{t(`koiKoiY_${r.name}`)}</strong>
                <span>
                  {r.count} / {r.goal}
                </span>
                <strong>
                  {t('koiKoiValue', { n: r.points || r.value })}
                  {!r.points && r.cards.length > 5 ? '+' : ''}
                </strong>
              </div>
              {r.cards.length <= 5 ? (
                <div className="ko-targets">
                  {r.cards.map((c) => (
                    <span
                      key={c}
                      className={
                        cards.includes(c)
                          ? 'ko-owned'
                          : s.taken[seat === 0 ? 1 : 0].includes(c)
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
          ))}
        </ul>
        <button type="button" className="btn btn-secondary" onClick={close}>
          {t('close')}
        </button>
      </div>
    </div>
  );
}
