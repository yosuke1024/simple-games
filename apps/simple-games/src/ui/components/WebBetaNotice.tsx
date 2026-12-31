/** Keep the reviewed save warning for browser previews without a channel badge. */
import { Capacitor } from '@capacitor/core';
import { GAMES, type GameId } from '../../app/registry';
import { useSettings } from '../../state/SettingsContext';

/** The save caveat, in the two languages a native reader has checked. */
const SAVE_NOTE = {
  en: 'Saved progress in this game may be reset by an update.',
  ja: 'このゲームの保存データは更新で消えることがあります。',
} as const;

export function WebBetaNotice({ gameId }: { gameId: GameId }) {
  const { locale } = useSettings();
  const game = GAMES.find((entry) => entry.id === gameId);
  if (game?.channel !== 'web-beta' || Capacitor.isNativePlatform()) return null;
  const note = locale === 'ja' ? SAVE_NOTE.ja : locale === 'en' ? SAVE_NOTE.en : null;
  return note ? <p className="web-beta-notice">{note}</p> : null;
}
