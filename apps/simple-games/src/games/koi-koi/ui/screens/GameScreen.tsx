import { useEffect, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { haptics } from '@/services/haptics';
import { sounds } from '@/services/sound';
import { preventRepeatActivation } from '@/ui/useGameKeys';
import { IconBack } from '@/ui/components/icons';
import { measurePlaySpace } from '@/ui/boards/measurePlaySpace';
import { BannerSlot } from '@/ui/components/BannerSlot';
import { useKoiKoi } from '../../state/GameContext';
import { CALL, STOP, humanTurn, isPicking, matches, points, play } from '../../game';
import { FlowerCard } from '../components/FlowerCard';
import { Made, Yaku, useFlowerLabel } from '../components/Yaku';
import { ResultOverlay } from '../components/ResultOverlay';

export function GameScreen() {
  const { t } = useSettings();
  const label = useFlowerLabel();
  const { session, commit, goHome, setPaused } = useKoiKoi();
  const [book, showBook] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const settled = session?.phase === 'round';
  useEffect(() => {
    setPaused(book || settled);
    return () => setPaused(false);
  }, [book, settled, setPaused]);
  if (!session) return null;
  const s = session;
  const picking = isPicking(s) && s.turn === 0;
  const myHand = s.turn === 0 && s.phase === 'hand';
  const offer = s.phase === 'offer' && s.turn === 0;
  const target = s.pending ?? (myHand ? hover : null);
  const available = target === null ? [] : matches(s.table, target);
  const status = picking
    ? t('koiKoiPick')
    : s.phase === 'draw'
      ? t('koiKoiDraw')
      : s.turn === 1
        ? t('koiKoiCpuTurn')
        : s.actions[s.actions.length - 1] === CALL
          ? t('koiKoiCalled')
          : t('koiKoiLineYourTurn');
  function choose(action: number) {
    if (!humanTurn(s) || settled || book) return;
    const next = play(s, action);
    if (!commit(next)) return;
    setHover(null);
    if (next.taken[0].length > s.taken[0].length) sounds.match();
    else sounds.select();
    void haptics.tap();
  }
  const previous = s.last[s.last.length - 1];
  // The reveal is a card awaiting a choice. A resolved card is already on
  // the table or in a captured pile, never show a second copy of it.
  const fieldSize = s.table.length + (s.pending !== null ? 1 : 0);
  const cols = fieldSize > 14 ? 7 : fieldSize > 10 ? 6 : 5;
  return (
    <div className="screen game-screen ko-screen" onKeyDownCapture={preventRepeatActivation}>
      <div className="game-content" inert={!!settled || book}>
        <div className={'ko-layout' + (offer ? ' ko-offer' : '')}>
          <header className="game-topbar">
            <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={goHome}>
              <IconBack />
            </button>
            <div className="tt-caption">
              {t('koiKoiRound', { n: s.round, total: s.config.rounds })}
              <small className="tt-score">
                <span>
                  {t('matchReviewCpu')} {s.scores[1]}
                </span>
                <span>
                  {t('matchReviewYou')} {s.scores[0]}
                </span>
              </small>
            </div>
            <button
              className="btn btn-secondary ko-open"
              type="button"
              onClick={() => showBook(true)}
            >
              {t('koiKoiView')}
            </button>
          </header>
          <section ref={measurePlaySpace} className="ko-felt" aria-label={t('koiKoiTable')}>
            <div className="ko-opponent">
              <span aria-label={t('koiKoiCpuHandLabel', { n: s.hands[1].length })}>
                {s.hands[1].map((c) => (
                  <i key={c} aria-hidden="true" />
                ))}
              </span>
              <span>
                {t('matchReviewCpu')} · {t('koiKoiValue', { n: points(s.taken[1]) })}
              </span>
              <span className="ko-deck" aria-label={t('koiKoiDraw')}>
                <i aria-hidden="true" />
                {s.deck.length}
              </span>
            </div>
            <div
              className="ko-field"
              style={
                {
                  '--ko-cols': cols,
                  '--ko-rows': Math.max(2, Math.ceil(fieldSize / cols)),
                } as React.CSSProperties
              }
            >
              {s.pending !== null ? (
                <span role="img" aria-label={label(s.pending)} className="ko-reveal">
                  <FlowerCard card={s.pending} />
                </span>
              ) : null}
              {s.table.map((c) => {
                const matched = available.includes(c);
                return (
                  <button
                    key={c}
                    className={
                      'ko-card' +
                      (matched ? ' ko-match' : '') +
                      (previous?.card === c ? ' ko-latest' : '')
                    }
                    type="button"
                    disabled={!picking || !matched}
                    aria-label={label(c)}
                    onClick={() => choose(c)}
                  >
                    <FlowerCard card={c} />
                  </button>
                );
              })}
            </div>
            <div className="ko-taken">
              <span>
                {t('matchReviewYou')} · {t('koiKoiValue', { n: points(s.taken[0]) })}
              </span>
              <div aria-hidden="true">
                {s.taken[0].slice(-7).map((c) => (
                  <FlowerCard card={c} key={c} />
                ))}
              </div>
            </div>
          </section>
          <div className="ko-decision">
            {offer ? (
              <>
                <div role="status">
                  <Made cards={s.taken[0]} />
                </div>
                <div className="tt-actions">
                  <button type="button" className="btn btn-primary" onClick={() => choose(STOP)}>
                    {t('koiKoiStop')} · {t('koiKoiValue', { n: points(s.taken[0]) })}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => choose(CALL)}>
                    {t('koiKoiCall')}
                  </button>
                </div>
              </>
            ) : (
              <p role="status" className="ko-prompt">
                {status}
              </p>
            )}
          </div>
          <div
            ref={measurePlaySpace}
            className="ko-hand"
            role="group"
            aria-label={t('koiKoiHandLabel')}
          >
            {s.hands[0].map((c) => {
              const canTake = matches(s.table, c).length > 0;
              return (
                <button
                  key={c}
                  type="button"
                  disabled={!myHand}
                  className={'ko-card' + (canTake && myHand ? ' ko-ready' : '')}
                  aria-label={label(c)}
                  onFocus={() => setHover(c)}
                  onBlur={() => setHover(null)}
                  onMouseEnter={() => setHover(c)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => choose(c)}
                >
                  <FlowerCard card={c} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <BannerSlot />
      {book ? <Yaku s={s} close={() => showBook(false)} /> : null}
      <ResultOverlay session={s} />
    </div>
  );
}
