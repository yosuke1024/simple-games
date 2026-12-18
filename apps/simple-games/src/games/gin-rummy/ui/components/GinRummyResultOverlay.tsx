/**
 * The one thing this game has to say at the end of a match: who reached a
 * hundred. It shows the final score, names the hand that decided it, mentions
 * the standing record against this opponent quietly, and offers a free
 * rematch. A loss is stated, never scolded; there is no revival to buy and no
 * ad to watch for one more hand (docs/ADS_POLICY.md).
 */
import { useMemo } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { ClubResultAction } from '@/ui/components/ClubResultAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { YOU, type GinRummySession } from '../../game';
import type { LastResult } from '../../state/GameContext';
import type { Stats } from '../../storage/schemas';

export interface GinRummyResultOverlayProps {
  session: GinRummySession;
  lastResult: LastResult | null;
  stats: Stats;
  onRematch: () => void;
  onHome: () => void;
}

export function GinRummyResultOverlay({
  session,
  lastResult,
  stats,
  onRematch,
  onHome,
}: GinRummyResultOverlayProps) {
  const { t } = useSettings();
  // The last settled hand gets its beat before the card covers it (§11.2).
  const revealed = useResultReveal(session.status !== 'playing' && lastResult !== null);
  const resultCard = useResultFocus(revealed);
  const mine = lastResult?.mine ?? 0;
  const theirs = lastResult?.theirs ?? 0;
  // The match's facts, once: the share's strings and the Club's figures are
  // read from the same fields (docs/architecture/club.md §6-1).
  const facts = useMemo(() => ({ score: mine, cpuScore: theirs }), [mine, theirs]);
  if (!revealed || !lastResult) return null;

  const won = session.status === 'won';
  const details = [
    { label: t('ginYou'), value: String(mine) },
    { label: t('ginCpu'), value: String(theirs) },
  ];
  const title = won ? t('ginWinTitle') : t('ginLoseTitle');
  const record = stats[session.difficulty];
  // The hand that carried the match past a hundred, said in one line so the
  // last settlement is not simply swallowed by the match's own result.
  const decider = session.lastHand;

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
        <p className="dialog-body">{won ? t('ginWinBody') : t('ginLoseBody')}</p>

        {decider && decider.winner !== null ? (
          <p className="dialog-body">
            {decider.winner === YOU
              ? t('ginHandYouTook', { points: decider.points })
              : t('ginHandCpuTook', { points: decider.points })}
          </p>
        ) : null}

        <dl className="result-facts">
          <div>
            <dt>{t('ginYou')}</dt>
            <dd>{lastResult.mine}</dd>
          </div>
          <div>
            <dt>{t('ginCpu')}</dt>
            <dd>{lastResult.theirs}</dd>
          </div>
        </dl>

        {/* The standing against this opponent, stated once — never a streak. */}
        <p className="dialog-body">
          {t('ginRecordNote', { wins: record.wins, losses: record.losses })}
        </p>

        <div className="result-actions">
          <button type="button" className="btn btn-primary" onClick={onRematch} data-result-focus>
            {t('newGame')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        {/* The final scores only — the per-hand decider line above is history
            for this match, not a fact the share line may repeat. */}
        <ShareAction gameId="gin-rummy" outcome={won ? 'completed' : 'played'} details={details} />
        <ClubResultAction
          gameId="gin-rummy"
          outcome="completed"
          details={details}
          facts={facts}
          seed={session.seed}
          params={{ difficulty: session.difficulty }}
          boardDigest={null}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
