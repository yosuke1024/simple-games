/** KOI_KOI_RULES §1–2. Four consecutive cards per month, beginning with
 * January (0–3). IDs, not image names or translated strings, go in a save. */
export const DECK = Array.from({ length: 48 }, (_, i) => i);
export const month = (card: number) => Math.floor(card / 4) + 1;
export const LIGHTS = [0, 8, 28, 40, 44];
export const SEEDS = [4, 12, 16, 20, 24, 29, 32, 36, 41];
export const RIBBONS = [1, 5, 9, 13, 17, 21, 25, 33, 37, 42];
export function kind(card: number) {
  if (LIGHTS.includes(card)) return 'light';
  if (SEEDS.includes(card)) return 'seed';
  if (RIBBONS.includes(card)) return 'ribbon';
  return 'plain';
}
const PLAIN = DECK.filter((i) => kind(i) === 'plain');
export const YAKU = [
  'five',
  'four',
  'rain',
  'three',
  'flowers',
  'moon',
  'trio',
  'red',
  'blue',
  'seeds',
  'ribbons',
  'plain',
] as const;
export type Yaku = (typeof YAKU)[number];
export interface Progress {
  name: Yaku;
  count: number;
  goal: number;
  value: number;
  points: number;
  cards: number[];
}
export function progress(taken: readonly number[]): Progress[] {
  const have = new Set(taken);
  const dry = LIGHTS.filter((c) => c !== 40);
  const lights = LIGHTS.filter((i) => have.has(i)).length;
  function row(
    name: Yaku,
    cards: number[],
    goal: number,
    value: number,
    eligible = true,
    increment = false,
  ): Progress {
    const count = cards.filter((c) => have.has(c)).length;
    const points = eligible && count >= goal ? value + (increment ? count - goal : 0) : 0;
    return { name, count, goal, value, points, cards };
  }
  return [
    row('five', LIGHTS, 5, 10),
    row('four', dry, 4, 8, lights === 4),
    row('rain', LIGHTS, 4, 7, lights === 4 && have.has(40)),
    row('three', dry, 3, 5, lights === 3),
    row('flowers', [8, 32], 2, 5),
    row('moon', [28, 32], 2, 5),
    row('trio', [24, 36, 20], 3, 5),
    row('red', [1, 5, 9], 3, 5),
    row('blue', [21, 33, 37], 3, 5),
    row('seeds', SEEDS, 5, 1, true, true),
    row('ribbons', RIBBONS, 5, 1, true, true),
    row('plain', [...PLAIN, 32], 10, 1, true, true),
  ];
}
export const yaku = (taken: readonly number[]) => progress(taken).filter((row) => row.points > 0);
export const points = (taken: readonly number[]) =>
  yaku(taken).reduce((sum, row) => sum + row.points, 0);
