/**
 * One Club (club.md §9「Club」): your rankings, today's dailies, the rankings as
 * shelves of games and one `Members` row, read when the screen opens and again
 * only on `Reload`. No timer, no polling. Coming back from a table, a daily or
 * the Members screen shows what the screen already had (`cached`, kept by
 * ClubRoot) instead of reading it all again. The members themselves — the
 * list, the Owner's Reported / Rename / Remove — are the Members screen's; it
 * reads the lists this screen holds. The Owner's Invite and the Settings panel
 * (change your name, Disconnect — §8-5, §9) live here, as panels over the same
 * data. Invite is hidden while Private Clubs are off.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createClient, REQUEST_TIMEOUT_MS, type ClubClient } from '../api/client';
import { ClubApiError } from '../api/errors';
import type { Challenge, Member, RankingMine, RankingSummary, ReportedMember } from '../api/types';
import type { ClubSettings } from '../api/managementTypes';
import { updateClubGames } from '../storage/connections';
import { contractFor, currentTables, gameTitle, isCurrentBoard } from '../contract/challenge';
import { PUBLIC_CLUB_ENDPOINT } from '../public';
import { flushOutbox, type FlushReport } from '../storage/outbox';
import { GAME_CATEGORIES } from '@/app/registry';
import { InvitePanel } from './InvitePanel';
import type { ClubConnection } from '@/storage/schemas';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { GameTile } from '@/ui/components/GameTile';
import {
  IconAdjust,
  IconChart,
  IconChevronRight,
  IconGear,
  IconGrid,
  IconShare,
} from '@/ui/components/icons';
import { ClubTabPanel } from './navigation';
import { useSettings } from '@/state/SettingsContext';
import { PRIVATE_CLUBS_ENABLED, MANAGED_CLUB_ORIGIN } from '@/ui/clubFeatures';
import {
  ActionFeedback,
  ClubLink,
  errorText,
  modeLabel,
  NICKNAME_MAX,
  ScreenFrame,
  sortModes,
  todayLocal,
  type T,
} from './common';
import { retiredByShelf, shelfGames, sortByShelf, StandingRow } from './standings';

export interface ClubData {
  /** Challenges tagged with today's daily date (everyone's daily meets here). */
  today: Challenge[];
  /** The local date `today` was asked for, so the answer can be held to it. */
  todayDate: string;
  /** `GET /rankings`, only the tables this build's contracts make (`currentTables`). */
  rankings: RankingSummary[];
  /**
   * The tables the viewer is in (`GET /rankings/mine`), a retired one included (the screen
   * splits them: `sortByShelf` / `retiredByShelf`); empty from a server without the route.
   */
  mine: RankingMine[];
  /** The newest page of members, and the older pages the Members screen has read since. */
  members: Member[];
  /** All members, of whom `members` is the newest page (and the older ones read). */
  memberCount: number;
  /**
   * The Members screen found no older page to ask for: the last one added nobody, or the
   * server has no `?before=` route (club.md §9「Members」). It lives with the lists it
   * describes, so it survives a member's view and goes when the Club reads them anew.
   */
  olderExhausted?: boolean;
  /** Owner only: members others reported, most reported first; the Members screen shows them. */
  reported: ReportedMember[];
  /** The club's name as the server has it now. */
  clubName: string;
  settings?: ClubSettings;
  /**
   * Owner of a managed Club only: the requests waiting for a decision, read with the
   * lists when the screen opens or is reloaded — never polled, never pushed (2026-10-24).
   */
  waitingRequests?: number;
}

/**
 * How long a Club screen waits for its own flush before reading the lists: one
 * request's timeout and a beat, so a flush that could not reach the Club reports
 * it first (and the screen says so without asking again).
 */
const FLUSH_WAIT_MS = REQUEST_TIMEOUT_MS + 1_000;

const isManagedClub = (endpoint: string) => /\/clubs\/[A-Za-z0-9_-]+$/.test(endpoint);

export type ClubPanel = 'none' | 'invite' | 'settings';

export function challengeTitle(challenge: Challenge, t: T): string {
  const game = gameTitle(challenge.gameId) ?? challenge.gameId;
  const contract = contractFor(challenge.gameId);
  const params = contract?.validateParams(challenge.params);
  const key = params && contract ? contract.paramsKey(params) : null;
  const mode = key !== null ? modeLabel(challenge.gameId, key, t, challenge.daily !== null) : null;
  const title = mode !== null ? `${game} · ${mode}` : game;
  return challenge.daily !== null ? `${title} · ${t('clubDaily')}` : title;
}

