/**
 * The clear screen (docs/WATER_SORT_RULES.md §4, §8, §9). Pours, time, and
 * hints — the facts of the run. The time appears only here, because showing
 * it while playing would be a clock counting up at someone thinking. Hints
 * are a fact, never a deduction: they were free (§8).
 */
import { useMemo } from 'react';
import type { ShareDetail } from '@/services/share/message';
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { formatDuration } from '@/ui/format';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { boardDigestOf, challengeTierOf, MAX_LEVEL, type WaterSession } from '../../game';
import type { LastResult } from '../../state/GameContext';

export interface WaterResultOverlayProps {
  session: WaterSession;
  lastResult: LastResult | null;
  onRetry: () => void;
  onNextLevel: () => void;
  /** Free play's "next": another board at the same tier (§6). */
  onNewFree: () => void;
  onHome: () => void;
}

export function WaterResultOverlay({
  session,
  lastResult,
  onRetry,
  onNextLevel,
  onNewFree,
  onHome,
}: WaterResultOverlayProps) {
  const { t } = useSettings();
  // The sorted tubes get their beat before the card covers them (§12).
  const solved = session.status === 'solved';
  const revealed = useResultReveal(solved);
  const resultCard = useResultFocus(revealed);
  // The board's identity for the Club (§14). A daily is one board for
  // everyone that day and goes to Today: its date, its digest, and the
  // contract's `daily` params (its six colours at an even mix match no tier).
  // Any other board goes to its tier's ranking, and one no tier deals has no
  // ranking (challengeTierOf). Rebuilding the deal is a generation, so it is
  // done once per finished board rather than on every render.
  const { mode, seed, level, dailyDate, freeTier } = session;
  const club = useMemo(() => {
    if (!solved) return null;
    const board = { mode, seed, level, dailyDate, freeTier };
    if (mode === 'daily') {
      return dailyDate === null
        ? null
        : { tier: 'daily' as const, boardDigest: boardDigestOf(board), daily: dailyDate };
    }
    const tier = challengeTierOf(board);
    return tier === null ? null : { tier, boardDigest: boardDigestOf(board), daily: null };
  }, [solved, mode, seed, level, dailyDate, freeTier]);
  if (!revealed) return null;

  const hasNextLevel =
    session.mode === 'level' && session.level !== null && session.level < MAX_LEVEL;
  // A free board's "next" is another board at the same tier; a level's is the
  // next level; a daily has neither, and the retry leads.
  const hasNext = hasNextLevel || session.mode === 'free';
  // A free board has no record of its own to stand against — the statistics
  // hold counts, not bests (§6「フリープレイ」) — so its card states the run
  // and stops.
  const records = session.mode === 'free' ? null : lastResult;

  // Same facts the card shows; hints only when the card shows them.
  const details: ShareDetail[] = [
    { label: t('movesLabel'), value: String(session.moveCount) },
    { label: t('timeLabel'), value: formatDuration(session.elapsedSeconds) },
  ];
  if (session.hintCount > 0) {
    details.push({ label: t('waterHintsUsed'), value: String(session.hintCount) });
  }
  // The Club's figures, read from the same session fields as `details`
  // (docs/architecture/club.md §6-1). Hints always travel — a zero is a fact.
  const facts = {
    moves: session.moveCount,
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
        aria-label={t('waterSolvedTitle')}
      >
        <h2 className="dialog-title">{t('waterSolvedTitle')}</h2>
        <p className="dialog-body">{t('waterSolvedBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('movesLabel')}</dt>
            <dd>{session.moveCount}</dd>
          </div>
          <div>
            <dt>{t('timeLabel')}</dt>
            <dd>{formatDuration(session.elapsedSeconds)}</dd>
          </div>
          {session.hintCount > 0 ? (
            <div>
              <dt>{t('waterHintsUsed')}</dt>
              <dd>{session.hintCount}</dd>
            </div>
          ) : null}
        </dl>

        {records?.isNewBestMoves ? (
          <p className="dialog-body">
            {t('waterNewBestMoves')}
            <BestDelta value={records.moves} previous={records.previousBestMoves} kind="count" />
          </p>
        ) : records ? (
          <p className="dialog-body">
            {t('waterBestMoves')} {records.bestMoves}
            <BestDelta value={records.moves} previous={records.previousBestMoves} kind="count" />
          </p>
        ) : null}

        {records?.isNewBestTime ? (
          <p className="dialog-body">
            {t('waterNewBestTime')}
            <BestDelta value={records.seconds} previous={records.previousBestSeconds} kind="time" />
          </p>
        ) : records ? (
          <p className="dialog-body">
            {t('bestTime')} {formatDuration(records.bestSeconds)}
            <BestDelta value={records.seconds} previous={records.previousBestSeconds} kind="time" />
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
          ) : session.mode === 'free' ? (
            <button type="button" className="btn btn-primary" onClick={onNewFree} data-result-focus>
              {t('newGame')}
            </button>
          ) : null}
          <button
            type="button"
            className={`btn ${hasNext ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onRetry}
            data-result-focus={!hasNext}
          >
            {t('tryAgain')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction gameId="water-sort" outcome="completed" details={details} />
        {club !== null ? (
          <ClubResultAction
            gameId="water-sort"
            outcome="completed"
            details={details}
            facts={facts}
            seed={session.seed}
            params={{ tier: club.tier }}
            boardDigest={club.boardDigest}
            daily={club.daily}
          />
        ) : null}
      </div>
      <ResultAdSlot />
    </div>
  );
}
