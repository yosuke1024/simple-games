import type { ClubConnection } from '@/storage/schemas';
import { ClubApiError } from '../api/errors';
import {
  createRecordsClient,
  type OwnerRecords,
  type RecordDaily,
  type RecordTable,
} from '../api/ownerRecords';
import { currentTables, isCurrentBoard } from '../contract/challenge';

export const tableKey = (row: Pick<RecordTable, 'gameId' | 'paramsKey'>) =>
  JSON.stringify([row.gameId, row.paramsKey]);
const dailyKey = (row: RecordDaily) => row.challengeId;

function append<T>(existing: T[], page: T[], key: (item: T) => string) {
  const seen = new Set(existing.map(key));
  const rows = [...existing];
  for (const item of page) {
    const id = key(item);
    if (!seen.has(id)) {
      seen.add(id);
      rows.push(item);
    }
  }
  return rows;
}

/** The two cursors advance independently. Omitting an exhausted cursor
 * returns page one again, which must not change the user's selection.
 * Exclude tables and boards this version of a game no longer makes. */
export async function readRecords(
  connection: ClubConnection,
  daily: string,
  previous?: OwnerRecords,
): Promise<OwnerRecords> {
  const page = await createRecordsClient(connection.endpoint, connection.memberToken).records({
    daily,
    ...(previous?.nextAfter ? { after: previous.nextAfter } : {}),
    ...(previous?.nextDailyAfter ? { dailyAfter: previous.nextDailyAfter } : {}),
  });
  if (page.club.id !== connection.clubId) throw new ClubApiError('malformed_response', 0);
  const tablesDone = previous?.nextAfter === null;
  const dailyDone = previous?.nextDailyAfter === null;
  return {
    ...page,
    tables: tablesDone
      ? previous.tables
      : append(previous?.tables ?? [], currentTables(page.tables), tableKey),
    daily: dailyDone
      ? previous.daily
      : append(
          previous?.daily ?? [],
          page.daily.filter((row) => isCurrentBoard(row.gameId, row.params)),
          dailyKey,
        ),
    nextAfter: tablesDone || page.nextAfter === previous?.nextAfter ? null : page.nextAfter,
    nextDailyAfter:
      dailyDone || page.nextDailyAfter === previous?.nextDailyAfter ? null : page.nextDailyAfter,
  };
}
