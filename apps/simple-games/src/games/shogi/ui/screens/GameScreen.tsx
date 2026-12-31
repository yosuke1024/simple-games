import { useSettings } from '@/state/SettingsContext';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { useShogi } from '../../state/GameContext';
import { canUndo, humanTurn, play, resign, undo } from '../../game';
import { ShogiPlay } from '../components/ShogiPlay';
import { ResultOverlay } from '../components/ResultOverlay';

export function GameScreen() {
  const { session, goHome, commit, setPaused } = useShogi();
  const { t } = useSettings();
  if (!session) return null;
  const s = session,
    frame = s.frames[s.frames.length - 1]!,
    human = humanTurn(s);
  const turn = frame.check
    ? human
      ? t('shogiYourTurnCheck')
      : t('shogiCpuTurnCheck')
    : human
      ? t('shogiYourTurn')
      : t('shogiCpuTurn');
  return (
    <div
      className="screen game-screen sg-tabletop sh-screen"
      onKeyDownCapture={preventRepeatActivation}
    >
      <div className="game-content">
        <ShogiPlay
          frame={frame}
          side={s.config.side}
          last={s.moves[s.moves.length - 1]}
          ply={s.moves.length}
          active={human && s.status === 'playing'}
          over={s.status !== 'playing'}
          caption={turn}
          onBack={goHome}
          onMove={(m) => commit(play(s, m))}
          onResign={() => commit(resign(s))}
          onUndo={canUndo(s) ? () => commit(undo(s)) : undefined}
          pause={setPaused}
        />
      </div>
      <BannerSlot />
      <ResultOverlay session={s} />
    </div>
  );
}
