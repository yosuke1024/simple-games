import { roundHole } from '../game/round';
import { statsSchema, unlocked } from './schemas';
import { expect, it } from 'vitest';
import { createMemoryKV } from '../../../storage/kv';
import { start, dailyLevel, shoot } from '../game';
import { gameSchema, toPersisted, restore, dailyGameSchema } from './schemas';
import { saveGame, loadSavedGames } from './gamePersistence';

it('round trips real moves, preserves play time and rejects corrupted input', async () => {
  const kv = createMemoryKV();
  const initial = start(1);
  const played = shoot(initial, { angle: 45, power: 38 }).session;
  const s = { ...played, elapsedSeconds: 56 };
  const record = toPersisted(s, 200);
  expect(restore(record)).toEqual(s);
  expect(gameSchema.validate(record)).toEqual(record);
  expect(gameSchema.validate({ ...record, elapsedSeconds: -1 })).toBeNull();
  expect(gameSchema.validate({ ...record, ball: { x: 1, y: 2 } })).toBeNull();
  for (const invalid of [null, [], 1, {}, 'X', { schemaVersion: 1, savedAt: 0, elapsedSeconds: 1 }])
    expect(gameSchema.validate(invalid)).toBeNull();
  await saveGame(s, kv);
  expect((await loadSavedGames(kv)).sessions.level).toEqual(s);
  await saveGame({ ...s, status: 'won' }, kv);
  expect(await kv.get(gameSchema.key)).toBeNull();
});
it('keeps daily and numbered positions independent and deletes only a stale daily', async () => {
  const kv = createMemoryKV();
  const today = '2026-12-31',
    day = start(dailyLevel(today), today),
    level = start(7);
  expect(dailyGameSchema.validate(toPersisted(level, 1))).toBeNull();
  expect(gameSchema.validate(toPersisted(day, 1))).toBeNull();
  expect(dailyGameSchema.validate(toPersisted(day, 1))).toBeTruthy();
  expect(dailyGameSchema.validate({ ...toPersisted(day, 1), level: 1 })).toBeNull();
  await saveGame(level, kv);
  await saveGame(day, kv);
  expect((await loadSavedGames(kv, today)).sessions).toEqual({ level, daily: day });
  expect((await loadSavedGames(kv, '2027-01-01')).sessions).toEqual({ level, daily: null });
  expect(await kv.get(dailyGameSchema.key)).toBeNull();
});

it('restores round scores only on the matching tee and reads legacy stats', () => {
  const saved = toPersisted(roundHole(0, [4, 3]), 42);
  expect(restore(saved)).toEqual(roundHole(0, [4, 3]));
  expect(restore({ ...saved, level: 1 })).toBeNull();
  for (const scores of [[0, 1], [1, 2.1], Array(18).fill(2)])
    expect(restore({ ...saved, round: { index: 0, scores } })).toBeNull();
  const old = {
    schemaVersion: 1,
    completed: 100,
    best: { 1: 1, 100: 3 },
    daily: {},
    totalPlaySeconds: 800,
  };
  const parsed = statsSchema.validate(old)!;
  expect(parsed.best).toEqual(old.best);
  expect(unlocked(parsed)).toBe(0);
  expect(statsSchema.validate({ ...old, courseBest: { 1: 60 } })).toBeNull();
});
