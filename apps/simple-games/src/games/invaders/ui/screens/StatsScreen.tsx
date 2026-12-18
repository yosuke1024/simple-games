import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useInvaders } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useInvaders();
  const facts = [
    [t('played'), stats.played],
    [t('cleared'), stats.cleared],
    [t('invadersBest'), stats.bestScore],
    [t('invadersBestStage'), stats.bestStage || '—'],
    [t('totalTime'), formatDuration(stats.totalPlaySeconds)],
  ];
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            {facts.map(([label, value]) => (
              <div className="stats-row" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
