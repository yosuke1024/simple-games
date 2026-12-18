import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { MODES } from '../../game';
import { useChainTerritory } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useChainTerritory();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        {MODES.map((mode) => (
          <section className="stats-section" key={mode}>
            <h2 className="stats-title">{t(`chainTerritoryMode_${mode}`)}</h2>
            <dl className="stats-grid">
              <div className="stats-row">
                <dt>{t('played')}</dt>
                <dd>{stats.boards[mode].played}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('chainTerritoryWins')}</dt>
                <dd>{stats.boards[mode].completed}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('chainTerritoryBest')}</dt>
                <dd>{stats.boards[mode].best ?? '—'}</dd>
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
