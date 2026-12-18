import { useSettings } from '@/state/SettingsContext';
import { GameHomeMenu } from '@/ui/components/GameHomeMenu';
import { GameHomeHeader } from '@/ui/components/GameHomeHeader';
import { GameArtwork } from '@/ui/components/GameArtwork';
import { IconChart, IconGrid } from '@/ui/components/icons';
import { LEVEL_COUNT } from '../../game/levels';
import { useBubblePop } from '../../state/GameContext';
import { clearedLevelCount } from '../../state/statsLogic';

/**
 * There is no suspended game to guard (no mid-run save —
 * docs/plans/2026-08-08-mahjong-bubble-ludo.md §Bubble Pop), so every entry
 * point is safe to tap.
 */
export function BubbleHomeScreen() {
  const { navigate, progress, startLevel, exitToCollection } = useBubblePop();
  const { t } = useSettings();
  // highestUnlocked can sit one past LEVEL_COUNT once the run is fully
  // cleared (it then means "cleared", not "unlocked" — see statsLogic.ts);
  // the button always names a real, playable level.
  const homeLevel = Math.min(progress.highestUnlocked, LEVEL_COUNT);

  return (
    <div className="screen home-screen illustrated-game-home">
      <GameHomeHeader gameId="bubble-pop" onBack={exitToCollection} />

      <div className="home-hero">
        <span className="game-home-artwork" aria-hidden="true">
          <GameArtwork id="bubble-pop" />
        </span>
        <h1 className="home-title">{t('bubbleName')}</h1>
        <p className="home-tagline">{t('tagline')}</p>
      </div>

      <GameHomeMenu>
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => startLevel(homeLevel)}
        >
          {t('modeLevel', { n: homeLevel })}
        </button>

        <nav className="home-chips">
          <button type="button" className="home-chip" onClick={() => navigate('levels')}>
            <IconGrid className="home-chip-icon" />
            <span>{t('levelsTitle')}</span>
            {/* How far up the hundred: levels cleared, a fraction with an end.
                The frontier may sit one past the last level, so it is capped. */}
            <span className="home-chip-count">
              {Math.min(clearedLevelCount(progress), LEVEL_COUNT)}/{LEVEL_COUNT}
            </span>
          </button>
          <button type="button" className="home-chip" onClick={() => navigate('stats')}>
            <IconChart className="home-chip-icon" />
            <span>{t('statistics')}</span>
          </button>
        </nav>

        <div className="home-links">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('tutorial')}>
            {t('howToPlay')}
          </button>
        </div>
      </GameHomeMenu>
    </div>
  );
}
