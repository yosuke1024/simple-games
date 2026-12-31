import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { sounds } from '@/services/sound';
import { haptics } from '@/services/haptics';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { useReducedMotion } from '@/ui/useReducedMotion';
import '@/ui/boards/tabletop.css';
import '../../games/mini-golf/i18n';
import '../../games/mini-golf/ui/mini-golf.css';
import { shoot } from '../../games/mini-golf/game/index';
import { playbackTime } from '../../games/mini-golf/ui/components/GolfBall';
import { PuttBoard } from '../../games/mini-golf/ui/components/PuttBoard';
import type { NearbyBoardProps, Seat } from '../gameTypes';
import { useNearbyText } from '../i18n';
import { isGolfView } from './mini-golf';

export { adapter } from './mini-golf';

export default function MiniGolfView({
  match,
  seat,
  visible = true,
  canAct,
  act,
}: NearbyBoardProps) {
  const { t } = useSettings();
  const n = useNearbyText();
  const reduced = useReducedMotion();
  const v = isGolfView(match.state) ? match.state : null;
  const player = v?.players[v.turn];
  const rolling = v?.rolling;
  const flight = useMemo(() => {
    if (!player || !rolling) return null;
    const { shot, session } = shoot(player, rolling);
    return { ...rolling, shot, session, durationMs: playbackTime(shot) };
  }, [player, rolling]);
  const active = visible && canAct && seat === v?.turn && player?.status === 'playing';
  // The striker alone advances the locked shot. Keep the interval the
  // same even if one of the two screens opts out of animation.
  const settle = useEffectEvent(() => {
    if (active && rolling && !document.hidden) act('settle');
  });
  const ms = flight?.durationMs;
  useEffect(() => {
    if (!active || !ms) return;
    const timer = window.setTimeout(settle, ms);
    return () => window.clearTimeout(timer);
  }, [active, ms, match.revision]);
  const sunk = v?.players[seat].status === 'won';
  const last = useRef(sunk);
  useEffect(() => {
    if (sunk && !last.current && visible && !document.hidden) {
      sounds.clear();
      void haptics.clear();
    }
    last.current = sunk;
  }, [sunk, visible]);

  if (!v || !player) return null;
  const other = v.players[v.turn === 0 ? 1 : 0];
  const finished = player.status === 'won';
  const score = (i: Seat) => {
    const p = v.players[i];
    const now = v.turn === i && !finished;
    const strokes = p.strokes + (now && flight ? 1 : 0);
    return (
      <span className={now ? 'mg-active-golfer' : undefined}>
        {i === seat ? t('matchReviewYou') : n('opponent')} · {t('miniGolfShots', { n: strokes })}
        {p.status === 'won' ? ' ✓' : p.water && !(now && flight) ? ' · ' + t('miniGolfWater') : ''}
      </span>
    );
  };
  // Reduced motion shows the endpoint immediately, but the locked meter
  // and board size stay in place through the shared settling interval.
  return (
    <div className="mg-screen mg-match sg-tabletop" onKeyDownCapture={preventRepeatActivation}>
      <PuttBoard
        key={v.turn}
        session={reduced && flight ? flight.session : player}
        disabled={!active || !!flight}
        playback={visible ? flight : null}
        animate={!reduced}
        marker={other.status === 'playing' ? other.ball : undefined}
        note={
          finished || (reduced && flight?.shot.sunk)
            ? t('miniGolfFinish')
            : active && !flight
              ? t('miniGolfAdjust')
              : t('miniGolfMatch')
        }
        putt={({ angle, power }) => {
          if (!active || flight) return;
          const heading =
            angle >= -180 && angle <= 180 ? angle : (((angle % 360) + 540) % 360) - 180;
          act({ angle: heading, power });
          sounds.select();
          void haptics.tap();
        }}
        header={(par) => (
          <header className="game-topbar">
            <div className="tt-caption">
              {t('miniGolfHole', { n: player.level })} · {t('miniGolfPar', { n: par })}
              <small role="status" className="tt-score">
                {score(seat)}
                {score(seat === 0 ? 1 : 0)}
              </small>
            </div>
          </header>
        )}
      />
    </div>
  );
}
