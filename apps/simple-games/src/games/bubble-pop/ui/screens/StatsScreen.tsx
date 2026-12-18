import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { LEVEL_COUNT } from '../../game/levels';
import { useBubblePop } from '../../state/GameContext';
import { clearedLevelCount } from '../../state/statsLogic';

/**
 * Statistics (docs/plans/2026-08-08-mahjong-bubble-ludo.md §Bubble Pop):
 * counts and totals. No score and no streak. Everything here is local —
 * there is no ranking to compare against.
 */
export function BubbleStatsScreen() {
  const { goHome, stats, progress } = useBubblePop();
  const { t } = useSettings();

  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>

      <StatsBody>
        <section className="stats-section">
          <h2 className="stats-title">{t('levelsTitle')}</h2>
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('reachedLevel')}</dt>
              {/* highestUnlocked can be LEVEL_COUNT+1 once fully cleared
                  (see statsLogic.ts); the reached-level display always
                  names a real level. */}
              <dd>{Math.min(progress.highestUnlocked, LEVEL_COUNT)}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('levelsCleared')}</dt>
              <dd>{clearedLevelCount(progress)}</dd>
            </div>
          </dl>
        </section>

        <section className="stats-section">
          <h2 className="stats-title">{t('statistics')}</h2>
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('played')}</dt>
              <dd>{stats.played}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('cleared')}</dt>
              <dd>{stats.cleared}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('totalTime')}</dt>
              <dd>{formatDuration(stats.totalPlaySeconds)}</dd>
            </div>
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
