import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { MODES } from '../../game';
import { usePaddleRally } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings(),
    { stats, goHome } = usePaddleRally();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        {MODES.map((mode) => (
          <section className="stats-section" key={mode}>
            <h2 className="stats-title">{t(`paddleRallyMode_${mode}`)}</h2>
            <dl className="stats-grid">
              <div className="stats-row">
                <dt>{t('played')}</dt>
                <dd>{stats[mode].played}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('paddleRallyWins')}</dt>
                <dd>{stats[mode].wins}</dd>
              </div>
              <div className="stats-row">
                <dt>{t('paddleRallyLosses')}</dt>
                <dd>{stats[mode].losses}</dd>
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
