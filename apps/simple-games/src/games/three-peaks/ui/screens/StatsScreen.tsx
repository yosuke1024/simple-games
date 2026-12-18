import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useThreePeaks } from '../../state/GameContext';
export function ThreePeaksStatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useThreePeaks();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <dl className="stats-grid">
          <div className="stats-row">
            <dt>{t('played')}</dt>
            <dd>{stats.played}</dd>
          </div>
          <div className="stats-row">
            <dt>{t('threePeaksWins')}</dt>
            <dd>{stats.wins}</dd>
          </div>
          <div className="stats-row">
            <dt>{t('threePeaksBest')}</dt>
            <dd>{stats.bestRemaining ?? '—'}</dd>
          </div>
          <div className="stats-row">
            <dt>{t('totalTime')}</dt>
            <dd>{formatDuration(stats.totalPlaySeconds)}</dd>
          </div>
        </dl>
      </StatsBody>
    </div>
  );
}
