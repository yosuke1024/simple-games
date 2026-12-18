import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { revealWithin } from '@/ui/useBoardReveal';
import { analyze, isWild, type Action, type Card } from '../../game';
import { arrangeHand, sameOrder, sortHand } from '../../game/handOrder';
import type { View } from '../../game/view';
import { rankText } from './CardFace';
import { Back, Face, Hand, Seats, Status, useTableNames } from './TableParts';
/**
 * Where the player's arrangement lives (docs/INDIAN_RUMMY_RULES.md, "Hand
 * arrangement"): with the saved game for the CPU table. Without one — a Nearby
 * board — the table keeps it itself, on this device, for as long as it is shown.
 */
export interface Arrangement {
  order: readonly Card[];
  onArrange: (order: readonly Card[]) => void;
}
export function Table({
  view: v,
  canAct,
  act,
  names,
  arrangement,
}: {
  view: View;
  canAct: boolean;
  act: (action: Action) => void;
  names?: readonly string[];
  arrangement?: Arrangement;
}) {
  const { t } = useSettings(),
    [selected, setSelected] = useState<number | null>(null);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const groups = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    const details = groups.current;
    if (!groupsOpen || !details) return;
    const port = details.closest<HTMLElement>('.ir-screen .game-content');
    const summary = details.querySelector('summary');
    if (!port || !summary || port.scrollHeight <= port.clientHeight) return;
    const content =
      details.offsetHeight <= port.clientHeight ? details : details.querySelector('.ir-group');
    revealWithin(port, summary, content ?? undefined);
  }, [groupsOpen]);
  // The table's own arrangement follows the hand as it changes, the way the
  // saved one does in the game context: a draw joins at the right end. A Nearby
  // board stays mounted from one deal to the next, so the table marks the deal
  // boundary itself rather than guess it from how many cards two hands share: a
  // finished deal followed by a live one, the deal event, or a new wild
  // indicator (drawn once per deal) starts the hand sorted again.
  const handKey = v.hand.join(','),
    mark = { key: handKey, over: v.over, indicator: v.indicator };
  const [own, setOwn] = useState(() => ({ ...mark, order: sortHand(v.hand) }));
  let ownOrder = own.order;
  if (
    !arrangement &&
    (own.key !== handKey || own.over !== v.over || own.indicator !== v.indicator)
  ) {
    const newDeal =
      (own.over && !v.over) ||
      own.indicator !== v.indicator ||
      (own.key !== handKey && v.event.kind === 'deal');
    ownOrder = newDeal ? sortHand(v.hand) : arrangeHand(own.order, v.hand);
    setOwn({ ...mark, order: ownOrder });
  }
  const hand = arrangeHand(arrangement?.order ?? ownOrder, v.hand),
    sorted = sortHand(v.hand);
  const arrange = (order: readonly Card[]) => {
    if (arrangement) arrangement.onArrange(order);
    else setOwn({ ...mark, order: arrangeHand(order, v.hand) });
  };
  const yours = canAct && !v.over && v.turn === v.you;
  const choice =
    selected !== null && v.hand.includes(selected) && selected !== v.picked && v.phase === 'discard'
      ? selected
      : null;
  // Only a proposed discard or an open list needs the local meld search.
  // Keep the key independent of clocks, seat updates and manual sorting.
  const cards =
      groupsOpen || choice !== null ? v.hand.filter((card) => card !== choice).join(',') : null,
    wild = v.wildRank;
  const analysis = useMemo(
    () => (cards === null ? null : analyze(cards.split(',').filter(Boolean).map(Number), wild)),
    [cards, wild],
  );
  const guidance =
    v.phase === 'draw'
      ? 'indianRummyDrawHint'
      : choice === null
        ? 'indianRummyDiscardHint'
        : analysis?.complete
          ? 'indianRummyReady'
          : 'indianRummyRequirement';
  const drawStock = v.stockCount > 0 || v.discardCount > 1,
    drawDiscard = v.top !== null && !isWild(v.top, v.wildRank);
  return (
    <div className="sg-table ir-table">
      <section className="sg-table-felt" aria-label={t('indianRummyField')}>
        <Seats {...v} names={names} />
        <div className="sg-table-center">
          <div className="sg-table-pile">
            <Face card={v.indicator} />
            <span>{t('indianRummyWild', { rank: rankText(v.wildRank - 1) })}</span>
          </div>
          <div className="sg-table-pile">
            <Back />
            <span>{t('indianRummyStock')}</span>
          </div>
          <div className="sg-table-pile">
            {v.top !== null ? <Face card={v.top} /> : <span className="ir-empty" />}
            <span>{t('indianRummyDiscardPile')}</span>
          </div>
        </div>
        {v.over ? <Results view={v} names={names} /> : null}
      </section>
      <section className="sg-table-panel" aria-label={t('indianRummyHand')}>
        <Status {...v} names={names} />
        <div className="ir-hand-head">
          <h2 className="sg-table-heading">
            {t('indianRummyHand')}
            <small>{t('indianRummyCards', { n: v.hand.length })}</small>
          </h2>
          {v.over ? null : (
            <button
              type="button"
              className="ir-sort"
              disabled={sameOrder(hand, sorted)}
              onClick={() => arrange(sorted)}
            >
              {t('indianRummySort')}
            </button>
          )}
        </div>
        <Hand
          cards={hand}
          selected={choice}
          enabled={yours && v.phase === 'discard' ? v.hand.filter((card) => card !== v.picked) : []}
          onChoose={setSelected}
          onArrange={v.over ? undefined : arrange}
        />
        <div className="sg-table-actions">
          {v.phase === 'draw' ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!yours || !drawStock}
                onClick={() => {
                  setSelected(null);
                  act({ kind: 'draw', source: 'stock' });
                }}
              >
                {t('indianRummyDrawStock')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!yours || !drawDiscard}
                onClick={() => {
                  setSelected(null);
                  act({ kind: 'draw', source: 'discard' });
                }}
              >
                {t('indianRummyDrawDiscard')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!yours || choice === null}
                onClick={() => {
                  if (choice !== null) {
                    act({ kind: 'discard', card: choice });
                    setSelected(null);
                  }
                }}
              >
                {t('indianRummyDiscard')}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!yours || choice === null || !analysis?.complete}
                aria-describedby="ir-declare-note"
                onClick={() => {
                  if (choice !== null) {
                    act({ kind: 'declare', card: choice });
                    setSelected(null);
                  }
                }}
              >
                {t('indianRummyDeclare')}
              </button>
            </>
          )}
        </div>
      </section>
      <div className="ir-advice">
        <p className="sg-table-note" id="ir-declare-note">
          {t(guidance)}
        </p>
        <details
          ref={groups}
          className="ir-analysis"
          onToggle={(event) => setGroupsOpen(event.currentTarget.open)}
        >
          <summary
            onKeyDown={(event) => {
              if (
                event.key === 'Escape' &&
                groups.current?.open &&
                !event.nativeEvent.isComposing &&
                event.nativeEvent.keyCode !== 229
              ) {
                event.preventDefault();
                groups.current.open = false;
              }
            }}
          >
            {t('indianRummyGroups')}
          </summary>
          {groupsOpen &&
            analysis?.groups.map((group, i) => (
              <div className="ir-group" key={i}>
                <strong>{t(`indianRummyMeld_${group.kind}`)}</strong>
                <Hand cards={group.cards} />
              </div>
            ))}
          {groupsOpen && analysis?.unmatched.length ? (
            <div className="ir-group">
              <strong>{t('indianRummyUnmatched')}</strong>
              <Hand cards={analysis.unmatched} />
            </div>
          ) : null}
        </details>
      </div>
    </div>
  );
}
export function Results({ view: v, names }: { view: View; names?: readonly string[] }) {
  const { t } = useSettings(),
    name = useTableNames(v.you, names);
  return (
    <div>
      <p className="sg-table-note">{t('indianRummyPenalty')}</p>
      <dl className="sg-table-score">
        {v.penalties.map((n, seat) => (
          <div key={seat}>
            <dt>{name(seat)}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
      {v.declaration.map((group, i) => (
        <div className="ir-group" key={i}>
          <strong>{t(`indianRummyMeld_${group.kind}`)}</strong>
          <Hand cards={group.cards} />
        </div>
      ))}
    </div>
  );
}
