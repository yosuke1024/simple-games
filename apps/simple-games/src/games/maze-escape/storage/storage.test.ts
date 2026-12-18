import { describe, expect, it } from 'vitest';
import { createMemoryKV } from '@/storage/kv';
import { createSession, move, undo, solution, destinations, revealedCells } from '../game';
import { loadSavedGame, saveGame, clearSavedGame } from './gamePersistence';
import { flagsSchema, gameSchema, prefsSchema, restore, statsSchema, toPersisted } from './schemas';

describe('MazeEscape isolated persistence', () => {
  it('roundtrips moves, clock and undo history then removes the slot', async () => {
    const kv = createMemoryKV();
    let session = createSession(5, 42);
    session = move(session, destinations(session.board, session.size, session.position)[0]!)!;
    session = { ...session, elapsedSeconds: 123 };
    await saveGame(session, kv);
    const restored = await loadSavedGame(kv);
    expect(restored).toEqual(session);
    expect(undo(restored!)).toEqual(undo(session));
    await clearSavedGame(kv);
    expect(await loadSavedGame(kv)).toBeNull();
  });
  it('rejects corruption, impossible history, completed and future records', () => {
    const session = createSession(5, 13);
    const record = toPersisted(session, 100);
    for (const bad of [
      null,
      [],
      {},
      { ...record, schemaVersion: 3 },
      { ...record, seed: -1 },
      { ...record, size: 99 },
      { ...record, savedAt: NaN },
      { ...record, cleared: 'yes' },
      { ...record, elapsedSeconds: -1 },
      { ...record, history: [999] },
      { ...record, history: [0.5] },
      { ...record, explored: [999] },
      { ...record, explored: [0.5] },
      { ...record, explored: null },
      { ...record, explored: Array(82).fill(0) },
    ])
      expect(gameSchema.validate(bad)).toBeNull();
    let finished = session;
    for (const action of solution(session)) finished = move(finished, action)!;
    expect(gameSchema.validate(toPersisted(finished, 100))).toBeNull();
    expect(restore(toPersisted(undo(finished)!, 100))?.cleared).toBe(true);
    expect(gameSchema.validate({ ...record, injected: true })).toEqual(record);
    expect(flagsSchema.validate({ schemaVersion: 1, tutorialCompleted: 1 })).toBeNull();
    expect(prefsSchema.validate({ schemaVersion: 1, size: 'toString' })).toBeNull();
    expect(statsSchema.validate(statsSchema.defaultValue())).toEqual(statsSchema.defaultValue());
  });
  it('roundtrips more than 100,000 legal moves and preserves Undo', async () => {
    const kv = createMemoryKV();
    const opening = createSession(5, 42);
    const next = destinations(opening.board, opening.size, opening.position)[0]!;
    const back = 0;
    // Every pair returns to the entrance. Build the fixture linearly, then take
    // the normal step that previously made a valid saved game unrestorable.
    const history = Array.from({ length: 100_000 }, (_, i) => (i % 2 ? back : next));
    const session = move({ ...opening, history, elapsedSeconds: 123 }, next)!;
    expect(session.history).toHaveLength(100_001);
    await saveGame(session, kv);
    const restored = await loadSavedGame(kv);
    expect(restored).toEqual(session);
    const undone = undo(restored!)!;
    expect(undone).toEqual({ ...opening, history, explored: [0, next], elapsedSeconds: 123 });
    await saveGame(undone, kv);
    expect(await loadSavedGame(kv)).toEqual(undone);
  });
  it('rejects an illegal action after 100,000 legal moves', async () => {
    const kv = createMemoryKV();
    const opening = createSession(5, 42);
    const next = destinations(opening.board, opening.size, opening.position)[0]!;
    const history = Array.from({ length: 100_000 }, (_, i) => (i % 2 ? 0 : next));
    // The complete pairs end at the entrance; staying there is not a step.
    history.push(0);
    await kv.set(gameSchema.key, JSON.stringify({ ...toPersisted(opening, 100), history }));
    expect(await loadSavedGame(kv)).toBeNull();
  });
  it('keeps explored dead ends after undo, saving and resuming', async () => {
    const kv = createMemoryKV();
    const opening = createSession(7, 42);
    const target = destinations(opening.board, 7, 0)[0]!;
    const undone = undo(move(opening, target)!)!;
    await saveGame(undone, kv);
    const restored = await loadSavedGame(kv);
    expect(restored).toEqual(undone);
    expect(restored!.history).toEqual([]);
    expect(restored!.explored).toEqual([0, target]);
  });
  it('keeps the completed maze revealed after Undo and resume', async () => {
    const kv = createMemoryKV();
    let session = createSession(7, 42);
    for (const target of solution(session)) session = move(session, target)!;
    expect(revealedCells(session).size).toBe(49);
    session = undo(session)!;
    expect(session.status).toBe('playing');
    expect(revealedCells(session).size).toBe(49);
    await saveGame(session, kv);
    expect(revealedCells((await loadSavedGame(kv))!).size).toBe(49);
    expect(revealedCells(createSession(7, 42)).size).toBe(3);
  });
});
