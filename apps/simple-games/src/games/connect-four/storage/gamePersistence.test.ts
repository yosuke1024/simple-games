/**
 * What a saved match has to prove before it is handed back (§8). The board's
 * own shape — gravity, piece values, the opener's parity — is checked when it
 * is decoded (game/serialize.ts); this is the part that only the record as a
 * whole can answer: whether the move count and the discs tell the same story.
 *
 * It matters because the move count is half the CPU's draw (§4). A save that
 * disagrees with its board would resume a match that answers differently than
 * the one that was put down, which is exactly the promise Undo rests on.
 */
import { describe, expect, it } from 'vitest';
import { createMemoryKV } from '../../../storage/kv';
import { applyPlayerMove, CPU, createSession, PLAYER, applyCpuMove, undo } from '../game';
import { loadSavedGame, toPersisted } from './gamePersistence';
import { C4_STORAGE_KEYS } from './schemas';

const saved = (record: unknown) =>
  createMemoryKV({ [C4_STORAGE_KEYS.game]: JSON.stringify(record) });

/** One drop in: a single disc on the board, a move count of one. */
const afterOneDrop = () => {
  const session = applyPlayerMove(createSession('normal', PLAYER, 'c4-persist'), 3)!.session;
  return toPersisted(session, 1);
};

describe('resuming a saved match (§8)', () => {
  it('gives back a match whose record adds up', async () => {
    const session = await loadSavedGame(saved(afterOneDrop()));
    expect(session).not.toBeNull();
    expect(session!.moveCount).toBe(1);
    expect(session!.toMove).toBe(CPU);
  });

  it('keeps the side that opened, so the turn comes back right', async () => {
    const cpuOpened = createSession('easy', CPU, 'c4-persist-second');
    const session = await loadSavedGame(saved(toPersisted(cpuOpened, 1)));
    expect(session!.first).toBe(CPU);
    // An empty board with the CPU as opener is the CPU's move, not the
    // player's — which the disc counts alone could never say.
    expect(session!.toMove).toBe(CPU);
  });

  it('discards a record whose move count does not match its board', async () => {
    // Same board, a move count no sequence of drops could have produced: one
    // disc per drop means one disc is always one move.
    expect(await loadSavedGame(saved({ ...afterOneDrop(), moveCount: 5 }))).toBeNull();
  });

  it('discards a record whose board could not have come from its opener', async () => {
    // The board holds one player disc and nothing else, which only happens
    // when the player opened.
    expect(await loadSavedGame(saved({ ...afterOneDrop(), first: CPU }))).toBeNull();
  });

  it('discards a record missing the side that opened', async () => {
    const { first: _dropped, ...withoutFirst } = afterOneDrop();
    expect(await loadSavedGame(saved(withoutFirst))).toBeNull();
  });
});

describe('move review across a save', () => {
  it('retains the CPU opener and trims both sides on Undo, without restoring Undo privileges', async () => {
    const start = createSession('easy', CPU, 'review');
    const opened = applyCpuMove(start)!.session;
    const mine = applyPlayerMove(opened, 0)!.session;
    const replied = applyCpuMove(mine)!.session;
    expect(replied.review.map((move) => move.before)).toEqual([
      start.board,
      opened.board,
      mine.board,
    ]);
    expect(undo(replied)!.review).toEqual(opened.review);
    const snapshot = toPersisted(replied, 1);
    expect(snapshot.review).toEqual({ cells: replied.review.map((move) => move.placed) });
    const restored = (await loadSavedGame(saved(snapshot)))!;
    expect(restored.review).toEqual(replied.review);
    expect(restored.history).toEqual([]);
    expect(undo(restored)).toBeNull();
  });

  it('keeps the saved position if the optional record is absent, malformed or inconsistent', async () => {
    const start = createSession('easy', CPU, 'review');
    const opened = applyCpuMove(start)!.session;
    const snapshot = toPersisted(opened, 1);
    for (const review of [
      undefined,
      {},
      { cells: [-1] },
      { cells: [null] },
      { cells: [999] },
      { cells: [0] },
    ]) {
      const resumed = (await loadSavedGame(saved({ ...snapshot, review })))!;
      expect(resumed.board).toEqual(opened.board);
      expect(resumed.review).toEqual([]);
    }
  });

  it('remembers a suffix of an old save across a second resume', async () => {
    const start = createSession('easy', CPU, 'review');
    const original = applyCpuMove(start)!.session;
    const opened = (await loadSavedGame(
      saved({ ...toPersisted(original, 1), review: undefined }),
    ))!;
    const mine = applyPlayerMove(opened, 0)!.session;
    const record = toPersisted(mine, 2);
    const restored = (await loadSavedGame(saved(record)))!;
    expect(restored.moveCount).toBe(2);
    expect(restored.review).toHaveLength(1);
    expect(restored.review[0]!.before).toEqual(original.board);
    expect(restored.review).toEqual(mine.review);
  });
});
