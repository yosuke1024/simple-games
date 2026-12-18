import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useDaifugo } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useDaifugo();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            {[
              { label: t('daifugoPlayed'), value: stats.played },
              { label: t('daifugoFinished'), value: stats.completed },
              { label: t('daifugoWins'), value: stats.wins },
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
          <h2 className="stats-title">{t('daifugoPlace')}</h2>
          <dl className="stats-grid">
            {stats.placements.map((n, i) => (
              <div className="stats-row" key={i}>
                <dt>{t('daifugoPlaceValue', { n: i + 1 })}</dt>
                <dd>{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
