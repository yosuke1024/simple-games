import {
  NEXT,
  matches,
  opposite,
  playAction,
  start,
  type Session,
} from '../../games/koi-koi/game/session';
import { points } from '../../games/koi-koi/game/cards';
import { tableFor, type Table } from '../../games/koi-koi/game/table';
import { defineGame } from '../gameTypes';
import { cards, copy, integer, keys, pair, record, scores, seat } from './hidden';

interface Deal {
  session: Session;
  // A player may still be reading the result. Both must advance in turn.
  acknowledged: boolean;
}
const ROUNDS = 3;
const phases = ['hand', 'draw', 'pickHand', 'pickDraw', 'offer', 'round'];
const taken = (v: unknown): v is number[] => cards(v, 47, 40) && v.length % 2 === 0;

export function isKoiView(v: unknown): v is Table {
  if (
    !record(v) ||
    !keys(
      v,
      'seat round rounds turn phase scores hand otherCount deckCount table pending taken latest called result',
    ) ||
    !seat(v.seat) ||
    !seat(v.turn) ||
    !scores(v.scores) ||
    !integer(v.round, ROUNDS, 1) ||
    v.rounds !== ROUNDS ||
    typeof v.phase !== 'string' ||
    !phases.includes(v.phase) ||
    !cards(v.hand, 47, 8) ||
    !integer(v.otherCount, 8) ||
    !integer(v.deckCount, 24, 8) ||
    !cards(v.table, 47, 36) ||
    !pair(v.taken, taken) ||
    typeof v.called !== 'boolean' ||
    !(v.latest === null || (integer(v.latest, 47) && v.table.includes(v.latest))) ||
    !(v.pending === null || integer(v.pending, 47))
  )
    return false;

  const open = [...v.table, ...v.taken[0], ...v.taken[1]];
  const known = [...open, ...v.hand, ...(v.pending === null ? [] : [v.pending])];
  if (known.length + v.deckCount + v.otherCount !== 48 || new Set(known).size !== known.length)
    return false;
  if (
    v.phase === 'pickDraw' || v.phase === 'pickHand'
      ? v.pending === null || matches(v.table, v.pending).length !== 2
      : v.pending !== null
  )
    return false;
  if (v.phase !== 'round') return v.result === null;
  const r = v.result;
  return (
    record(r) &&
    keys(r, 'winner score') &&
    (r.winner === null
      ? r.score === 0
      : seat(r.winner) &&
        r.score === points(v.taken[r.winner]) &&
        r.score > 0 &&
        v.scores[r.winner] >= r.score)
  );
}

const finished = (v: Table) => v.phase === 'round' && v.round === v.rounds;
const actor = (d: Deal) => (d.acknowledged ? opposite(d.session.turn) : d.session.turn);

export const adapter = defineGame<Deal, Table, number>({
  id: 'koi-koi',
  create: (random) => ({ session: start({ rounds: ROUNDS }, 0, random), acknowledged: false }),
  project: (d, viewer) => copy({ ...tableFor(d.session, viewer), turn: actor(d) }),
  isView: isKoiView,
  isAction: (a): a is number => integer(a, 47, NEXT),
  turn: (v) => v.turn,
  finished,
  apply(d, player, action, random) {
    const s = d.session;
    if (s.status !== 'playing' || player !== actor(d)) return null;
    if (s.phase === 'round' && action === NEXT && !d.acknowledged) {
      return { session: s, acknowledged: true };
    }
    const next = playAction(s, action, random);
    return next === s ? null : { session: next, acknowledged: false };
  },
  result(v) {
    const [a, b] = v.scores;
    return { scores: [a, b], winner: !finished(v) ? null : a === b ? 'draw' : a > b ? 0 : 1 };
  },
});
