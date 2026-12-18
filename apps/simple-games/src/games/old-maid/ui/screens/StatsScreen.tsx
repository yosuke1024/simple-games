import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useOldMaid } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useOldMaid();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            {[
              { label: t('oldMaidPlayed'), value: stats.played },
              { label: t('oldMaidFinished'), value: stats.completed },
              { label: t('oldMaidWins'), value: stats.wins },
              { label: t('totalTime'), value: formatDuration(stats.totalPlaySeconds) },
            ].map((row) => (
              <div className="stats-row" key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="stats-section">
          <h2 className="stats-title">{t('oldMaidPlace')}</h2>
          <dl className="stats-grid">
            {stats.placements.map((n, i) => (
              <div className="stats-row" key={i}>
                <dt>{t('oldMaidPlaceValue', { n: i + 1 })}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
