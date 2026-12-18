import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useBunnyHop } from '../../state/GameContext';

/**
 * Statistics (docs/BUNNY_HOP_RULES.md §9): counts, one best score, and totals.
 * No streak. Everything here is local — there is no ranking to compare
 * against, and no leaderboard to put a name into.
 */
export function BunnyStatsScreen() {
  const { goHome, stats } = useBunnyHop();
  const { t } = useSettings();

  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>

      <StatsBody>
        <section className="stats-section">
          <h2 className="stats-title">{t('statistics')}</h2>
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('bunnyBestScore')}</dt>
              <dd>{stats.bestScore}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('played')}</dt>
              <dd>{stats.played}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('bunnyObstaclesPassed')}</dt>
              <dd>{stats.obstaclesPassed}</dd>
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
