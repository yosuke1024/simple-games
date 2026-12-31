import { expect, it } from 'vitest';
import { createMemoryKV } from '../../../storage/kv';
import { start, mark, play, scoring, resumePlay } from '../game';
import { gameSchema, toPersisted, restore } from './schemas';
import { saveGame, loadSavedGame } from './gamePersistence';

it('round trips real moves, preserves play time and rejects corrupted input', async () => {
  const kv = createMemoryKV();
  const initial = start({ side: 1, difficulty: 'normal' }, 12);
  const played = play(initial, 40);
  const s = { ...played, elapsedSeconds: 56 };
  const record = toPersisted(s, 200);
  expect(restore(record)).toEqual(s);
  expect(gameSchema.validate(record)).toEqual(record);
  expect(gameSchema.validate({ ...record, elapsedSeconds: -1 })).toBeNull();
  expect(gameSchema.validate({ ...record, moves: [1, 1] })).toBeNull();
  for (const invalid of [null, [], 1, {}, 'X', { schemaVersion: 1, savedAt: 0, elapsedSeconds: 1 }])
    expect(gameSchema.validate(invalid)).toBeNull();
  await saveGame(s, kv);
  expect(await loadSavedGame(kv)).toEqual(s);
  await saveGame({ ...s, status: 'won' }, kv);
  expect(await kv.get(gameSchema.key)).toBeNull();
});

it('persists adjudication, rejects partial dead groups and replays a resumption', () => {
  const s = [0, 80, 1, 79, -1, -1].reduce(play, start({ side: 1, difficulty: 'normal' }));
  expect(scoring(s)).toBe(true);
  const marked = mark(s, 79);
  expect(restore(toPersisted(marked, 8))).toEqual(marked);
  expect(restore({ ...toPersisted(marked, 8), dead: [80] })).toBeNull();
  const resumed = play(resumePlay(s), 40);
  expect(restore(toPersisted(resumed, 8))).toEqual(resumed);
});
