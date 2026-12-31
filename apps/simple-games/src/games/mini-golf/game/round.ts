import { start, type Session } from './index';

export const HOLES = 18;
// Stable layout IDs from the original greens. Round pars are independent of
// daily and multiplayer boards, whose IDs and digests must stay unchanged.
export const courses = [
  {
    name: 'miniGolfHills',
    difficulty: 'miniGolfBeginner',
    levels: [1, 3, 2, 7, 4, 8, 6, 9, 11, 10, 12, 5, 17, 14, 15, 16, 18, 13],
    pars: [2, 2, 2, 3, 3, 3, 3, 3, 4, 3, 3, 3, 3, 3, 3, 3, 4, 4],
  },
  {
    name: 'miniGolfBeach',
    difficulty: 'miniGolfIntermediate',
    levels: [28, 27, 33, 30, 19, 37, 34, 39, 36, 40, 42, 44, 41, 47, 20, 23, 46, 25],
    pars: [2, 3, 3, 3, 3, 4, 3, 4, 4, 3, 3, 4, 4, 4, 4, 4, 4, 4],
  },
  {
    name: 'miniGolfRidge',
    difficulty: 'miniGolfAdvanced',
    levels: [57, 60, 68, 64, 66, 70, 73, 61, 63, 82, 85, 91, 93, 97, 98, 96, 100, 99],
    pars: [3, 3, 4, 4, 4, 4, 4, 4, 5, 3, 4, 4, 4, 4, 4, 4, 5, 5],
  },
] as const;
export interface Round {
  index: number;
  scores: number[];
}
export const total = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0);
export const relative = (index: number, scores: readonly number[]) =>
  total(scores) - total(courses[index]!.pars.slice(0, scores.length));
export const signed = (value: number) =>
  value === 0 ? '±0' : value > 0 ? '+' + value : String(value);
export function roundHole(index: number, scores: number[] = []): Session {
  const level = courses[index]?.levels[scores.length];
  if (level === undefined) throw new RangeError('Invalid course or hole');
  return { ...start(level), round: { index, scores } };
}
export function nextHole(s: Session) {
  if (!s.round || s.status !== 'won' || s.round.scores.length >= HOLES - 1) return null;
  return roundHole(s.round.index, [...s.round.scores, s.strokes]);
}
export function scoreName(diff: number) {
  switch (diff) {
    case -2:
      return 'miniGolfEagle';
    case -1:
      return 'miniGolfBirdie';
    case 0:
      return 'miniGolfEven';
    case 1:
      return 'miniGolfBogey';
    case 2:
      return 'miniGolfDouble';
    default:
      return null;
  }
}
