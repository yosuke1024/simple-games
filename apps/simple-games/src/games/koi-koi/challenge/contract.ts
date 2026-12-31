// Import-free registry leaf. The Club can validate records without loading a game.
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

const ROUNDS = [3, 6, 12] as const;
export const KOI_KOI_CHALLENGE = {
  contractVersion: 1 as const,
  order: 'score',
  direction: 'desc' as const,
  validateParams(raw: unknown) {
    if (!record(raw) || !ROUNDS.some((n) => n === raw.rounds)) return null;
    return { rounds: raw.rounds };
  },
  validateFacts(raw: unknown) {
    if (!record(raw) || !count(raw.score, 0, 1000) || !count(raw.cpuScore, 0, 1000)) return null;
    return { score: raw.score, cpuScore: raw.cpuScore };
  },
  paramsKey(params: Record<string, unknown>) {
    return 'rounds-' + String(params.rounds);
  },
};
