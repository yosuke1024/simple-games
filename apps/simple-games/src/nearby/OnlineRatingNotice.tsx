import { useNearbyText } from './i18n';
import type { OnlineRound } from './onlineRound';

/** Render only local, authenticated ledger receipts, never text received from another player. */
export function OnlineRatingNotice({
  online,
  round,
  chat = false,
}: {
  online?: OnlineRound;
  round?: number;
  chat?: boolean;
}) {
  const n = useNearbyText();
  if (!online) return null;
  const updates = online.ratingUpdates.filter((row) => round === undefined || row.round === round);
  if (!updates.length) return null;
  return (
    <div className="nearby-rating-notices">
      {updates.map((row) => {
        const delta = row.change ? row.change.after - row.change.before : 0;
        return (
          <article
            key={row.matchId}
            className="nearby-rating-notice"
            role={chat ? undefined : 'status'}
          >
            {chat && <strong>{n('onlineRatingSystem')}</strong>}
            <p>
              {row.state === 'settled' && row.change
                ? n('onlineRatingChange', {
                    club: online.context.clubName,
                    before: row.change.before,
                    after: row.change.after,
                    change: delta > 0 ? `+${delta}` : String(delta),
                  })
                : n(
                    row.state === 'unrated'
                      ? 'onlineRatingUnchanged'
                      : row.state === 'unavailable'
                        ? 'onlineRatingUnavailable'
                        : 'onlineRatingPending',
                  )}
            </p>
            {row.canCheck && !row.checking && (
              <button
                className="club-text-btn"
                type="button"
                onClick={() => void online.retryRating(row.matchId)}
              >
                {n('onlineRatingCheck')}
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}
