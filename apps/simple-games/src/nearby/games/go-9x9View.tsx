import { preventRepeatActivation } from '@/ui/useGameKeys';
import '@/ui/boards/tabletop.css';
import '../../games/go-9x9/i18n';
import '../../games/go-9x9/ui/go-9x9.css';
import { GoPlay } from '../../games/go-9x9/ui/components/GoPlay';
import type { NearbyBoardProps } from '../gameTypes';
import { useNearbyText } from '../i18n';
import { isGoView } from './go-9x9';

export { adapter } from './go-9x9';

export default function GoView({ match, seat, visible = true, canAct, act }: NearbyBoardProps) {
  const n = useNearbyText();
  const v = match.state;
  if (!isGoView(v)) return null;
  const count = v.phase === 'count' || v.phase === 'review' || v.phase === 'area';
  const active = visible && canAct && v.winner === null && v.actor === seat;
  return (
    <div className="g9-screen sg-tabletop g9-match" onKeyDownCapture={preventRepeatActivation}>
      <GoPlay
        position={v}
        side={seat === 0 ? 1 : -1}
        ply={v.ply}
        last={v.last ?? undefined}
        ko={v.ko}
        count={count}
        dead={v.dead}
        active={active}
        over={v.winner !== null}
        visible={visible}
        proposed={v.phase === 'review'}
        waitingLabel={n('playerTurn', { name: n('opponent') })}
        onPick={(at) => {
          act(at);
          return true;
        }}
        onConfirm={() => act('confirm')}
        onContinue={() => act('resume')}
        onResign={() => {
          if (active) act('resign');
        }}
      />
    </div>
  );
}
