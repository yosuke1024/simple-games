import { Board } from './Board';
import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { resultValue, type Session } from '../../game';
export function ResultOverlay({
  session,
  onRetry,
  onNewBoard,
  onHome,
}: {
  session: Session;
  onRetry: () => void;
  onNewBoard: () => void;
  onHome: () => void;
}) {
  const revealed = useResultReveal(session.status !== 'playing');
  if (!revealed) return null;
  return <ResultCard session={session} onRetry={onRetry} onNewBoard={onNewBoard} onHome={onHome} />;
}
function ResultCard({
  session,
  onRetry,
  onNewBoard,
  onHome,
}: {
  session: Session;
  onRetry: () => void;
  onNewBoard: () => void;
  onHome: () => void;
}) {
  const { t } = useSettings();
  const resultCard = useResultFocus(true, onHome);
  const won = session.status === 'won',
    title = t(won ? 'fleetSearchWon' : 'fleetSearchLost');
  const details = [
    { label: t('fleetSearchMetric'), value: String(resultValue(session)) },
    { label: t('difficulty'), value: t(`fleetSearchMode_${session.mode}`) },
  ];
  return (
    <div className="overlay overlay-result">
      <div
        className={`dialog result ${won ? 'result-clear' : ''}`}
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
        <div className="fs-result-fleets">
          <div>
            {t('fleetSearchOwn')}
            <Board session={session} own mini reveal />
          </div>
          <div>
            {t('fleetSearchEnemy')}
            <Board session={session} mini reveal />
          </div>
        </div>
        <div className="result-actions">
          <button className="btn btn-primary" type="button" data-result-focus onClick={onNewBoard}>
            {t('newGame')}
          </button>
          <button className="btn btn-secondary" type="button" onClick={onRetry}>
            {t('tryAgain')}
          </button>
          <button className="btn btn-ghost" type="button" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction
          gameId="fleet-search"
          outcome={won ? 'completed' : 'played'}
          details={details}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
