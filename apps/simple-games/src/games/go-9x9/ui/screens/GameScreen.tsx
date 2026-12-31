import { BannerSlot } from '@/ui/components/BannerSlot';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { useGo9x9 } from '../../state/GameContext';
import {
  current,
  humanTurn,
  canUndo,
  undo,
  play,
  scoring,
  confirm,
  mark,
  resumePlay,
  resign,
  seenBoards,
} from '../../game';
import { GoPlay } from '../components/GoPlay';
import { ResultOverlay } from '../components/ResultOverlay';

export function GameScreen() {
  const { session, goHome, commit, setPaused } = useGo9x9();
  if (!session) return null;
  const s = session,
    count = scoring(s);
  return (
    <div
      className="screen game-screen sg-tabletop g9-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content">
        <GoPlay
          position={current(s)}
          side={s.config.side}
          ply={s.moves.length}
          last={s.moves[s.moves.length - 1]}
          count={count}
          dead={s.dead}
          seen={seenBoards(s)}
          active={humanTurn(s)}
          over={s.status !== 'playing'}
          onBack={goHome}
          onPick={(at) => commit(count ? mark(s, at) : play(s, at))}
          pause={setPaused}
          onUndo={canUndo(s) ? () => commit(undo(s)) : undefined}
          onConfirm={() => commit(confirm(s))}
          onContinue={() => commit(resumePlay(s))}
          onResign={() => commit(resign(s))}
        />
      </div>
      <BannerSlot />
      <ResultOverlay session={s} />
    </div>
  );
}
