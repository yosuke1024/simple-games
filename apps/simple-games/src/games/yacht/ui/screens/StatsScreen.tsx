import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useYacht } from '../../state/GameContext';
import { averageScore } from '../../state/statsLogic';

/**
 * Statistics (docs/YACHT_RULES.md §7): one record for the whole match, and
 * total time. No streak — there is nothing here that punishes a day off.
 * Everything is local; there is no ranking, only your own record against the
 * one CPU.
 */
export function YachtStatsScreen() {
  const { goHome, stats } = useYacht();
  const { t } = useSettings();
  const average = averageScore(stats);

  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>

      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('played')}</dt>
              <dd>{stats.played}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('yachtWins')}</dt>
              <dd>{stats.wins}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('yachtLosses')}</dt>
              <dd>{stats.losses}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('yachtDraws')}</dt>
              <dd>{stats.draws}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('yachtBestScore')}</dt>
              <dd>{stats.bestScore ?? '—'}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('yachtAverage')}</dt>
              <dd>{average ?? '—'}</dd>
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
