import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';

import { boardDigestOf } from '../../game/challenge';
import { LEVELS, type Session } from '../../game';
import { useMiniGolf } from '../../state/GameContext';
import { todayKey } from '../../storage/gamePersistence';

export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.status === 'won');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const { begin, goHome, stats } = useMiniGolf();
  const resultCard = useResultFocus(true, goHome);
  const title = s.strokes === 1 ? t('miniGolfAce') : t('miniGolfFinish');
  const best = s.dailyDate ? stats.daily[s.dailyDate] : stats.best[s.level];
  const next = s.mode === 'level' && s.level < LEVELS;
  const details = [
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
        className="dialog result result-clear"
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
        <div className="result-actions">
          {next ? (
            <button
              type="button"
              className="btn btn-primary"
              data-result-focus
              onClick={() => begin(s.level + 1)}
            >
              {t('nextLevel')}
            </button>
          ) : null}
          {!s.dailyDate || s.dailyDate === todayKey() ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => begin(s.level, s.dailyDate)}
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
