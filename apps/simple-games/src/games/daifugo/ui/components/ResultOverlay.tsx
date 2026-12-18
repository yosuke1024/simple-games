import { useSettings } from '@/state/SettingsContext';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { resultPlace, type Session } from '../../game';
export function ResultOverlay(props: {
  session: Session;
  onRetry: () => void;
  onNewBoard: () => void;
  onNext: () => void;
  onHome: () => void;
}) {
  const revealed = useResultReveal(props.session.status !== 'playing');
  return revealed ? <ResultCard {...props} /> : null;
}
function ResultCard({
  session,
  onRetry,
  onNewBoard,
  onNext,
  onHome,
}: {
  session: Session;
  onRetry: () => void;
  onNewBoard: () => void;
  onNext: () => void;
  onHome: () => void;
}) {
  const { t } = useSettings();
  const resultCard = useResultFocus(true, onHome);
  const won = session.status === 'won',
    title = t(won ? 'daifugoWon' : 'daifugoLost'),
    details = [
      { label: t('daifugoPlace'), value: t('daifugoPlaceValue', { n: resultPlace(session) }) },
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
        <div className="result-actions">
          <button type="button" className="btn btn-primary" data-result-focus onClick={onNext}>
            {t('daifugoNextRound')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            {t('tryAgain')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onNewBoard}>
            {t('newGame')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="daifugo" outcome={won ? 'completed' : 'played'} details={details} />
      </div>
      <ResultAdSlot />
    </div>
  );
}
