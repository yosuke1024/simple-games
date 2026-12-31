import type { ReactNode } from 'react';
import { useSettings } from '../../state/SettingsContext';
import { MatchReviewAction } from './MatchReviewAction';

interface Placement<B> {
  before: B;
  mover: number;
  placed: number;
}

/** A move owns the board *before* it was played. The next move therefore
 * supplies the displayed position, except at the end of the match. */
export function PlacementReviewAction<B, M extends Placement<B>>({
  session,
  player,
  columns,
  renderBoard,
  detail,
}: {
  session: { board: B; moveCount: number; review: readonly M[] };
  player: number;
  columns: number;
  renderBoard: (board: B, last: (M & { moveCount: number }) | null, final: boolean) => ReactNode;
  detail?: (board: B, move: M | undefined) => ReactNode;
}) {
  const { t } = useSettings();
  const first = session.moveCount - session.review.length;
  return (
    <MatchReviewAction
      first={first}
      total={session.moveCount}
      renderPosition={(ply) => {
        const index = ply - first;
        const board = session.review[index]?.before ?? session.board;
        const move = session.review[index - 1];
        const last = move ? { ...move, moveCount: ply } : null;
        const description = move
          ? [
              t(move.mover === player ? 'matchReviewYou' : 'matchReviewCpu'),
              t('matchReviewPoint', {
                row: Math.floor(move.placed / columns) + 1,
                col: (move.placed % columns) + 1,
              }),
            ].join(' · ')
          : '';
        return {
          board: renderBoard(board, last, ply === session.moveCount),
          description,
          detail: detail?.(board, move),
        };
      }}
    />
  );
}
