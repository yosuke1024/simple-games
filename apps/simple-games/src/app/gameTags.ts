import { isNearbyGameId } from './nearbyGameIds';
import type { GameId } from './registry';

/** The order of the controls is stable, independent of the active filters. */
export const GAME_TAGS = [
  'quick',
  'thinking',
  'oneHand',
  'twoPlayers',
  'intuitive',
  'daily',
] as const;
export type GameTag = (typeof GAME_TAGS)[number];
type ListedTag = Exclude<GameTag, 'twoPlayers'>;

/**
 * Collection metadata only. No game modules, saved sessions or usage history.
 * Quick refers to a short round / introductory puzzle. One hand favours a
 * single thumb without needing to span a large board. Intuitive means the
 * first goal is evident without knowing scoring, notation or special moves.
 * Daily is the individual game's daily entry, independent of Club eligibility.
 * Keep the entries in shelf order. Web betas use the same tags. In-development games have no entry.
 */
const tags: Partial<Record<GameId, readonly ListedTag[]>> = {
  // Logic
  sudoku: ['thinking', 'daily'],
  minesweeper: ['thinking', 'daily'],
  nonogram: ['quick', 'thinking', 'daily'],
  takuzu: ['thinking', 'oneHand', 'daily'],
  futoshiki: ['thinking', 'daily'],
  kakuro: ['thinking', 'daily'],
  'crown-grid': ['thinking', 'oneHand', 'daily'],
  'number-path': ['quick', 'thinking', 'intuitive', 'daily'],
  'shape-regions': ['thinking', 'daily'],
  'hit-and-blow': ['thinking', 'oneHand'],
  'binary-balance': ['thinking', 'oneHand', 'daily'],
  'sudoku-6x6': ['thinking', 'daily'],
  'box-regions': ['thinking', 'daily'],
  'loop-puzzle': ['thinking', 'daily'],
  bridges: ['thinking', 'daily'],
  'pipe-link': ['quick', 'thinking', 'oneHand', 'intuitive', 'daily'],
  'light-grid': ['quick', 'thinking', 'oneHand'],
  'knight-tour': ['thinking', 'oneHand'],
  'maze-escape': ['quick', 'oneHand', 'intuitive'],
  'river-cargo': ['thinking', 'oneHand'],

  // Cards
  solitaire: ['thinking', 'daily'],
  'spider-solitaire': ['thinking', 'daily'],
  freecell: ['thinking', 'daily'],
  hearts: ['thinking', 'oneHand'],
  'gin-rummy': ['thinking'],
  scopa: ['thinking'],
  'three-peaks': ['thinking', 'oneHand'],
  daifugo: ['thinking', 'oneHand'],
  sevens: ['thinking', 'oneHand'],
  'old-maid': ['oneHand', 'intuitive'],
  'crazy-eights': ['thinking', 'oneHand'],
  durak: ['thinking'],
  spades: ['thinking'],
  'texas-holdem': ['thinking'],
  blackjack: ['quick', 'oneHand'],
  'indian-rummy': ['thinking'],
  'koi-koi': ['thinking'],

  // Puzzles
  'mahjong-solitaire': ['thinking', 'daily'],
  '2048': ['thinking', 'oneHand', 'intuitive'],
  'block-puzzle': ['thinking', 'intuitive'],
  'number-match': ['thinking', 'daily'],
  'water-sort': ['thinking', 'intuitive', 'daily'],
  'sliding-puzzle': ['thinking', 'oneHand', 'intuitive', 'daily'],
  'unblock-puzzle': ['quick', 'thinking', 'intuitive', 'daily'],
  'peg-solitaire': ['thinking', 'oneHand'],
  'gem-swap': ['oneHand', 'intuitive'],
  'make-the-target': ['thinking', 'daily'],
  tangram: ['thinking', 'intuitive', 'daily'],
  'color-flood': ['quick', 'thinking', 'oneHand', 'intuitive'],
  'hanoi-towers': ['quick', 'thinking', 'oneHand'],
  'frost-route': ['thinking', 'oneHand'],
  'shisen-sho': ['quick', 'thinking', 'daily'],

  // Board games
  ludo: ['oneHand'],
  checkers: ['thinking'],
  reversi: ['thinking'],
  'connect-four': ['quick', 'thinking', 'oneHand', 'intuitive'],
  gomoku: ['thinking', 'intuitive'],
  yacht: ['thinking'],
  mancala: ['thinking'],
  dominoes: ['thinking'],
  'dots-and-boxes': ['quick', 'thinking', 'intuitive'],
  chess: ['thinking'],
  'nested-tic-tac-toe': ['thinking'],
  nim: ['quick', 'thinking', 'oneHand'],
  backgammon: ['thinking'],
  'fleet-search': ['thinking'],
  'chain-territory': ['thinking', 'oneHand'],
  'go-9x9': ['thinking'],
  shogi: ['thinking'],

  // Arcade
  'bubble-pop': ['oneHand', 'intuitive'],
  'brick-breaker': ['oneHand', 'intuitive'],
  'sky-fighter': ['oneHand', 'intuitive'],
  'bunny-hop': ['quick', 'oneHand', 'intuitive'],
  snake: ['quick', 'oneHand', 'intuitive'],
  'bounce-up': ['quick', 'oneHand', 'intuitive'],
  overtake: ['intuitive'],
  invaders: ['oneHand', 'intuitive'],
  'paddle-rally': ['quick', 'oneHand', 'intuitive'],
  'ridge-cannons': ['thinking'],
  'mini-golf': ['quick', 'oneHand', 'intuitive', 'daily'],

  // Drills
  'quick-math': ['quick', 'oneHand', 'intuitive', 'daily'],
  'schulte-table': ['quick', 'oneHand', 'intuitive', 'daily'],
  'number-recall': ['quick', 'oneHand', 'intuitive', 'daily'],
  'memory-match': ['quick', 'oneHand', 'intuitive', 'daily'],
  'echo-pads': ['quick', 'oneHand', 'intuitive', 'daily'],
};

/** Nearby already knows the two-seat games and the tables with CPU seats. */
export function hasGameTag(id: GameId, tag: GameTag): boolean {
  return tag === 'twoPlayers' ? isNearbyGameId(id) : (tags[id]?.includes(tag) ?? false);
}
