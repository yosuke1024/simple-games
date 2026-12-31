import { expect, it } from 'vitest';
import { createMemoryKV } from '../../../storage/kv';
import { start, play, legalMoves, current } from '../game';
import { gameSchema, toPersisted, restore } from './schemas';
import { saveGame, loadSavedGame } from './gamePersistence';

it('round trips real moves, preserves play time and rejects corrupted input', async () => {
  const kv = createMemoryKV();
  const initial = start({ side: 1, difficulty: 'normal' }, 12);
  const played = play(initial, legalMoves(current(initial))[0]!);
  const s = { ...played, elapsedSeconds: 56 };
  const record = toPersisted(s, 200);
  expect(restore(record)).toEqual(s);
  expect(gameSchema.validate(record)).toEqual(record);
  expect(gameSchema.validate({ ...record, elapsedSeconds: -1 })).toBeNull();
  expect(
    gameSchema.validate({ ...record, moves: [{ from: 0, to: 10, promote: true }] }),
  ).toBeNull();
  for (const invalid of [null, [], 1, {}, 'X', { schemaVersion: 1, savedAt: 0, elapsedSeconds: 1 }])
    expect(gameSchema.validate(invalid)).toBeNull();
  await saveGame(s, kv);
  expect(await loadSavedGame(kv)).toEqual(s);
  await saveGame({ ...s, status: 'won' }, kv);
  expect(await kv.get(gameSchema.key)).toBeNull();
});
