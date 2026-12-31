import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { formatDuration } from '@/ui/format';
import { boardDigestOf } from '../../game/challenge';
import { LEVELS, type Session } from '../../game';
import { useShisenSho } from '../../state/GameContext';
import { todayKey } from '../../storage/gamePersistence';

export function ResultOverlay({ session }: { session: Session }) {
  const revealed = useResultReveal(session.status === 'won');
  return revealed ? <ResultCard s={session} /> : null;
}
function ResultCard({ s }: { s: Session }) {
  const { t } = useSettings();
  const { begin, goHome, stats } = useShisenSho();
  const resultCard = useResultFocus(true, goHome);
  const title = t('shisenShoClearTitle');
  const best = s.dailyDate ? stats.daily[s.dailyDate] : stats.best[s.level];
  const next = s.mode === 'level' && s.level < LEVELS;
  const elapsedSeconds = Math.max(1, s.elapsedSeconds);
  const details = [
    {
      label: t('levelsTitle'),
      value: s.mode === 'daily' ? t('modeDaily') : t('modeLevel', { n: s.level }),
    },
    { label: t('timeLabel'), value: formatDuration(elapsedSeconds) },
    { label: t('shisenShoHintsUsed'), value: String(s.hintsUsed) },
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
          {best != null ? (
            <div>
              <dt>{t('bestTime')}</dt>
              <dd>{formatDuration(best)}</dd>
            </div>
          ) : null}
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
        <ClubResultAction
          gameId="shisen-sho"
          outcome="completed"
          details={details}
          facts={{ elapsedSeconds, hints: s.hintsUsed }}
          seed={'shisen-sho-' + (s.dailyDate ? 'daily-' + s.dailyDate : 'level-' + s.level)}
          params={{ size: s.cols + 'x' + s.rows }}
          boardDigest={s.dailyDate ? boardDigestOf(s) : null}
          daily={s.dailyDate}
        />
        <ShareAction gameId="shisen-sho" outcome="completed" details={details} />
      </div>
      <ResultAdSlot />
    </div>
  );
}
