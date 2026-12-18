/**
 * Statistics per difficulty (docs/BINARY_BALANCE_RULES.md §10): games played,
 * games solved, fastest solve, total play time — plus how many days the daily
 * was solved. All local; there is no ranking to compare against, and no
 * streak, because none is kept (§10).
 */
import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { DIFFICULTIES, type Difficulty } from '../../game';
import { useBinaryBalance } from '../../state/GameContext';
import { dailiesSolved } from '../../state/statsLogic';
import { DIFFICULTY_KEY } from '../difficultyKey';

export function BinaryBalanceStatsScreen() {
  const { goHome, stats } = useBinaryBalance();
  const { t } = useSettings();

  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>

      <StatsBody>
        {DIFFICULTIES.map((difficulty: Difficulty) => {
          const bucket = stats[difficulty];
          return (
            <section key={difficulty} className="stats-section">
              <h2 className="stats-title">{t(DIFFICULTY_KEY[difficulty])}</h2>
              <dl className="stats-grid">
                <div className="stats-row">
                  <dt>{t('played')}</dt>
                  <dd>{bucket.played}</dd>
                </div>
                <div className="stats-row">
                  <dt>{t('cleared')}</dt>
                  <dd>{bucket.solved}</dd>
                </div>
                <div className="stats-row">
                  <dt>{t('bestTime')}</dt>
                  <dd>{bucket.bestSeconds === null ? '—' : formatDuration(bucket.bestSeconds)}</dd>
                </div>
                <div className="stats-row">
                  <dt>{t('totalTime')}</dt>
                  <dd>{formatDuration(bucket.totalPlaySeconds)}</dd>
                </div>
              </dl>
            </section>
          );
        })}

        <section className="stats-section">
          <h2 className="stats-title">{t('binaryBalanceDailySection')}</h2>
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('binaryBalanceDailiesSolved')}</dt>
              <dd>{dailiesSolved(stats)}</dd>
            </div>
          </dl>
        </section>
      </StatsBody>
    </div>
  );
}
