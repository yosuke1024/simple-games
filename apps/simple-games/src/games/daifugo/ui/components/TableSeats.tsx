import type { CSSProperties } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { type Seat } from '../../game';
import { CardBack } from './CardFace';
export function TableSeats({
  session,
  source,
  names,
  perspective = 0,
  activeSeat = session.turn,
}: {
  session: {
    turn: number;
    status: string;
    hands: readonly { length: number }[];
    order: readonly number[];
    passed: readonly number[];
  };
  names?: readonly string[];
  perspective?: number;
  source?: number;
  activeSeat?: number;
}) {
  const { t } = useSettings();
  return (
    <div className="sg-four-opponents" aria-label={t('daifugoOpponents')}>
      {[1, 2, 3]
        .map((offset) => (offset + perspective) % 4)
        .map((seat) => {
          const place = session.order.indexOf(seat as Seat);
          const resting = session.passed.includes(seat as Seat);
          const count = session.hands[seat]!.length;
          const active = activeSeat === seat && session.status === 'playing';
          const backs = Math.min(count, 5);
          return (
            <div
              key={seat}
              className={`sg-four-seat ${active ? 'sg-four-seat-active' : ''} ${place >= 0 || resting ? 'is-resting' : ''} ${source === seat ? 'is-source' : ''}`}
              aria-current={active ? 'true' : undefined}
            >
              <div className="sg-four-seat-fan" aria-hidden="true">
                {Array.from({ length: backs }, (_, i) => (
                  <span
                    key={i}
                    className="sg-four-seat-back"
                    style={
                      {
                        '--fan-x': `${(i - (backs - 1) / 2) * 10}px`,
                        '--fan-angle': `${(i - (backs - 1) / 2) * 12}deg`,
                      } as CSSProperties
                    }
                  >
                    <CardBack />
                  </span>
                ))}
                {!count ? <span className="sg-four-seat-finished">✓</span> : null}
              </div>
              <span className="sg-four-seat-name">
                {names?.[seat] ?? t('daifugoCpu', { n: seat })}
              </span>
              <span className="sg-four-seat-cards">{t('daifugoCards', { n: count })}</span>
              {place >= 0 ? (
                <span className="df-seat-state">{t('daifugoPlaceValue', { n: place + 1 })}</span>
              ) : resting ? (
                <span className="df-seat-state">{t('daifugoPass')}</span>
              ) : null}
            </div>
          );
        })}
    </div>
  );
}
