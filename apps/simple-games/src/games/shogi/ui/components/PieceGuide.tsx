import { useSettings } from '@/state/SettingsContext';
import { IconClose } from '@/ui/components/icons';
import { useDialogDismiss } from '@/ui/useDialogDismiss';
import { base, movementPattern } from '../../game/position';
import { Piece, usePieceName } from './ShogiBoard';

const kinds = [1, 2, 3, 4, 5, 8, 6, 7, 9, 10, 11, 12, 14, 15];

/** A 5×5 view from the player's side. The rules provide the vectors, so a
 * knight leaps two ranks while a lance has one unbroken ray. */
export function Pattern({ kind }: { kind: number }) {
  return (
    <span className="sh-pattern" aria-hidden="true">
      <svg viewBox="-50 -50 100 100">
        {[-30, -10, 10, 30].map((a) => (
          <path
            key={a}
            d={'M' + a + ' -50v100M-50 ' + a + 'h100'}
            stroke="#946436"
            strokeOpacity=".32"
            fill="none"
          />
        ))}
        {movementPattern(kind).map(({ dx, dy, slide }) =>
          slide ? (
            <g
              key={dx + ':' + dy}
              transform={'rotate(' + (Math.atan2(dy, dx) * 180) / Math.PI + ')'}
            >
              <path d={'M13 0H' + (dx && dy ? 55 : 39)} stroke="#23543c" strokeWidth="4" />
              <path
                d="M-10 -7L0 0L-10 7Z"
                transform={'translate(' + (dx && dy ? 60 : 44) + ')'}
                fill="#23543c"
              />
            </g>
          ) : (
            <circle key={dx + ':' + dy} cx={dx * 20} cy={dy * 20} r="5.6" fill="#23543c" />
          ),
        )}
      </svg>
      <Piece piece={kind} />
    </span>
  );
}

export function PieceGuide({ selected, close }: { selected: number; close: () => void }) {
  const { t } = useSettings();
  const name = usePieceName();
  const dialog = useDialogDismiss(close);
  const order = selected
    ? kinds
        .filter((k) => base(k) === base(selected))
        .concat(kinds.filter((k) => base(k) !== base(selected)))
    : kinds;
  return (
    <div className="overlay sh-guide-overlay">
      <div
        className="dialog sh-guide"
        role="dialog"
        aria-modal="true"
        aria-label={t('shogiGuide')}
        ref={dialog}
      >
        <div className="sh-guide-head">
          <h2 className="dialog-title">{t('shogiGuide')}</h2>
          <button
            type="button"
            autoFocus
            className="icon-btn"
            aria-label={t('close')}
            onClick={close}
          >
            <IconClose />
          </button>
        </div>
        <p className="tt-note">{t('shogiGuideHint')}</p>
        <div className="sh-guide-body" tabIndex={0}>
          {order.map((kind) => (
            <div
              className={'sh-guide-entry' + (Math.abs(selected) === kind ? ' sh-active' : '')}
              key={kind}
            >
              <Pattern kind={kind} />
              <span>{name(kind)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
