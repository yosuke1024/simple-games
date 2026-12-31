// Import-free registry leaf. The Club can validate records without loading a game.
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

const SIZES = ['4x4', '4x5', '4x6', '5x6', '6x6', '6x7', '6x8', '7x8', '8x8'] as const;
export const SHISEN_SHO_CHALLENGE = {
  contractVersion: 1 as const,
  order: 'elapsedSeconds',
  direction: 'asc' as const,
  validateParams(raw: unknown) {
    if (!record(raw) || !SIZES.some((size) => size === raw.size)) return null;
    return { size: raw.size };
  },
  validateFacts(raw: unknown) {
    if (!record(raw) || !count(raw.elapsedSeconds, 1, 86400) || !count(raw.hints, 0, 100000))
      return null;
    return { elapsedSeconds: raw.elapsedSeconds, hints: raw.hints };
  },
  paramsKey(params: Record<string, unknown>) {
    return String(params.size);
  },
};
