import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useFallingBlocks } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useFallingBlocks();
  const facts = [
    { label: t('played'), value: stats.played },
    { label: t('fallingBlocksBest'), value: stats.bestScore },
    { label: t('fallingBlocksLines'), value: stats.linesCleared },
    { label: t('totalTime'), value: formatDuration(stats.totalPlaySeconds) },
  ];
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <dl className="stats-grid">
            {facts.map((fact) => (
              <div className="stats-row" key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
