/**
 * The end of a game (docs/MINESWEEPER_RULES.md §2, §6, §7).
 *
 * A win and a loss get the same quiet card: the time it took, the hints taken,
 * and the same board offered straight back. Opening a mine is how Minesweeper
 * ends, not a punishment, so nothing here scolds and nothing here sells a
 * second chance — the retry is free, immediate, and the first button (§13).
 */
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import type { ShareDetail } from '@/services/share/message';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, type MinesweeperSession } from '../../game';
import type { LastResult } from '../../state/GameContext';
import { shareBoardOf } from '../shareBoard';

export interface MinesResultOverlayProps {
  session: MinesweeperSession;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNewBoard: () => void;
  onHome: () => void;
}

export function MinesResultOverlay({
  session,
  lastResult,
  onRetry,
  onNewBoard,
  onHome,
}: MinesResultOverlayProps) {
  const { t } = useSettings();
  // The finished board — cleared or blown — gets its beat before the card covers it (§12).
  const revealed = useResultReveal(session.status !== 'playing');
  const resultCard = useResultFocus(revealed);
  if (!revealed) return null;

  const won = session.status === 'won';
  const title = won ? t('minesWonTitle') : t('minesLostTitle');
  // A daily is one board a day: there is no other board to offer (§8).
  const canStartNew = session.mode === 'difficulty';

  // A lost board's time is not a result worth sharing — only a clear is.
  const details: ShareDetail[] = won
    ? [
        { label: t('timeLabel'), value: formatDuration(session.elapsedSeconds) },
        { label: t('minesHintsUsed'), value: String(session.hintCount) },
      ]
    : [];
  // The Club's figures, read from the same session fields as `details`: a
  // clear's time and hints, and a loss's nothing (docs/architecture/club.md §6-1).
  const facts = won ? { elapsedSeconds: session.elapsedSeconds, hints: session.hintCount } : {};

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
        <p className="dialog-body">{won ? t('minesWonBody') : t('minesLostBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>{formatDuration(session.elapsedSeconds)}</dd>
          </div>
          <div>
            <dt>{t('minesHintsUsed')}</dt>
            <dd>{session.hintCount}</dd>
          </div>
        </dl>

        {won && lastResult?.isNewBest ? (
          <p className="dialog-body">
            {t('minesNewBestTime')}
            <BestDelta
              value={lastResult.seconds}
              previous={lastResult.previousBestSeconds}
              kind="time"
            />
          </p>
        ) : lastResult?.bestSeconds != null ? (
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
          <button type="button" className="btn btn-primary" onClick={onRetry} data-result-focus>
            {t('tryAgain')}
          </button>
          {canStartNew ? (
            <button type="button" className="btn btn-secondary" onClick={onNewBoard}>
              {t('minesNewBoard')}
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction
          gameId="minesweeper"
          outcome={won ? 'completed' : 'played'}
          details={details}
          board={shareBoardOf(session)}
        />
        {session.firstIndex !== null ? (
          // No `daily`: the daily board depends on the first tap, so it is not one board for everyone (club.md §6-0).
          <ClubResultAction
            gameId="minesweeper"
            outcome={won ? 'completed' : 'played'}
            details={details}
            facts={facts}
            seed={session.seed}
            params={{ difficulty: session.difficulty, firstIndex: session.firstIndex }}
            boardDigest={boardDigestOf(session)}
          />
        ) : null}
      </div>
      <ResultAdSlot />
    </div>
  );
}
