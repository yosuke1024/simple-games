/**
 * The one thing this game has to say at the end: who lined five up (§3). It
 * mentions the standing record against this opponent quietly and offers a
 * free rematch. A loss is stated, never scolded; there is no revival to buy
 * and no ad to watch for one more move (docs/GOMOKU_RULES.md §7,
 * ADS_POLICY.md).
 */
import { useSettings } from '@/state/SettingsContext';
import { PlacementReviewAction } from '@/ui/components/PlacementReviewAction';
import { ResultAdSlot } from '@/ui/components/ResultAdSlot';
import { ShareAction } from '@/ui/components/ShareAction';
import { useResultFocus } from '@/ui/useResultFocus';
import { useResultReveal } from '@/ui/useResultReveal';
import { shareBoardOf } from '../shareBoard';
import { SIZE, type GomokuSession } from '../../game';
import { GomokuBoard } from './GomokuBoard';
import type { Stats } from '../../storage/schemas';

export interface GomokuResultOverlayProps {
  session: GomokuSession;
  stats: Stats;
  onRematch: () => void;
  onHome: () => void;
}

export function GomokuResultOverlay({
  session,
  stats,
  onRematch,
  onHome,
}: GomokuResultOverlayProps) {
  const { t } = useSettings();
  // The final position gets its beat before the card covers it (§10).
  const revealed = useResultReveal(session.status !== 'playing');
  const resultCard = useResultFocus(revealed);
  if (!revealed) return null;

  const title =
    session.status === 'won'
      ? t('gomokuWinTitle')
      : session.status === 'lost'
        ? t('gomokuLoseTitle')
        : t('gomokuDrawTitle');
  const body =
    session.status === 'won'
      ? t('gomokuWinBody')
      : session.status === 'lost'
        ? t('gomokuLoseBody')
        : t('gomokuDrawBody');
  const record = stats[session.difficulty];

  return (
    <div className="overlay overlay-result">
      <div
        className={`dialog result ${session.status === 'won' ? 'result-clear' : ''}`}
        ref={resultCard}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2 className="dialog-title">{title}</h2>
        <p className="dialog-body">{body}</p>

        {/* The standing against this opponent, stated once — never a streak. */}
        <p className="dialog-body">
          {t('gomokuRecordNote', { wins: record.wins, losses: record.losses })}
        </p>

        <div className="result-actions">
          <button type="button" className="btn btn-primary" onClick={onRematch} data-result-focus>
            {t('newGame')}
          </button>
          <PlacementReviewAction
            session={session}
            player={session.playerColor}
            columns={SIZE}
            renderBoard={(board, lastMove, final) => (
              <GomokuBoard
                board={board}
                playing={false}
                lastMove={lastMove}
                playerColor={session.playerColor}
                pending={null}
                winningLine={final ? session.winningLine : null}
                onPoint={() => {}}
              />
            )}
          />
          <button type="button" className="btn btn-ghost" onClick={onHome}>
            {t('backHome')}
          </button>
        </div>
        {/* Share the visible final board, never the standing record or history. */}
        <ShareAction
          gameId="gomoku"
          outcome={session.status === 'won' ? 'completed' : 'played'}
          details={[]}
          board={shareBoardOf(session)}
        />
      </div>
      <ResultAdSlot />
    </div>
  );
}
