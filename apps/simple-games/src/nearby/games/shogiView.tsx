import { useSettings } from '@/state/SettingsContext';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import '@/ui/boards/tabletop.css';
import '../../games/shogi/i18n';
import '../../games/shogi/ui/shogi.css';
import { frame } from '../../games/shogi/game/session';
import { ShogiPlay } from '../../games/shogi/ui/components/ShogiPlay';
import { reasons } from '../../games/shogi/ui/components/notation';
import { useNearbyText } from '../i18n';
import type { NearbyBoardProps } from '../gameTypes';
import { isShogiView } from './shogi';

export { adapter } from './shogi';

export default function ShogiView({ match, seat, canAct, visible = true, act }: NearbyBoardProps) {
  const { t } = useSettings();
  const n = useNearbyText();
  const v = match.state;
  if (!isShogiView(v)) return null;
  const side = seat === 0 ? 1 : -1;
  const current = frame(v.position);
  const active = canAct && visible && v.position.turn === side && !v.reason;
  const caption = v.reason
    ? t(reasons[v.reason])
    : current.check
      ? t(v.position.turn === side ? 'shogiYourTurnCheck' : 'shogiCheck')
      : v.position.turn === side
        ? t('shogiYourTurn')
        : n('playerTurn', { name: n('opponent') });
  return (
    <div className="sh-screen sh-match sg-tabletop" onKeyDownCapture={preventRepeatActivation}>
      <ShogiPlay
        frame={current}
        side={side}
        visible={visible}
        active={active}
        over={!!v.reason}
        last={v.last ?? undefined}
        ply={v.ply}
        caption={caption}
        opponent={n('opponent')}
        onMove={(move) => {
          act(move);
          return true;
        }}
        onResign={() => {
          if (active) act('resign');
        }}
      />
    </div>
  );
}
