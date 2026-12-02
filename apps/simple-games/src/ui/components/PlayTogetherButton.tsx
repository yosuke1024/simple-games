import { useSettings } from '@/state/SettingsContext';
import { useContext } from 'react';
import { OnlinePlayContext } from '../onlinePlayBridge';

export interface PlayTogetherProps {
  onPlayTogether?: () => void;
  playTogetherActive?: boolean;
}

/** Web advertises the app feature without loading or starting a connection. */
export function PlayTogetherButton({
  onPlayTogether,
  playTogetherActive = false,
}: PlayTogetherProps) {
  const { t } = useSettings();
  const openOnline = useContext(OnlinePlayContext);
  const appOnly = import.meta.env.MODE === 'web';
  if (!appOnly && !onPlayTogether && !openOnline) return null;
  return (
    <>
      {(appOnly || onPlayTogether) && (
        <button
          type="button"
          className={`btn btn-secondary btn-big${appOnly ? ' play-together-app-only' : ''}`}
          disabled={appOnly}
          onClick={appOnly ? undefined : onPlayTogether}
        >
          {t(!appOnly && playTogetherActive ? 'returnToTogether' : 'playTogether')}
          <span className="btn-note">
            {t(appOnly ? 'playTogetherAppOnlyNote' : 'playTogetherNote')}
          </span>
        </button>
      )}
      {!appOnly && openOnline && (
        <button type="button" className="btn btn-secondary btn-big" onClick={openOnline.open}>
          {t(openOnline.active ? 'onlineWaitingReturn' : 'onlinePlayEntry')}
          <span className="btn-note">{t('onlinePlayNote')}</span>
        </button>
      )}
    </>
  );
}
