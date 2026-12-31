import { courses, total, signed } from '../../game/round';
import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { StatsBody } from '@/ui/components/StatsBody';
import { formatDuration } from '@/ui/format';
import { useMiniGolf } from '../../state/GameContext';
export function StatsScreen() {
  const { t } = useSettings();
  const { stats, goHome } = useMiniGolf();
  const dates = Object.keys(stats.daily).sort().reverse();
  return (
    <div className="screen stats-screen">
      <GameSectionHeader onBack={goHome}>{t('statistics')}</GameSectionHeader>
      <StatsBody>
        <section className="stats-section">
          <h2 className="stats-title">{t('miniGolfBest')}</h2>
          <dl className="stats-grid">
            {courses.map((course, i) => {
              const best = stats.courseBest[i];
              return (
                <div className="stats-row" key={course.name}>
                  <dt>{t(course.name)}</dt>
                  <dd>
                    {best === undefined
                      ? '—'
                      : t('miniGolfShots', { n: best }) +
                        ' (' +
                        signed(best - total(course.pars)) +
                        ')'}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
        <section className="stats-section">
          <dl className="stats-grid">
            <div className="stats-row">
              <dt>{t('miniGolfCourses')}</dt>
              <dd>{Object.keys(stats.courseBest).length} / 3</dd>
            </div>
            <div className="stats-row">
              <dt>{t('cleared')}</dt>
              <dd>{stats.completed}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('dailyChallenge')}</dt>
              <dd>{dates.length}</dd>
            </div>
            <div className="stats-row">
              <dt>{t('totalTime')}</dt>
              <dd>{formatDuration(stats.totalPlaySeconds)}</dd>
            </div>
          </dl>
        </section>
        {dates.length ? (
          <section className="stats-section">
            <h2 className="stats-title">{t('dailyChallenge')}</h2>
            <dl className="stats-grid">
              {dates.map((date) => (
                <div key={date} className="stats-row">
                  <dt>{date}</dt>
                  <dd>{t('miniGolfShots', { n: stats.daily[date]! })}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </StatsBody>
    </div>
  );
}
