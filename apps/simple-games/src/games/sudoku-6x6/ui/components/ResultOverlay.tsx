/**
 * The clear screen (docs/SUDOKU_6X6_RULES.md §9, §10, §13). Time, mistakes and
 * hints — the facts of the run, shown only now that the game is over. There
 * is no score, and a personal best is mentioned quietly rather than
 * celebrated. There is no losing screen, because there is no losing (§4).
 */
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, type Sudoku6x6Session } from '../../game';
import type { LastResult } from '../../state/GameContext';

export interface Sudoku6x6ResultOverlayProps {
  session: Sudoku6x6Session;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNewBoard: () => void;
  onHome: () => void;
}

export function Sudoku6x6ResultOverlay({
  session,
  lastResult,
  onRetry,
  onNewBoard,
  onHome,
}: Sudoku6x6ResultOverlayProps) {
  const { t } = useSettings();
  // The filled grid gets its beat before the card covers it (§13).
  const revealed = useResultReveal(session.status === 'solved');
  const resultCard = useResultFocus(revealed);
  if (!revealed) return null;

  // A daily is one board a day: there is no other board to offer (§9).
  const canStartNew = session.mode === 'difficulty';

  const details = [
    { label: t('timeLabel'), value: formatDuration(session.elapsedSeconds) },
    { label: t('sudoku6x6Mistakes'), value: String(session.mistakeCount) },
    { label: t('sudoku6x6HintsUsed'), value: String(session.hintCount) },
  ];
  // The same session fields as `details`: the Club's figures and the share's strings
  // never disagree (docs/architecture/club.md §6-1).
  const facts = {
    elapsedSeconds: session.elapsedSeconds,
    mistakes: session.mistakeCount,
    hints: session.hintCount,
  };

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result result-clear"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('sudoku6x6SolvedTitle')}
      >
        <h2 className="dialog-title">{t('sudoku6x6SolvedTitle')}</h2>
        <p className="dialog-body">{t('sudoku6x6SolvedBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>{formatDuration(session.elapsedSeconds)}</dd>
          </div>
          <div>
            <dt>{t('sudoku6x6Mistakes')}</dt>
            <dd>{session.mistakeCount}</dd>
          </div>
          <div>
            <dt>{t('sudoku6x6HintsUsed')}</dt>
            <dd>{session.hintCount}</dd>
          </div>
        </dl>

        {lastResult?.isNewBest ? (
          <p className="dialog-body">
            {t('sudoku6x6NewBestTime')}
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
              {t('sudoku6x6NewBoard')}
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
        <ShareAction gameId="sudoku-6x6" outcome="completed" details={details} />
        <ClubResultAction
          gameId="sudoku-6x6"
          outcome="completed"
          details={details}
          facts={facts}
          seed={session.seed}
          params={{ difficulty: session.difficulty }}
          boardDigest={session.mode === 'daily' ? boardDigestOf(session) : null}
          daily={session.mode === 'daily' ? session.dailyDate : null}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
