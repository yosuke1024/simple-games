import { useLayoutEffect, useRef } from 'react';
import { useSettings } from '../state/SettingsContext';
import { preventRepeatActivation } from '../ui/keyboard';

interface Props {
  clubName: string;
  gameTitle: string;
  needsAttention: boolean;
  onReturn: () => void;
}

/** Only mounted while a retained room is out of view. The row includes
 * the safe area. Its measured height replaces the ordinary top inset of
 * any game below, including after rotation or a change of language. */
export function OnlineSessionReturn({ clubName, gameTitle, needsAttention, onReturn }: Props) {
  const { t } = useSettings();
  const bar = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const row = bar.current;
    const shell = row?.parentElement;
    if (!row || !shell) return;
    const measure = () => {
      shell.style.setProperty(
        '--sg-play-top',
        Math.ceil(row.getBoundingClientRect().height) + 'px',
      );
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(row);
    return () => {
      observer?.disconnect();
      shell.style.removeProperty('--sg-play-top');
    };
  }, []);

  return (
    <aside ref={bar} className="online-session-return" role="status">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onReturn}
        onKeyDownCapture={preventRepeatActivation}
      >
        <strong>
          <span>{clubName}</span>
          <span> · {gameTitle}</span>
        </strong>
        {/* Share a grid cell so an arrival never moves the board under a finger. */}
        <span aria-hidden={needsAttention}>{t('onlineWaitingReturn')}</span>
        <span aria-hidden={!needsAttention}>{t('onlineArrivalReturn')}</span>
      </button>
    </aside>
  );
}
