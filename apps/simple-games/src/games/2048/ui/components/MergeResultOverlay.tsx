/**
 * The two things this game has to say (docs/GAME_2048_RULES.md §2).
 *
 * Reaching 2048 is announced once and then the board carries on — the original
 * asks "continue?", but there is no other answer, so the question is a button
 * that says "Keep Going" and nothing is taken away if it is ignored (§13).
 *
 * Running out of moves is the only ending. It shows the run's facts, mentions
 * a personal best quietly, and offers a free new board. There is no revival to
 * buy and no ad to watch for one more move (§8, ADS_POLICY.md).
 */
import { useMemo } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { largestTile, type Game2048Session } from '../../game';
import type { LastResult } from '../../state/GameContext';
import { shareBoardOf } from '../shareBoard';

export interface MergeResultOverlayProps {
  session: Game2048Session;
  lastResult: LastResult | null;
  announceReached: boolean;
  onKeepGoing: () => void;
  onNewGame: () => void;
  onHome: () => void;
}

export function MergeResultOverlay({
  session,
  lastResult,
  announceReached,
  onKeepGoing,
  onNewGame,
  onHome,
}: MergeResultOverlayProps) {
  const { t } = useSettings();
  const over = session.status === 'over';
  // Either card waits the beat after the last slide (§12) — one wait for
  // both, since the two arrive on the same move when they coincide.
  const revealed = useResultReveal(over || announceReached);
  const resultCard = useResultFocus(revealed);
  const bestTile = largestTile(session.board);
  const score = session.score;
  // The ending's facts, once: the share's strings and the Club's figures are
  // read from the same fields (docs/architecture/club.md §6-1).
  const facts = useMemo(() => ({ score, bestTile }), [score, bestTile]);
  if (!revealed) return null;

  // Both at once is possible — the move that makes 2048 can also fill the
  // board. The ending wins: "Keep Going" would be an offer the board cannot
  // honour, and the reach is on the statistics screen either way (§9).
  if (over) {
    const details = [
      { label: t('score'), value: String(score) },
      { label: t('mergeBestTile'), value: String(bestTile) },
    ];
    return (
      <div className="overlay overlay-result">
        <div
          className="dialog result"
          ref={resultCard}
          role="alertdialog"
          aria-modal="true"
          aria-label={t('mergeOverTitle')}
        >
          <h2 className="dialog-title">{t('mergeOverTitle')}</h2>
          <p className="dialog-body">{t('mergeOverBody')}</p>

          <dl className="result-facts">
            <div>
              <dt>{t('score')}</dt>
              <dd>{session.score}</dd>
            </div>
            <div>
              <dt>{t('mergeBestTile')}</dt>
              <dd>{largestTile(session.board)}</dd>
            </div>
          </dl>

          {lastResult?.isNewBestScore ? (
            <p className="dialog-body">
              {t('mergeNewBestScore')}
              <BestDelta
                value={lastResult.score}
                previous={lastResult.previousBestScore}
                kind="count"
                lowerIsBetter={false}
              />
            </p>
          ) : lastResult ? (
            <p className="dialog-body">
              {t('mergeBestScore')} {lastResult.bestScore}
              <BestDelta
                value={lastResult.score}
                previous={lastResult.previousBestScore}
                kind="count"
                lowerIsBetter={false}
              />
            </p>
          ) : null}

          <div className="result-actions">
            <button type="button" className="btn btn-primary" onClick={onNewGame} data-result-focus>
              {t('newGame')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onHome}>
              {t('backHome')}
            </button>
          </div>
          <ShareAction
            gameId="2048"
            outcome="played"
            details={details}
            board={shareBoardOf(session)}
          />
          <ClubResultAction
            gameId="2048"
            outcome="completed"
            details={details}
            facts={facts}
            seed={session.seed}
            params={{}}
            boardDigest={null}
          />
        </div>
        <ResultAdSlot />
      </div>
    );
  }

  if (!announceReached) return null;

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result result-clear"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('mergeReachedTitle')}
      >
        <h2 className="dialog-title">{t('mergeReachedTitle')}</h2>
        <p className="dialog-body">{t('mergeReachedBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('score')}</dt>
            <dd>{session.score}</dd>
          </div>
        </dl>

        <div className="result-actions">
          <button type="button" className="btn btn-primary" onClick={onKeepGoing} data-result-focus>
            {t('mergeKeepGoing')}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onNewGame}>
            {t('newGame')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        <ShareAction
          gameId="2048"
          outcome="completed"
          details={[{ label: t('score'), value: String(session.score) }]}
          board={shareBoardOf(session)}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
