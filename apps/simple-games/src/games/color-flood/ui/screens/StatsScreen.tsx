import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { SIZES } from '../../game';
import { useColorFlood } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useColorFlood();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        {SIZES.map((size) => (
          <section className="stats-section" key={size}>
            <h2 className="stats-title">
              {size} × {size}
            </h2>
            <dl className="stats-grid">
              <div className="stats-row">
                <dt>{t('played')}</dt>
                <dd>{stats.boards[size].played}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('cleared')}</dt>
                <dd>{stats.boards[size].completed}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('colorFloodBest')}</dt>
                <dd>{stats.boards[size].best ?? '—'}</dd>
              </div>
            </dl>
          </section>
        ))}
        <section className="stats-section">
          <dl className="stats-grid">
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
