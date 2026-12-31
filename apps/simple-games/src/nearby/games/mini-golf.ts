import {
  LEVELS,
  course,
  distance,
  shoot,
  start,
  validBall,
  type Aim,
  type Session,
} from '../../games/mini-golf/game/index';
import { defineGame, integer, record, type Seat } from '../gameTypes';
import { exactKeys } from './validation';

interface GolfView {
  players: [Session, Session];
  turn: Seat;
  // A stroke is locked at release. Both screens compute the flight from
  // these two numbers, never from peer-supplied positions or frame arrays.
  rolling: Aim | null;
}

type Action = Aim | 'settle';

function isAim(a: unknown): a is Aim {
  return (
    record(a) &&
    exactKeys(a, ['angle', 'power']) &&
    typeof a.angle === 'number' &&
    a.angle >= -180 &&
    a.angle <= 180 &&
    integer(a.power, 1, 100)
  );
}

function isPlayer(p: unknown): p is Session {
  if (
    !record(p) ||
    !exactKeys(p, [
      'level',
      'mode',
      'dailyDate',
      'strokes',
      'elapsedSeconds',
      'water',
      'ball',
      'status',
    ]) ||
    p.mode !== 'level' ||
    p.dailyDate !== null ||
    p.elapsedSeconds !== 0 ||
    !integer(p.level, 1, LEVELS) ||
    !integer(p.strokes, 0, 100000) ||
    typeof p.water !== 'boolean' ||
    (p.water && p.strokes < 2) ||
    !record(p.ball) ||
    !exactKeys(p.ball, ['x', 'y']) ||
    typeof p.ball.x !== 'number' ||
    typeof p.ball.y !== 'number'
  )
    return false;
  const { tee, cup } = course(p.level);
  const ball = { x: p.ball.x, y: p.ball.y };
  if (!validBall({ ...start(p.level), ball })) return false;
  if (p.status === 'won') return p.strokes > 0 && !p.water && distance(ball, cup) === 0;
  return p.status === 'playing' && (p.strokes > 0 || distance(ball, tee) === 0);
}

const done = (v: GolfView) => v.players.every((p) => p.status === 'won');

export function isGolfView(v: unknown): v is GolfView {
  if (
    !record(v) ||
    !exactKeys(v, ['players', 'turn', 'rolling']) ||
    !Array.isArray(v.players) ||
    v.players.length !== 2 ||
    !isPlayer(v.players[0]) ||
    !isPlayer(v.players[1]) ||
    v.players[0].level !== v.players[1].level ||
    !integer(v.turn, 0, 1) ||
    (v.rolling !== null && !isAim(v.rolling))
  )
    return false;
  return (
    v.players[v.turn].status === 'playing' ||
    (v.rolling === null && v.players.every((p) => p.status === 'won'))
  );
}

export const adapter = defineGame<GolfView, GolfView, Action>({
  id: 'mini-golf',
  create(random) {
    const level = 1 + Math.floor(random() * LEVELS);
    return { players: [start(level), start(level)], turn: random() < 0.5 ? 0 : 1, rolling: null };
  },
  project: (v) => v,
  isView: isGolfView,
  isAction: (a): a is Action => a === 'settle' || isAim(a),
  turn: (v) => v.turn,
  finished: done,
  apply(v, seat, action) {
    if (seat !== v.turn || done(v)) return null;
    if (!v.rolling) return action === 'settle' ? null : { ...v, rolling: action };
    if (action !== 'settle') return null;
    const players: [Session, Session] = [...v.players];
    players[seat] = shoot(players[seat], v.rolling).session;
    const other = seat === 0 ? 1 : 0;
    return { players, turn: players[other].status === 'playing' ? other : seat, rolling: null };
  },
  result(v) {
    const [a, b] = v.players;
    return {
      scores: [a.strokes, b.strokes],
      winner: !done(v) ? null : a.strokes === b.strokes ? 'draw' : a.strokes < b.strokes ? 0 : 1,
    };
  },
});
