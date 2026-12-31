import { useEffect, useState, type ReactNode } from 'react';
import { BoardHints } from '@/ui/BoardHints';
import { findAvailableGame } from './gameChannel';
import type { GameId } from './registry';

/**
 * The peer tree can remain mounted behind Settings. Refresh this device's
 * preference on return, without remounting the match or passing storage to it.
 */
export function MatchBoardHints({
  gameId,
  visible,
  children,
}: {
  gameId: GameId | null;
  visible: boolean;
  children: ReactNode;
}) {
  const load = visible && gameId ? findAvailableGame(gameId)?.loadBoardHints : undefined;
  const [choice, setChoice] = useState<boolean | null>(null);
  useEffect(() => {
    if (!load) return;
    let active = true;
    const apply = (value: boolean) => {
      if (active) setChoice(value);
    };
    void load().then(apply, () => apply(true));
    return () => {
      active = false;
      setChoice(null);
    };
  }, [load]);
  return <BoardHints value={load ? choice === true : true}>{children}</BoardHints>;
}
