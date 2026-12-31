// Import-free registry leaf. The Club can validate records without loading a game.
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

// The daily hole is shared. Never pool unrelated holes into one ranking.
export const MINI_GOLF_CHALLENGE = {
  contractVersion: 1 as const,
  order: 'score',
  direction: 'asc' as const,
  validateParams(raw: unknown) {
    return record(raw) && Object.keys(raw).length === 0 ? {} : null;
  },
  validateFacts(raw: unknown) {
    if (!record(raw) || !count(raw.score, 1, 100000)) return null;
    return { score: raw.score };
  },
  paramsKey(_params: Record<string, unknown>) {
    return 'daily';
  },
};
