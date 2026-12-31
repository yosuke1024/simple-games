import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSettings } from '../../state/SettingsContext';
import { useDialogKeys } from '../useDialogDismiss';
import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconFirst,
  IconHistory,
  IconLast,
} from './icons';
import './match-review.css';

interface MatchReviewProps {
  /** The earliest known position can be a resumed game, not move zero. */
  first?: number;
  total: number;
  renderPosition: (ply: number) => { board: ReactNode; description: string; detail?: ReactNode };
}

interface ReviewOrigin {
  overlay: HTMLElement;
  trigger: HTMLButtonElement;
}

/** A secondary result action. Keep the original result, share, Club and ad
 * instances mounted, including their scroll position and one-time effects. */
export function MatchReviewAction(props: MatchReviewProps) {
  const { t } = useSettings();
  const [origin, setOrigin] = useState<ReviewOrigin | null>(null);
  if (props.total <= (props.first ?? 0)) return null;
  return (
    <>
      <button
        type="button"
        className="btn btn-secondary match-review-action"
        aria-haspopup="dialog"
        onClick={({ currentTarget: trigger }) => {
          const overlay = trigger.closest<HTMLElement>('.overlay-result');
          if (overlay) setOrigin({ overlay, trigger });
        }}
      >
        <IconHistory />
        {t('matchReview')}
      </button>
      {origin?.overlay.parentElement &&
        createPortal(
          <ReviewDialog {...props} origin={origin} onClose={() => setOrigin(null)} />,
          origin.overlay.parentElement,
        )}
    </>
  );
}

function ReviewDialog({
  first = 0,
  total,
  renderPosition,
  origin,
  onClose,
}: MatchReviewProps & { origin: ReviewOrigin; onClose: () => void }) {
  const { t } = useSettings();
  const card = useDialogKeys(onClose);
  const slider = useRef<HTMLInputElement>(null);
  const [ply, setPly] = useState(total);
  const { board, description, detail } = renderPosition(ply);
  const caption =
    ply === first ? t(first ? 'matchReviewResumed' : 'matchReviewStart') : description;
  const progress = t('matchReviewAt', { n: ply, total });

  useLayoutEffect(() => {
    const { overlay, trigger } = origin;
    overlay.setAttribute('inert', '');
    overlay.hidden = true;
    slider.current?.focus({ preventScroll: true });
    return () => {
      overlay.hidden = false;
      overlay.removeAttribute('inert');
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [origin]);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
    switch (event.key) {
      case 'Home':
        setPly(first);
        break;
      case 'End':
        setPly(total);
        break;
      case 'ArrowLeft':
        setPly((current) => Math.max(first, current - 1));
        break;
      case 'ArrowRight':
        setPly((current) => Math.min(total, current + 1));
        break;
      default:
        return;
    }
    event.preventDefault();
  };
  const steps = [
    { label: t('matchReviewFirst'), icon: IconFirst, target: first },
    { label: t('matchReviewPrevious'), icon: IconChevronLeft, target: ply - 1 },
    { label: t('matchReviewNext'), icon: IconChevronRight, target: ply + 1 },
    { label: t('matchReviewLast'), icon: IconLast, target: total },
  ];

  return (
    <div className="overlay match-review-overlay">
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-label={t('matchReview')}
        className="match-review"
        data-detail={detail ? true : undefined}
        onKeyDown={navigate}
      >
        <header className="match-review-header">
          <h2>{t('matchReview')}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label={t('matchReviewReturn')}
            onClick={onClose}
          >
            <IconClose />
          </button>
        </header>
        <div className="match-review-board">{board}</div>
        <div className="match-review-controls">
          <div className="match-review-caption" role="status" aria-atomic="true">
            <span>{caption}</span>
            <b aria-label={progress}>
              {ply} / {total}
            </b>
            {detail && <div className="match-review-detail">{detail}</div>}
          </div>
          <input
            ref={slider}
            type="range"
            aria-label={t('movesLabel')}
            aria-valuetext={ply === first ? caption : progress}
            min={first}
            max={total}
            value={ply}
            onChange={(event) => setPly(event.currentTarget.valueAsNumber)}
          />
          <div className="match-review-steps">
            {steps.map(({ label, icon: Icon, target }) => {
              const disabled = target < first || target > total || target === ply;
              return (
                <button
                  key={label}
                  type="button"
                  className="icon-btn"
                  aria-label={label}
                  title={label}
                  aria-disabled={disabled}
                  onClick={() => {
                    if (!disabled) setPly(target);
                  }}
                >
                  <Icon />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
