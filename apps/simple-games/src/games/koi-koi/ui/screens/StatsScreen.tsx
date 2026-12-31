import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useKoiKoi } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useKoiKoi();

  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('played')}</dt>
              <dd>{stats.won + stats.draw + stats.lost}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('koiKoiWins')}</dt>
              <dd>{stats.won}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('koiKoiDraws')}</dt>
              <dd>{stats.draw}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('koiKoiLosses')}</dt>
              <dd>{stats.lost}</dd>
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
