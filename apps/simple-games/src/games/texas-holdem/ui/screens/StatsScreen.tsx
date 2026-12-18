import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useTexasHoldem } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useTexasHoldem();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            {[
              { label: t('texasHoldemPlayed'), value: stats.played },
              { label: t('texasHoldemFinished'), value: stats.completed },
              { label: t('texasHoldemWins'), value: stats.wins },
              { label: t('texasHoldemDraws'), value: stats.draws },
              { label: t('totalTime'), value: formatDuration(stats.totalPlaySeconds) },
            ].map((row) => (
              <div className="stats-row" key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
