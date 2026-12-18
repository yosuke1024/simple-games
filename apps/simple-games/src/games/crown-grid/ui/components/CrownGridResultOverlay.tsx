/**
 * The clear screen (docs/CROWN_GRID_RULES.md §10). Time and hints — the facts
 * of the run. The time appears only here, because showing it while playing
 * would be a clock counting up at someone doing a puzzle. There is no losing
 * screen, because there is no losing (§2).
 */
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, type CrownGridSession } from '../../game';
import type { LastResult } from '../../state/GameContext';
import { shareBoardOf } from '../shareBoard';

export interface CrownGridResultOverlayProps {
  session: CrownGridSession;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNewBoard: () => void;
  onHome: () => void;
}

export function CrownGridResultOverlay({
  session,
  lastResult,
  onRetry,
  onNewBoard,
  onHome,
}: CrownGridResultOverlayProps) {
  const { t } = useSettings();
  // The finished board gets its beat before the card covers it (§13).
  const revealed = useResultReveal(session.status === 'solved');
  const resultCard = useResultFocus(revealed);
  if (!revealed) return null;

  // A daily is one board a day: there is no other board to offer (§9).
  const canStartNew = session.mode === 'difficulty';

  const details = [
    { label: t('timeLabel'), value: formatDuration(session.elapsedSeconds) },
    { label: t('crownGridHintsUsed'), value: String(session.hintCount) },
  ];
  // The same session fields as `details`: the Club's figures and the share's strings
  // never disagree (docs/architecture/club.md §6-1).
  const facts = {
    elapsedSeconds: session.elapsedSeconds,
    hints: session.hintCount,
  };

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result result-clear"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('crownGridSolvedTitle')}
      >
        <h2 className="dialog-title">{t('crownGridSolvedTitle')}</h2>
        <p className="dialog-body">{t('crownGridSolvedBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>{formatDuration(session.elapsedSeconds)}</dd>
          </div>
          <div>
            <dt>{t('crownGridHintsUsed')}</dt>
            <dd>{session.hintCount}</dd>
          </div>
        </dl>

        {lastResult?.isNewBest ? (
          <p className="dialog-body">
            {t('crownGridNewBestTime')}
            <BestDelta
              value={lastResult.seconds}
              previous={lastResult.previousBestSeconds}
              kind="time"
            />
          </p>
        ) : lastResult ? (
          <p className="dialog-body">
            {t('bestTime')} {formatDuration(lastResult.bestSeconds)}
            <BestDelta
              value={lastResult.seconds}
              previous={lastResult.previousBestSeconds}
              kind="time"
            />
          </p>
        ) : null}

        <div className="result-actions">
          {canStartNew ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onNewBoard}
              data-result-focus
            >
              {t('crownGridNewBoard')}
            </button>
          ) : null}
          <button
            type="button"
            className={`btn ${canStartNew ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onRetry}
            data-result-focus={!canStartNew}
          >
            {t('tryAgain')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction
          gameId="crown-grid"
          outcome="completed"
          details={details}
          board={shareBoardOf(session)}
        />
        <ClubResultAction
          gameId="crown-grid"
          outcome="completed"
          details={details}
          facts={facts}
          seed={session.seed}
          params={{ difficulty: session.difficulty }}
          daily={session.mode === 'daily' ? session.dailyDate : null}
          boardDigest={session.mode === 'daily' ? boardDigestOf(session) : null}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
