/**
 * The clear screen (docs/SLIDING_PUZZLE_RULES.md §4, §9). Moves and time — the
 * facts of the run. The time appears only here, because showing it while
 * playing would be a clock counting up at someone doing a puzzle. There is no
 * score, and a personal best is mentioned quietly rather than celebrated.
 */
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, MAX_LEVEL, type SlidingPuzzleSession } from '../../game';
import type { LastResult } from '../../state/GameContext';

export interface SlidingPuzzleResultOverlayProps {
  session: SlidingPuzzleSession;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNextLevel: () => void;
  onHome: () => void;
}

export function SlidingPuzzleResultOverlay({
  session,
  lastResult,
  onRetry,
  onNextLevel,
  onHome,
}: SlidingPuzzleResultOverlayProps) {
  const { t } = useSettings();
  // The ordered board gets its beat before the card covers it (§12).
  const revealed = useResultReveal(session.status === 'solved');
  const resultCard = useResultFocus(revealed);
  if (!revealed) return null;

  const hasNextLevel =
    session.mode === 'level' && session.level !== null && session.level < MAX_LEVEL;
  // The run's facts, once: the share's strings and the Club's figures are
  // read from the same session fields (docs/architecture/club.md §6-1).
  const details = [
    { label: t('slideMoves'), value: String(session.moveCount) },
    { label: t('timeLabel'), value: formatDuration(session.elapsedSeconds) },
  ];
  const facts = { moves: session.moveCount, elapsedSeconds: session.elapsedSeconds };

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result result-clear"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('slideSolvedTitle')}
      >
        <h2 className="dialog-title">{t('slideSolvedTitle')}</h2>
        <p className="dialog-body">{t('slideSolvedBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('slideMoves')}</dt>
            <dd>{session.moveCount}</dd>
          </div>
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>{formatDuration(session.elapsedSeconds)}</dd>
          </div>
        </dl>

        {lastResult?.isNewBestMoves ? (
          <p className="dialog-body">
            {t('slideNewBestMoves')}
            <BestDelta
              value={lastResult.moves}
              previous={lastResult.previousBestMoves}
              kind="count"
            />
          </p>
        ) : lastResult ? (
          <p className="dialog-body">
            {t('slideBestMoves')} {lastResult.bestMoves}
            <BestDelta
              value={lastResult.moves}
              previous={lastResult.previousBestMoves}
              kind="count"
            />
          </p>
        ) : null}

        {lastResult?.isNewBestTime ? (
          <p className="dialog-body">
            {t('slideNewBestTime')}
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
          {hasNextLevel ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onNextLevel}
              data-result-focus
            >
              {t('nextLevel')}
            </button>
          ) : null}
          <button
            type="button"
            className={`btn ${hasNextLevel ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onRetry}
            data-result-focus={!hasNextLevel}
          >
            {t('tryAgain')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="sliding-puzzle" outcome="completed" details={details} />
        <ClubResultAction
          gameId="sliding-puzzle"
          outcome="completed"
          details={details}
          facts={facts}
          seed={session.seed}
          params={{ size: session.size }}
          boardDigest={session.mode === 'daily' ? boardDigestOf(session) : null}
          daily={session.mode === 'daily' ? session.dailyDate : null}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
