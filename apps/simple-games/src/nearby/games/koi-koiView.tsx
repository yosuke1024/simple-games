import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import '@/ui/boards/tabletop.css';
import '../../games/koi-koi/i18n';
import '../../games/koi-koi/ui/koi-koi.css';
import { DRAW, NEXT, opposite } from '../../games/koi-koi/game/session';
import { points } from '../../games/koi-koi/game/cards';
import { FlowerTable } from '../../games/koi-koi/ui/components/Table';
import { Yaku, type BookPage } from '../../games/koi-koi/ui/components/Yaku';
import type { NearbyBoardProps } from '../gameTypes';
import { useNearbyText } from '../i18n';
import { isKoiView } from './koi-koi';

export { adapter } from './koi-koi';

export default function KoiView({ match, seat, canAct, act, visible = true }: NearbyBoardProps) {
  const { t } = useSettings();
  const n = useNearbyText();
  const opponent = n('opponent');
  const [book, showBook] = useState<BookPage | null>(null);
  const v = isKoiView(match.state) && match.state.seat === seat ? match.state : null;
  const active = visible && book === null && canAct && v?.turn === seat;
  const score = v ? points(v.taken[seat]) : 0;
  const last = useRef({ round: v?.round, score });
  useEffect(() => {
    if (
      visible &&
      !document.hidden &&
      v &&
      last.current.round === v.round &&
      score > last.current.score
    ) {
      sounds.clear();
      void haptics.match();
    }
    last.current = { round: v?.round, score };
  }, [score, v, visible]);
  // The room also renders on presence changes. Keep the draw tied to
  // the current turn, independent of the identity of its action callback.
  const draw = useEffectEvent(() => {
    if (active && v?.phase === 'draw' && !document.hidden) act(DRAW);
  });
  useEffect(() => {
    if (!active || v?.phase !== 'draw') return;
    const timer = window.setTimeout(draw, 480);
    return () => window.clearTimeout(timer);
  }, [active, v?.phase, match.revision]);
  if (!v) return null;
  const result = v.result;
  const other = opposite(seat);
  return (
    <div
      className={'ko-match-table' + (result && v.round === v.rounds ? ' ko-match-over' : '')}
      onKeyDownCapture={preventRepeatActivation}
    >
      <div inert={book !== null}>
        <FlowerTable
          s={v}
          opponent={opponent}
          canAct={active}
          onChoose={act}
          showBook={showBook}
          result={
            result && (
              <>
                <p className="tt-note">
                  {t('koiKoiDealPoints')} ·{' '}
                  {result.winner === null ? (
                    t('koiKoiDrawTitle')
                  ) : (
                    <>
                      {result.winner === seat ? t('matchReviewYou') : opponent} +{result.score}
                    </>
                  )}
                </p>
                {v.round < v.rounds && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!active}
                    onClick={() => act(NEXT)}
                  >
                    {t('koiKoiNextDeal')}
                  </button>
                )}
              </>
            )
          }
        />
      </div>
      {book !== null && visible && (
        <Yaku
          s={{ taken: [v.taken[seat], v.taken[other]] }}
          opponent={opponent}
          initial={book}
          close={() => showBook(null)}
        />
      )}
    </div>
  );
}
