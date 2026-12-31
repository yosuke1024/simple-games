import { CALL, opposite, type Seat, type Session } from './session';

/** The table is public except for a single hand. No deal seed, draw pile,
 * other hand or move log crosses this boundary, including at the result. */
export function tableFor(s: Session, seat: Seat) {
  const last = s.last[s.last.length - 1];
  return {
    seat,
    round: s.round,
    rounds: s.config.rounds,
    turn: s.turn,
    phase: s.phase,
    scores: s.scores,
    hand: s.hands[seat],
    otherCount: s.hands[opposite(seat)].length,
    deckCount: s.deck.length,
    table: s.table,
    pending: s.pending,
    taken: s.taken,
    latest: last && s.table.includes(last.card) ? last.card : null,
    called: s.actions[s.actions.length - 1] === CALL,
    result: s.phase === 'round' ? s.results[s.round - 1]! : null,
  };
}
export type Table = ReturnType<typeof tableFor>;
