/**
 * The end-of-run screen (docs/BLOCK_PUZZLE_RULES.md §2, §5). There is no
 * clear to celebrate — the board simply ran out of room — so this states what
 * happened and offers the next board, free, right there.
 *
 * The score and the lines are the facts of the run. A personal best is
 * mentioned quietly rather than made into an event, and there is nothing to
 * buy: no continue, no extra piece, no ad to watch for one more move (§7,
 * §13). Undo is still behind this dialog, and a run that ended one placement
 * too early can be taken back for nothing.
 */
import { useMemo } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { BestDelta } from '@/ui/components/BestDelta';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import type { BlockSession } from '../../game';
import type { LastResult } from '../../state/GameContext';

export interface BlockResultOverlayProps {
  session: BlockSession;
  lastResult: LastResult | null;
  onNewGame: () => void;
  onHome: () => void;
}

export function BlockResultOverlay({
  session,
  lastResult,
  onNewGame,
  onHome,
}: BlockResultOverlayProps) {
  const { t } = useSettings();
  // The full board gets its beat before the card covers it (§12).
  const revealed = useResultReveal(session.status === 'over');
  const resultCard = useResultFocus(revealed);
  const score = session.score;
  const lines = session.linesCleared;
  // The run's facts, once: the share's strings and the Club's figures are
  // read from the same session fields (docs/architecture/club.md §6-1).
  const details = [
    { label: t('score'), value: String(score) },
    { label: t('blockLines'), value: String(lines) },
  ];
  const facts = useMemo(() => ({ score, lines }), [score, lines]);
  if (!revealed) return null;

  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result"
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={t('blockOverTitle')}
      >
        <h2 className="dialog-title">{t('blockOverTitle')}</h2>
        <p className="dialog-body">{t('blockOverBody')}</p>

        <dl className="result-facts">
          <div>
            <dt>{t('score')}</dt>
            <dd>{session.score}</dd>
          </div>
          <div>
            <dt>{t('blockLines')}</dt>
            <dd>{session.linesCleared}</dd>
          </div>
        </dl>

        {lastResult?.isNewBestScore && session.score > 0 ? (
          <p className="dialog-body">
            {t('blockNewBestScore')}
            <BestDelta
              value={session.score}
              previous={lastResult.previousBestScore}
              kind="count"
              lowerIsBetter={false}
            />
          </p>
        ) : lastResult ? (
          <p className="dialog-body">
            {t('blockBestScore')} {lastResult.bestScore}
            <BestDelta
              value={session.score}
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
        <ShareAction gameId="block-puzzle" outcome="played" details={details} />
        <ClubResultAction
          gameId="block-puzzle"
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
