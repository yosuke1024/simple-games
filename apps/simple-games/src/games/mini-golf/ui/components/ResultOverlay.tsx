import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';

import { boardDigestOf } from '../../game/challenge';
import { courses, total, signed, relative, HOLES, scoreName } from '../../game/round';
import { Scorecard } from './Scorecard';
import { type Session } from '../../game';
import { useMiniGolf } from '../../state/GameContext';
import { todayKey } from '../../storage/gamePersistence';

export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.status === 'won');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const { begin, advance, practice, goHome, stats } = useMiniGolf();
  const resultCard = useResultFocus(true, goHome);
  const { round } = s;
  const index = round?.index ?? courses.findIndex((c) => c.levels.some((n) => n === s.level));
  const course = courses[index];
  const training = s.mode === 'practice';
  const hole = round?.scores.length ?? course?.levels.findIndex((n) => n === s.level) ?? -1;
  const scores = round ? [...round.scores, s.strokes] : [];
  const finished = scores.length === HOLES;
  const next = round && !finished;
  const par = course?.pars[hole];
  const diff = par === undefined ? 0 : s.strokes - par;
  const name = scoreName(diff);
  const title = finished
    ? t(course!.name)
    : s.strokes === 1
      ? t('miniGolfAce')
      : (round || training) && name
        ? t(name)
        : t('miniGolfFinish');
  const best = s.dailyDate ? stats.daily[s.dailyDate] : stats.best[s.level];
  const details =
    round || training
      ? [
          {
            label: t('miniGolfHole', { n: hole + 1 }) + ' · ' + t('miniGolfPar', { n: par! }),
            value: t('miniGolfShots', { n: s.strokes }) + ' (' + signed(diff) + ')',
          },
          ...(round
            ? [
                {
                  label:
                    t('miniGolfTotal') +
                    ' · ' +
                    t('miniGolfPar', { n: total(course!.pars.slice(0, scores.length)) }),
                  value:
                    t('miniGolfShots', { n: total(scores) }) +
                    ' (' +
                    signed(relative(index, scores)) +
                    ')',
                },
              ]
            : []),
          ...(finished
            ? [
                {
                  label: t('miniGolfBest'),
                  value: t('miniGolfShots', { n: stats.courseBest[index]! }),
                },
              ]
            : []),
        ]
      : [
          {
            label: t('levelsTitle'),
            value: s.mode === 'daily' ? t('modeDaily') : t('miniGolfHole', { n: s.level }),
          },
          { label: t('score'), value: t('miniGolfShots', { n: s.strokes }) },
          { label: t('miniGolfBest'), value: t('miniGolfShots', { n: best ?? s.strokes }) },
        ];
  return (
    <div className="overlay overlay-result">
      <div
        className={'dialog result result-clear' + (finished ? ' mg-final' : '')}
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 className="dialog-title">{title}</h2>
        <dl className="result-facts">
          {details.map((d) => (
            <div key={d.label}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
        </dl>
        {finished && <Scorecard index={index} scores={scores} />}
        {finished && courses[index + 1] && (
          <p>
            {t(courses[index + 1]!.name)} · {t('miniGolfAvailable')}
          </p>
        )}
        <div className="result-actions">
          {next ? (
            <button type="button" className="btn btn-primary" data-result-focus onClick={advance}>
              {t('miniGolfHole', { n: hole + 2 }) + ' / ' + HOLES}
            </button>
          ) : null}
          {!round && (!s.dailyDate || s.dailyDate === todayKey()) ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => (training ? practice(index, hole) : begin(s.level, s.dailyDate))}
            >
              {t('tryAgain')}
            </button>
          ) : null}
          <button
            type="button"
            className={next ? 'btn btn-ghost' : 'btn btn-primary'}
            data-result-focus={!next || undefined}
            onClick={goHome}
          >
            {t('backHome')}
          </button>
        </div>
        {s.dailyDate && (
          <ClubResultAction
            gameId="mini-golf"
            outcome="completed"
            details={details}
            facts={{ score: s.strokes }}
            seed={'mini-golf-daily-' + s.dailyDate}
            params={{}}
            boardDigest={boardDigestOf(s)}
            daily={s.dailyDate}
          />
        )}
        <ShareAction gameId="mini-golf" outcome="completed" details={details} />
      </div>
      <ResultAdSlot />
    </div>
  );
}
