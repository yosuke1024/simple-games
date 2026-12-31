import { useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { GameSectionHeader } from '@/ui/components/GameSectionHeader';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { useMiniGolf } from '../../state/GameContext';
import { unlocked } from '../../storage/schemas';
import { courses, signed, total } from '../../game/round';

export function LevelsScreen() {
  const { t } = useSettings();
  const { goHome, sessions, stats, startRound, practice, resumeGame } = useMiniGolf();
  const saved = sessions.level?.status === 'playing' ? sessions.level : null;
  const [pending, setPending] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  return (
    <div className="screen levels-screen">
      <GameSectionHeader onBack={goHome}>{t('miniGolfCourses')}</GameSectionHeader>
      <div className="level-grid-scroll" inert={pending !== null}>
        <div className="mg-courses">
          <p>{t('miniGolfGoal')}</p>
          {courses.map((c, i) => {
            const locked = i > unlocked(stats);
            const best = stats.courseBest[i];
            const par = total(c.pars);
            const resume = saved?.round?.index === i;
            return (
              <section className="mg-course-card" key={c.name} data-course={i}>
                <div className="mg-course-heading">
                  <span aria-hidden="true">0{i + 1}</span>
                  <div>
                    <h2>{t(c.name)}</h2>
                    <small>
                      {t(c.difficulty)} · {t('miniGolfPar', { n: par })}
                    </small>
                  </div>
                </div>
                {locked ? (
                  <p>{t('miniGolfUnlock', { name: t(courses[i - 1]!.name) })}</p>
                ) : (
                  <>
                    {best !== undefined && (
                      <p>
                        {t('miniGolfBest')} · {t('miniGolfShots', { n: best })} (
                        {signed(best - par)})
                      </p>
                    )}
                    <div className="mg-course-actions">
                      <button
                        className="btn btn-primary"
                        type="button"
                        onClick={() =>
                          resume ? resumeGame('level') : saved ? setPending(i) : startRound(i)
                        }
                      >
                        {resume
                          ? t('resume') +
                            ' · ' +
                            t('miniGolfHole', { n: saved.round!.scores.length + 1 })
                          : t('miniGolfRound')}
                      </button>
                      <button
                        className="btn btn-secondary"
                        type="button"
                        aria-expanded={expanded === i}
                        onClick={() => setExpanded(expanded === i ? null : i)}
                      >
                        {t('miniGolfPractice')}
                      </button>
                    </div>
                    {expanded === i && (
                      <div className="mg-practice-grid">
                        {c.pars.map((n, h) => (
                          <button
                            type="button"
                            key={h}
                            aria-label={
                              t('miniGolfHole', { n: h + 1 }) + ' · ' + t('miniGolfPar', { n })
                            }
                            onClick={() => practice(i, h)}
                          >
                            {h + 1}
                            <small>{t('miniGolfPar', { n })}</small>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </div>
      <ConfirmDialog
        open={pending !== null}
        title={t('confirmNewGameTitle')}
        body={t('confirmNewGameBody')}
        cancelLabel={t('cancel')}
        confirmLabel={t('confirm')}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          if (pending !== null) startRound(pending);
        }}
      />
    </div>
  );
}