export function ClubScreen({
  navigation,
  connection,
  panel,
  cached,
  refresh = false,
  onData,
  onPanel,
  onBack,
  onOpenChallenge,
  onOpenRanking,
  onOpenMembers,
  onDisconnect,
  onRenamed,
  onRenamedMe,
  onAcceptAutoSend,
  onManage,
  onRecords,
  onAlbums,
  onAllClubs,
  expiryNotice,
}: {
  navigation?: ReactNode;
  connection: ClubConnection;
  panel: ClubPanel;
  /** What this screen showed before a table or a daily was opened over it; undefined on a fresh open. */
  cached?: ClubData;
  /** Something the person did on the screen above changed the lists: read them again (not a resend). */
  refresh?: boolean;
  /** Every list this screen now holds, for ClubRoot to keep across a round trip. */
  onData: (data: ClubData) => void;
  onPanel: (panel: ClubPanel) => void;
  onBack: () => void;
  onOpenChallenge: (challengeId: string) => void;
  /** A game's tables: `paramsKey` is the mode to show first (null: the table screen's first). */
  onOpenRanking: (gameId: string, paramsKey: string | null, tables: RankingSummary[]) => void;
  /** The `Members` row: the list is its own screen, fed by the lists this one holds. */
  onOpenMembers: () => void;
  onDisconnect: () => Promise<void>;
  /** The server's name for the club differs from the cached one. */
  onRenamed: (clubName: string) => void;
  /** The owner renamed this member: the server's nickname differs from the stored one. */
  onRenamedMe: (nickname: string) => Promise<void>;
  /** The player accepted the automatic-send disclosure shown for a connection that never saw it. */
  onAcceptAutoSend: () => Promise<void>;
  onManage?: () => void;
  onRecords?: () => void;
  onAlbums?: () => void;
  onAllClubs?: () => void;
  /** The owner's expiry notice, when ClubRoot decides this screen shows it (managed-clubs.md chapter 9 「期限のお知らせ」). */
  expiryNotice?: ReactNode;
}) {
  const { t } = useSettings();
  const [data, setData] = useState<ClubData | null>(cached ?? null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(cached === undefined || refresh);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const clientRef = useRef<ClubClient | null>(null);
  const alive = useRef(true);

  const clubName = data?.clubName ?? connection.clubName;
  const isOwner = connection.role === 'owner';
  const isManaged = isManagedClub(connection.endpoint);
  const inviteEnabled = PRIVATE_CLUBS_ENABLED || isManaged;

  const client = () => {
    clientRef.current ??= createClient(connection.endpoint, connection.memberToken);
    return clientRef.current;
  };

  /** `resend`: the person opened the screen or pressed Reload (the only times it resends). */
  const load = useCallback(
    async (resend = false) => {
      const api = client();
      setLoading(true);
      setError(null);
      try {
        if (resend) {
          // Best effort, oldest first (club.md §10): results that waited get their
          // turn when the screen opens and when the person presses Reload, both their
          // own actions (判断 38) — not when the screen reads the lists again after one
          // of its own actions (your own rename from Settings, or a return from a screen
          // that changed them). The flush queues behind one a result screen may still be
          // running for this Club (outbox.ts `flushing`), so the screen waits for it at
          // most one request's time and a beat — long enough for a flush whose request
          // times out to say so — and then the flush carries on by itself.
          let wait: ReturnType<typeof setTimeout> | undefined;
          let flush: FlushReport | undefined;
          try {
            flush = await Promise.race([
              flushOutbox(connection.endpoint, api),
              new Promise<undefined>((resolve) => {
                wait = setTimeout(() => resolve(undefined), FLUSH_WAIT_MS);
              }),
            ]);
          } catch {
            /* the lists below say whether the club is reachable */
          } finally {
            clearTimeout(wait);
          }
          if (!alive.current) return;
          // The flush has just failed to reach the Club: asking for the lists would only
          // wait out the same timeout again before saying the same thing.
          if (flush?.unreachable) throw new ClubApiError('unreachable', null, 'Club not reachable');
        }
        const todayDate = todayLocal();
        // A server from before a route has no such route: an empty list, not an error.
        // Anything else is a failure the person must see (club.md §10).
        const orEmpty = <V,>(e: unknown): V[] => {
          if (e instanceof ClubApiError && e.code === 'not_found') return [];
          throw e;
        };
        // Four requests, and a fifth for the owner alone (club.md §10).
        const [club, today, rankings, mine, reported, settings] = await Promise.all([
          api.club(),
          api.challenges({ daily: todayDate }),
          api.rankings(),
          api.rankingsMine().catch((e: unknown) => orEmpty<RankingMine>(e)),
          isOwner
            ? api.reportedMembers().catch((e: unknown) => orEmpty<ReportedMember>(e))
            : Promise.resolve([] as ReportedMember[]),
          isManaged ? api.settings() : Promise.resolve(undefined),
        ]);
        // After the lists, on its own: a failure here must not hide the Club itself.
        const waiting =
          isOwner && isManaged
            ? await api
                .joinRequests()
                .then((rows) => rows.filter((r) => r.status === 'pending').length)
                .catch(() => undefined)
            : undefined;
        if (!alive.current) return;
        if (settings) {
          // A failed local cache refresh must not hide the lists we just read.
          await updateClubGames(connection.endpoint, settings.allowedGameIds).catch(
            (error: unknown) => {
              if (alive.current) setError(errorText(error, t, connection.clubName));
            },
          );
        }
        if (!alive.current) return;
        setData({
          clubName: club.club.name,
          members: club.members,
          memberCount: club.memberCount,
          reported,
          today,
          todayDate,
          // Only the tables this build's contracts make: a retired one (104-card Spider)
          // is another game's, so no shelf or chip shows it and no tile opens it. The
          // viewer's own rows in one stay, for "Your rankings" to offer their deletion.
          rankings: currentTables(rankings),
          mine,
          ...(settings ? { settings } : {}),
          ...(waiting !== undefined ? { waitingRequests: waiting } : {}),
        });
        if (club.club.name !== connection.clubName) onRenamed(club.club.name);
        if (club.me.nickname !== connection.nickname) await onRenamedMe(club.me.nickname);
      } catch (e) {
        if (alive.current) setError(errorText(e, t, connection.clubName));
      } finally {
        if (alive.current) setLoading(false);
      }
    },
    // `t` and `onRenamed` change identity without changing what is fetched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [connection.endpoint, connection.memberToken, connection.clubName, connection.nickname],
  );

  useEffect(() => {
    alive.current = true;
    // A fresh open reads (and resends); a return from a table shows what it had,
    // reading again only when something was changed up there.
    if (cached === undefined) void load(true);
    else if (refresh) void load();
    return () => {
      alive.current = false;
    };
    // Once per open; `Reload` is the only other fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection.endpoint]);

  // ClubRoot keeps the latest lists, so the way back from a table needs no request.
  useEffect(() => {
    if (data !== null) onData(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Held to the date asked for: a server that predates `?daily=` ignores the
  // parameter and answers with its ordinary list, which is not today's. A daily
  // another version of the game made is not this build's board (club.md §6-0):
  // listed only when it is `mine` — the viewer has a result in it (or withdrew
  // from it) — so their own result can still be deleted there; it opens with no Play.
  const allowed = (id: string) =>
    data?.settings?.allowedGameIds == null || data.settings.allowedGameIds.includes(id);
  const games = shelfGames();
  for (const id of games.keys()) if (!allowed(id)) games.delete(id);

  // A daily from a preview build is subject to the same visibility and
  // deletion rules as a daily from a different version of the board.
  const todays = (data?.today ?? []).filter(
    (c) =>
      allowed(c.gameId) &&
      contractFor(c.gameId) !== null &&
      (c.mine || (games.has(c.gameId) && isCurrentBoard(c.gameId, c.params))) &&
      c.daily === data?.todayDate,
  );

  const rankings = (data?.rankings ?? []).filter((r) => games.has(r.gameId));
  const tablesOf = (gameId: string) => rankings.filter((r) => r.gameId === gameId);
  // The shelves' order, fixed (club.md §9): never by rank, never by recency. A retired
  // table the viewer is in comes after the current ones, under its own name, and never
  // chooses the mode a tile opens.
  const mine = sortByShelf(data?.mine ?? [], games);
  const retiredMine = retiredByShelf(data?.mine ?? [], games);
  const shelves = GAME_CATEGORIES.map((category) => ({
    category,
    games: [...games.values()]
      .map(({ game }) => game)
      .filter(
        (game) => game.category === category.id && rankings.some((r) => r.gameId === game.id),
      ),
  })).filter((shelf) => shelf.games.length > 0);

  /** A shelf's tile: the mode the viewer has a row in first, else the game's first mode. */
  const openGame = (gameId: string) => {
    const tables = tablesOf(gameId);
    const modes = sortModes(
      gameId,
      tables.map((r) => r.paramsKey),
    );
    const own = new Set(mine.filter((m) => m.gameId === gameId).map((m) => m.paramsKey));
    onOpenRanking(gameId, modes.find((key) => own.has(key)) ?? modes[0] ?? null, tables);
  };

  const accept = async () => {
    if (savingConsent) return;
    setSavingConsent(true);
    setConsentError(null);
    try {
      await onAcceptAutoSend();
    } catch (error) {
      if (alive.current) setConsentError(errorText(error, t, connection.clubName));
    } finally {
      if (alive.current) setSavingConsent(false);
    }
  };

  // The owner's invite panel exists only while Private Clubs are on (club.md §14, decision 44).
  if (panel === 'invite' && inviteEnabled) {
    return (
      <InvitePanel
        clubName={clubName}
        approvalRequired={data?.settings?.approvalRequired === true}
        client={client()}
        t={t}
        onBack={() => onPanel('none')}
      />
    );
  }
  if (panel === 'settings') {
    return (
      <MemberSettings
        connection={connection}
        clubName={clubName}
        members={data?.members ?? null}
        onBack={() => onPanel('none')}
        onDisconnect={onDisconnect}
        onRenamedMe={async (nickname) => {
          await onRenamedMe(nickname);
          // Refresh the lists only when the player came from them.
          if (alive.current) void load();
        }}
      />
    );
  }

  return (
    <ScreenFrame
      title={clubName}
      onBack={onBack}
      t={t}
      right={
        <span className="club-header-actions">
          {isOwner && inviteEnabled ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={t('clubInvite')}
              title={t('clubInvite')}
              onClick={() => onPanel('invite')}
            >
              <IconShare />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-btn"
            aria-label={t('clubSettings')}
            title={t('clubSettings')}
            onClick={() => onPanel('settings')}
          >
            <IconGear />
          </button>
        </span>
      }
    >
      {navigation}
      <ClubTabPanel tab={navigation ? 'records' : undefined}>
        {connection.autoSend === true ? null : (
          // A connection from before results were sent by themselves never saw the
          // disclosure, so nothing is sent until its owner accepts it here (club.md §4-1).
          // Not pressing it changes nothing else: the Club stays fully usable.
          <div className="club-consent">
            <p className="club-disclosure">
              {t(isManaged ? 'clubManagedJoinDisclosure' : 'clubAutoSendDisclosure')}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={savingConsent}
              onClick={() => void accept()}
            >
              {t('clubAutoSendAccept')}
            </button>
            {consentError ? <ActionFeedback>{consentError}</ActionFeedback> : null}
          </div>
        )}
        <div className="club-toolbar">
          {MANAGED_CLUB_ORIGIN && onAllClubs ? (
            <button className="club-text-btn" onClick={onAllClubs}>
              {t('clubAllClubs')}
            </button>
          ) : null}
          <button
            type="button"
            className="club-text-btn"
            disabled={loading}
            onClick={() => void load(true)}
          >
            {t('clubReload')}
          </button>
          {loading ? <span className="club-quiet">{t('clubLoading')}</span> : null}
        </div>
        {error ? (
          <p className="club-note club-note-error" role="alert">
            {error}
          </p>
        ) : null}
        {/* Where the waiting-requests row sits, but before the lists: it comes from the
          device, so it does not wait for the Club's answer. */}
        {expiryNotice}

        {data ? (
          <>
            {isOwner && onManage && (data.waitingRequests ?? 0) > 0 ? (
              <button
                type="button"
                className="settings-row club-line club-waiting"
                onClick={onManage}
              >
                <span className="settings-row-label">
                  {t('clubJoinRequestsWaiting', { n: data.waitingRequests ?? 0 })}
                </span>
                <span className="settings-row-chevron" aria-hidden="true">
                  <IconChevronRight />
                </span>
              </button>
            ) : null}
            {isManaged && ((isOwner && (onManage || onRecords)) || onAlbums) ? (
              <div className="club-choices club-tools">
                {isOwner && onManage ? (
                  <ClubLink icon={<IconAdjust />} title={t('clubManageClub')} onOpen={onManage} />
                ) : null}
                {isOwner && onRecords ? (
                  <ClubLink icon={<IconChart />} title={t('clubRecordBook')} onOpen={onRecords} />
                ) : null}
                {onAlbums ? (
                  <ClubLink icon={<IconGrid />} title={t('clubAlbums')} onOpen={onAlbums} />
                ) : null}
              </div>
            ) : null}
            {mine.length + retiredMine.length > 0 ? (
              <>
                <h2 className="home-section-label club-section">{t('clubMyRankings')}</h2>
                {mine.map((row) => (
                  <StandingRow
                    key={`${row.gameId}:${row.paramsKey}`}
                    row={row}
                    game={games.get(row.gameId)!.game}
                    t={t}
                    onOpen={() => onOpenRanking(row.gameId, row.paramsKey, tablesOf(row.gameId))}
                  />
                ))}
                {/* A retired table opens alone, with no chips of the current tables beside it:
                  its rows are read, and the viewer's deleted, there (RankingScreen). */}
                {retiredMine.map((row) => (
                  <StandingRow
                    key={`${row.gameId}:${row.paramsKey}`}
                    row={row}
                    game={games.get(row.gameId)!.game}
                    t={t}
                    onOpen={() => onOpenRanking(row.gameId, row.paramsKey, [])}
                  />
                ))}
              </>
            ) : null}

            {todays.length > 0 ? (
              <>
                <h2 className="home-section-label club-section">{t('clubToday')}</h2>
                {todays.map((c) => (
                  <ChallengeRow key={c.id} challenge={c} t={t} onOpen={onOpenChallenge} />
                ))}
              </>
            ) : null}

            <h2 className="home-section-label club-section">{t('clubRankings')}</h2>
            {shelves.length === 0 ? <p className="club-quiet">{t('clubNothingYet')}</p> : null}
            {shelves.map(({ category, games: shelf }) => (
              // The home's shelves (CollectionHomeScreen): the same category headings,
              // the same tiles, the same order; only the games with a table are on them.
              <div key={category.id} className="club-shelf">
                <h3 className="home-section-label club-shelf-label">{t(category.headingKey)}</h3>
                <div className="game-grid">
                  {shelf.map((game) => (
                    <button
                      key={game.id}
                      type="button"
                      className="game-cell"
                      aria-label={game.title}
                      onClick={() => openGame(game.id)}
                    >
                      <GameTile game={game} />
                      <span className="game-cell-title">{game.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {/* The people are their own screen (club.md §9「Members」): this row is the way in. */}
            <button
              type="button"
              className="settings-row club-line"
              aria-label={`${t('clubMembers')} · ${t('clubMembersCount', { n: data.memberCount })}`}
              onClick={onOpenMembers}
            >
              <span className="settings-row-label">{t('clubMembers')}</span>
              <span className="settings-row-value">
                {t('clubMembersCount', { n: data.memberCount })}
              </span>
              <span className="settings-row-chevron" aria-hidden="true">
                <IconChevronRight />
              </span>
            </button>
          </>
        ) : null}
      </ClubTabPanel>
    </ScreenFrame>
  );
}

function ChallengeRow({
  challenge,
  t,
  onOpen,
}: {
  challenge: Challenge;
  t: T;
  onOpen: (id: string) => void;
}) {
  const label = `${challengeTitle(challenge, t)} · ${t('clubBy', { name: challenge.createdBy.nickname })}`;
  return (
    <button
      type="button"
      className="settings-row club-line"
      aria-label={label}
      onClick={() => onOpen(challenge.id)}
    >
      <span className="settings-row-label">{label}</span>
      <span className="settings-row-chevron" aria-hidden="true">
        <IconChevronRight />
      </span>
    </button>
  );
}

/**
 * Settings (club.md §9): change your name, Disconnect. Leaving and deleting
 * one's records are independent (decision 42): Disconnect keeps your records
 * on the server. Disconnect is this device only; the server and
 * the others carry on. How to stop paying for the server is said only to an owner
 * of a Club someone hosts themselves — a Public member has no server to delete.
 */
export function MemberSettings({
  connection,
  clubName = connection.clubName,
  members,
  expiryNotice,
  onBack,
  onDisconnect,
  onRenamedMe,
}: {
  connection: ClubConnection;
  clubName?: string;
  members?: Member[] | null;
  expiryNotice?: ReactNode;
  onBack: () => void;
  onDisconnect: () => Promise<void>;
  onRenamedMe: (nickname: string) => Promise<void>;
}) {
  const { t } = useSettings();
  const { nickname, memberId: selfId, endpoint, memberToken } = connection;
  const isOwner = connection.role === 'owner';
  const isPublic = endpoint === PUBLIC_CLUB_ENDPOINT;
  const isManaged = isManagedClub(endpoint);
  // Only a self-hosted owner needs the member list for the disconnect warning.
  // The gear already has it. The direct entry never requests the rankings.
  const [ownerMembers, setOwnerMembers] = useState<Member[] | null>(null);
  useEffect(() => {
    if (members !== undefined || !isOwner || isPublic || isManaged) return;
    let active = true;
    void createClient(endpoint, memberToken)
      .club()
      .then(
        (club) => {
          if (active) setOwnerMembers(club.members);
        },
        () => {
          /* Disconnect must remain available offline. */
        },
      );
    return () => {
      active = false;
    };
  }, [members, isOwner, isPublic, isManaged, endpoint, memberToken]);
  /**
   * Your own name (club.md §5-3, §9): the server renames the member and the
   * name on their results; reports against them stay. Throws for the panel to show.
   */
  const acceptedName = useRef<string | null>(null);
  const changeName = async (nickname: string) => {
    // A retry after a local failure only needs to save the accepted name.
    if (acceptedName.current !== nickname) {
      const member = await createClient(endpoint, memberToken).renameSelf(nickname);
      acceptedName.current = member.nickname;
    }
    await onRenamedMe(acceptedName.current);
    acceptedName.current = null;
  };

  const [confirm, setConfirm] = useState(false);
  const [text, setText] = useState(nickname);
  // An owner rename learned after load: follow it while the field is still the name it showed.
  const shown = useRef(nickname);
  useEffect(() => {
    setText((typed) => (typed === shown.current ? nickname : typed));
    shown.current = nickname;
  }, [nickname]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const knownMembers = members ?? ownerMembers;
  const onlyOwner =
    isOwner &&
    knownMembers !== null &&
    !knownMembers.some((m) => m.role === 'owner' && m.id !== selfId);

  const trimmed = text.trim();
  const nameOk = trimmed.length >= 1 && trimmed.length <= NICKNAME_MAX && trimmed !== nickname;

  const run = async (action: 'rename' | 'disconnect') => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      if (action === 'disconnect') {
        await onDisconnect();
      } else {
        await changeName(trimmed);
        if (alive.current) {
          setText(trimmed);
          setNote({ kind: 'saved', text: t('clubNameSaved') });
        }
      }
    } catch (e) {
      if (alive.current) setNote({ kind: 'error', text: errorText(e, t, clubName) });
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  return (
    <ScreenFrame
      title={t('clubSettings')}
      onBack={onBack}
      t={t}
      dialog={
        confirm && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubDisconnect')}
            body={[
              t('clubDisconnectBody', { club: clubName }),
              isOwner && !isPublic && !isManaged ? t('clubDisconnectHostingNote') : null,
              onlyOwner && !isManaged ? t('clubDisconnectLastOwner') : null,
            ]
              .filter((part): part is string => part !== null)
              .join(' ')}
            cancelLabel={t('cancel')}
            confirmLabel={t('clubDisconnectConfirm')}
            danger
            onCancel={() => setConfirm(false)}
            onConfirm={() => {
              setConfirm(false);
              void run('disconnect');
            }}
          />
        )
      }
    >
      {expiryNotice}
      <h2 className="home-section-label club-section">{t('clubChangeName')}</h2>
      <form
        className="club-rename"
        onSubmit={(event) => {
          event.preventDefault();
          if (nameOk && !busy) void run('rename');
        }}
      >
        <input
          className="club-input"
          type="text"
          maxLength={NICKNAME_MAX}
          autoComplete="off"
          readOnly={busy}
          value={text}
          aria-label={t('clubChangeName')}
          onChange={(event) => {
            setNote(null);
            setText(event.target.value);
          }}
        />
        <div className="club-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || !nameOk}>
            {t('clubSave')}
          </button>
        </div>
      </form>
      {note ? <ActionFeedback success={note.kind === 'saved'}>{note.text}</ActionFeedback> : null}
      <button
        type="button"
        className="settings-row settings-row-danger"
        disabled={busy}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setConfirm(true);
        }}
      >
        <span className="settings-row-label">{t('clubDisconnect')}</span>
        <span className="settings-row-chevron" aria-hidden="true">
          <IconChevronRight />
        </span>
      </button>
    </ScreenFrame>
  );
}
