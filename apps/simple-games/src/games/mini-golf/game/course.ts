import { createRng } from './rng';

export const LEVELS = 100;
export const W = 300,
  H = 400,
  R = 6,
  CUP = 11;
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  w: number;
  h: number;
}
export type Ground = 'water' | 'sand' | 'north' | 'south' | 'west' | 'east';
export interface Patch extends Rect {
  kind: Ground;
}
export interface Hole {
  tee: Point;
  cup: Point;
  walls: Rect[];
  patches: Patch[];
  par: number;
  season: number;
}
export const inside = (p: Point, r: Rect) =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const dailyLevel = (date: string) => 26 + Math.floor(createRng('green:' + date)() * 75);

/** Four circuits of 25 features, designed in 300 × 400 course coordinates.
 * Later circuits shift openings, vary tee/cup lines, and introduce hazards.
 * The first three greens teach aim, a bank and speed without penalties. */
export function course(level: number, date: string | null = null): Hole {
  const season = Math.floor((level - 1) / 25);
  const id = (level - 1) % 25;
  const rng = createRng('course:1:' + (date ?? level));
  const walls: Rect[] = [],
    patches: Patch[] = [];
  const wall = (x: number, y: number, w: number, h: number) => walls.push({ x, y, w, h });
  const patch = (kind: Ground, x: number, y: number, w: number, h: number) =>
    patches.push({ kind, x, y, w, h });
  const sand = (x: number, y: number, w: number, h: number) => patch('sand', x, y, w, h);
  const water = (x: number, y: number, w: number, h: number) => patch('water', x, y, w, h);
  const d = season * 9;
  const y = season ? Math.round((rng() - 0.5) * 32) : 0;
  let tee = 150,
    cup = 150,
    par = 2;
  switch (id) {
    case 0: // warm-up, later a pair of offset gates
      if (season) {
        tee = 44;
        cup = 222;
        wall(0, 265, 105 + d, 14);
        wall(192 - d, 125, 108 + d, 14);
        par = 3;
      }
      break;
    case 1:
      tee = 68;
      cup = 232;
      wall(101 - d, 215 + y, 98 + d, 18);
      if (season > 1) sand(200, 200, 90, 61);
      break;
    case 2:
      wall(0, 196 + y, 115 + d / 2, 16);
      wall(185 - d / 2, 196 + y, 115 + d / 2, 16);
      sand(0, 93, 68 + d, 64);
      sand(232 - d, 93, 68 + d, 64);
      break;
    case 3:
      tee = 72;
      cup = 70;
      wall(0, 196 + y, 161 + d, 18);
      sand(0, 215 + y, 75, 43);
      par = 3;
      break;
    case 4:
      tee = 229;
      cup = 225;
      water(116 - d, 157 + y, 184 + d, 83);
      par = 3;
      break;
    case 5:
      tee = 46;
      cup = 249;
      wall(136, 120 + y, 20, 169 + d);
      if (season) sand(157, 132 + y, 62, 113);
      break;
    case 6:
      tee = 56;
      cup = 244;
      wall(0, 198 + y, 74 + d, 16);
      wall(226 - d, 198 + y, 74 + d, 16);
      patch('east', 84, 136, 132, 122);
      break;
    case 7:
      tee = 243;
      cup = 65;
      sand(60, 117 + y, 144, 147);
      wall(0, 286, 96 + d, 16);
      par = 3;
      break;
    case 8:
      wall(63, 84, 16, 155 + d);
      wall(221, 84, 16, 155 + d);
      water(79, 206 + y, 81 + d, 56);
      par = 3;
      break;
    case 9:
      tee = 54;
      cup = 248;
      patch('west', 0, 151, 300, 81 + d);
      wall(56, 98, 100 + d, 16);
      sand(182, 246, 118, 52);
      break;
    case 10:
      tee = 80;
      cup = 218;
      wall(0, 251 + y, 165 + d, 16);
      wall(135 - d, 140 + y, 165 + d, 16);
      par = 4;
      break;
    case 11:
      tee = 217;
      cup = 100;
      water(0, 208 + y, 201 + d, 54);
      sand(200, 98, 100, 96);
      par = 3;
      break;
    case 12:
      tee = 60;
      cup = 60;
      wall(0, 298, 129 + d, 15);
      wall(0, 100, 129 + d, 15);
      wall(192, 166 + y, 108, 62);
      par = 4;
      break;
    case 13:
      tee = 62;
      cup = 234;
      patch('south', 0, 150, 300, 85 + d);
      water(115, 235 + d, 88, 67);
      wall(0, 126, 103 + d, 16);
      par = 3;
      break;
    case 14:
      wall(64, 150 + y, 32, 96);
      wall(204, 150 + y, 32, 96);
      wall(129, 89, 42, 20);
      water(117 - d / 2, 271, 66 + d, 36);
      par = 3;
      break;
    case 15:
      tee = 245;
      cup = 238;
      wall(99 - d, 190 + y, 201 + d, 16);
      water(153, 245, 147, 46);
      patch('east', 0, 74, 91, 86);
      par = 3;
      break;
    case 16:
      tee = 78;
      cup = 221;
      wall(0, 176 + y, 100 + d, 20);
      wall(183, 213 + y, 117, 20);
      sand(100 + d, 125, 83 - d, 160);
      par = 3;
      break;
    case 17:
      tee = 237;
      cup = 70;
      wall(103, 82, 18, 181 + d);
      wall(179, 137 - d, 18, 178 + d);
      patch('north', 0, 179, 103, 120);
      par = 4;
      break;
    case 18:
      tee = 44;
      cup = 260;
      water(0, 146, 90 + d, 88);
      water(210 - d, 146, 90 + d, 88);
      wall(133, 240 + y, 34, 30);
      sand(120, 94, 61, 46);
      par = 3;
      break;
    case 19:
      tee = 84;
      cup = 93;
      wall(0, 233 + y, 162 + d, 17);
      wall(141, 113, 159, 17);
      patch('west', 85, 144, 215, 70);
      par = 4;
      break;
    case 20:
      tee = 57;
      cup = 245;
      water(65, 179 + y, 170, 54);
      wall(0, 270, 149 + d, 16);
      wall(151 - d, 102, 149 + d, 16);
      par = 4;
      break;
    case 21:
      tee = 220;
      cup = 67;
      wall(78, 109, 16, 169 + d);
      sand(94, 109, 102, 130);
      water(180, 265 + y, 120, 37);
      patch('north', 0, 109, 78, 173);
      par = 4;
      break;
    case 22:
      tee = 150;
      cup = 150;
      wall(74, 115, 152, 16);
      wall(74, 253, 152, 16);
      water(0, 165 + y, 119 + d, 55);
      patch('west', 155, 135, 145, 110);
      par = 4;
      break;
    case 23:
      tee = 65;
      cup = 242;
      wall(0, 285, 126 + d, 14);
      wall(145 - d, 201 + y, 155 + d, 14);
      wall(0, 112, 140 + d, 14);
      sand(147, 216 + y, 153, 49);
      par = 5;
      break;
    case 24:
      tee = 240;
      cup = 223;
      wall(85, 88, 18, 148 + d);
      wall(103, 88, 127, 16);
      water(158 - d, 235, 142 + d, 59);
      patch('east', 0, 0, 85, 107);
      par = 5;
      break;
  }
  if (season) {
    tee += Math.round((rng() - 0.5) * 46);
    cup += Math.round((rng() - 0.5) * 44);
    if (season >= 2 && id !== 17 && id !== 24) {
      const x = tee < 150 ? 206 : 12;
      patch(season === 2 ? 'sand' : 'water', x, 315, 82, 43);
    }
  }
  const teePoint = { x: tee, y: date ? 344 + Math.floor(rng() * 32) : 355 };
  const cupPoint = { x: cup, y: date ? 32 + Math.floor(rng() * 27) : 48 };
  const mirror = (season % 2 === 1) !== (!!date && rng() < 0.5);
  if (mirror) {
    teePoint.x = W - teePoint.x;
    cupPoint.x = W - cupPoint.x;
    for (const item of [...walls, ...patches]) item.x = W - item.x - item.w;
    for (const p of patches) {
      if (p.kind === 'east') p.kind = 'west';
      else if (p.kind === 'west') p.kind = 'east';
    }
  }
  return { tee: teePoint, cup: cupPoint, walls, patches, season, par };
}
