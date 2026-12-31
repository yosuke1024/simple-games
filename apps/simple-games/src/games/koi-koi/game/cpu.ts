import { kind, points } from './cards';
import {
  CALL,
  DRAW,
  NEXT,
  STOP,
  humanTurn,
  isPicking,
  matches,
  opposite,
  play,
  type Session,
} from './session';

/** Score only a player's hand, visible table, scores and captured cards.
 * The top of the deck and the other hand are unknown to this policy. */
function value(card: number) {
  if (card === 32) return 10;
  switch (kind(card)) {
    case 'light':
      return 7;
    case 'seed':
      return 4;
    case 'ribbon':
      return 3;
    case 'plain':
      return 1;
  }
}
export function choose(s: Session): number {
  if (s.phase === 'draw') return DRAW;
  if (s.phase === 'round') return NEXT;
  const cards = s.taken[s.turn],
    enemy = opposite(s.turn);
  if (s.phase === 'offer') {
    const score = points(cards);
    const behind = s.scores[enemy] - s.scores[s.turn];
    if (s.round === s.config.rounds && score < behind) return CALL;
    return score >= 3 || s.hands[s.turn].length <= 2 || s.called[enemy] > 0 ? STOP : CALL;
  }
  const picking = isPicking(s);
  const options = picking ? matches(s.table, s.pending!) : s.hands[s.turn];
  let best = -Infinity,
    selected = options[0]!;
  for (const option of options) {
    const card = picking ? s.pending! : option;
    const possible = picking ? [option] : matches(s.table, card);
    const pair =
      possible.length === 2 ? [possible.reduce((a, b) => (value(a) > value(b) ? a : b))] : possible;
    const gain = pair.length
      ? points([...cards, card, ...pair]) * 12 +
        value(card) +
        pair.reduce((sum, p) => sum + value(p), 0)
      : -value(card);
    if (gain > best) {
      best = gain;
      selected = option;
    }
  }
  return selected;
}
export function cpuTurn(s: Session): Session {
  return s.status === 'playing' && !humanTurn(s) ? play(s, choose(s)) : s;
}
