import { useId, useState, type Ref } from 'react';
import { BASIC_CAPACITY } from '../api/managed';
import type { ManagedPass, PassPrices } from './useManagedPass';
import type { T } from './common';

export type PassChoice = 'week' | 'short' | 'annual';
type Props = {
  t: T;
  disabled: boolean;
  onChoose: (choice: PassChoice) => void;
};

export function ManagedPassOptions({
  t,
  disabled,
  onChoose,
  extending = false,
  expanded,
  onToggle,
  prices,
  onRetry,
  selection,
  selectionRef,
}: Props & {
  extending?: boolean;
  expanded: boolean;
  onToggle: () => void;
  prices: PassPrices | null;
  onRetry: () => void;
  selection?: PassChoice;
  selectionRef?: Ref<HTMLButtonElement>;
}) {
  const listId = useId();
  const options: [PassChoice, string, string | null | undefined][] = [
    ['week', t('clubWeekTitle'), prices?.weekPrice],
    ['short', t('clubShortTitle'), prices?.shortPrice],
    ['annual', t('clubPassTitle', { months: 12 }), prices?.price],
  ];
  const available = options.filter(([, , price]) => !!price);
  const unavailable = !!prices && available.length === 0;
  const missing = selection && !available.some(([choice]) => choice === selection);
  return (
    <div className="club-pass-options">
      <button
        type="button"
        className="club-pass-toggle"
        aria-expanded={expanded}
        aria-controls={listId}
        disabled={disabled}
        onClick={onToggle}
      >
        <span>
          <strong>{t(extending ? 'clubPassExtend' : 'clubPassEntry')}</strong>
          {!extending ? (
            <span className="club-quiet">{t('clubPassCapacity', { ...BASIC_CAPACITY })}</span>
          ) : null}
        </span>
      </button>
      <div id={listId} hidden={!expanded}>
        {expanded && !prices ? (
          <p className="club-quiet" role="status">
            {t('clubLoading')}
          </p>
        ) : null}
        {expanded && available.length > 0 ? (
          <div className="club-pass-prices">
            {available.map(([choice, title, price]) => (
              <button
                type="button"
                key={choice}
                disabled={disabled}
                ref={selection === choice ? selectionRef : undefined}
                onClick={() => onChoose(choice)}
              >
                <span>{title}</span> <span>{price}</span>
              </button>
            ))}
          </div>
        ) : null}
        {expanded && prices && (prices.partialPrices || unavailable || missing) ? (
          <p className="club-quiet" role="status">
            {t(unavailable ? 'clubPassStoreUnavailable' : 'clubPassMissingPrice')}
          </p>
        ) : null}
        {expanded && (prices?.partialPrices || unavailable) ? (
          <button type="button" className="btn btn-ghost" disabled={disabled} onClick={onRetry}>
            {t('clubPassRetry')}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Browsing reads prices only. Selecting a term starts owner setup and
 * rechecks the server and store. Only an explicit confirmation can start payment. */
export function FirstPassOptions({
  previewPrices,
  ...props
}: Props & Pick<ManagedPass, 'previewPrices'>) {
  const [expanded, setExpanded] = useState(false);
  const [prices, setPrices] = useState<PassPrices | null>(null);
  const [reading, setReading] = useState(false);
  const read = async () => {
    if (reading) return;
    setReading(true);
    try {
      setPrices(await previewPrices());
    } catch {
      setPrices({ price: null });
    } finally {
      setReading(false);
    }
  };
  return (
    <ManagedPassOptions
      {...props}
      prices={reading ? null : prices}
      expanded={expanded}
      onToggle={() => {
        if (!expanded && !prices) void read();
        setExpanded(!expanded);
      }}
      onRetry={() => void read()}
    />
  );
}
