/**
 * The Club House screens (docs/architecture/club.md §9). One component owns
 * the small stack of screens — Discover / All Clubs / Join / Club / Members /
 * Member / Challenge / Ranking — and the hardware back button, so Core sees a
 * single mounted thing that calls `onBack` at the root. Nothing here polls;
 * every request starts from something the person did (club.md §10).
 *
 * A step on the stack keeps what its screen last read — a Club its lists, a
 * table or a daily its rows — and where the body was scrolled to when a member's
 * view was opened over it, so coming back shows it as it was instead of asking
 * the server again (club.md §9, decision 46). What a screen above changed on the
 * server (a deleted row, an erased or renamed member) marks those reads `stale`:
 * they are shown and read again. A panel or a table's mode chip changes the top
 * step in place: Back always goes where the person came from.
 *
 * The Members screen reads the lists the Club step holds and asks for nothing
 * itself (§9「Members」); what the person does there — a page of older members,
 * a rename, a removal — is written back into that step's lists
 * (`patchClubData`), so the Club screen shows it as it comes back.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { ClubNavigation } from './navigation';
import { useSettings } from '@/state/SettingsContext';
import type { ClubConnection, ManagedClubOwner, PendingClubJoin } from '@/storage/schemas';
import type { ClubInvite, ClubRootProps } from '@/ui/clubBridge';
import {
  IconAdd,
  IconChevronRight,
  IconGear,
  IconHistory,
  IconPeople,
  IconSearch,
} from '@/ui/components/icons';
import { OnlineBetaMark, ONLINE_BETA_LABEL } from '@/ui/components/OnlineBetaMark';
import { PRIVATE_CLUBS_ENABLED, MANAGED_CLUB_ORIGIN } from '@/ui/clubFeatures';
import {
  acceptAutoSend,
  addClubConnection,
  admitPendingJoin,
  departClubConnection,
  forgetPendingJoin,
  readMemberships,
  readClubOverview,
  loadManagedOwner,
  summarize,
  updateClubName,
  updateNickname,
  loadPendingJoins,
  savePendingJoin,
  subscribeManagedOwner,
} from '../storage/connections';
import type { OwnerSpace } from '../api/managed';
import { DirectoryScreen, type DirectoryView } from './DirectoryScreen';
import { ManagedScreen } from './ManagedScreen';
import { OwnerExpiryLine } from './OwnerExpiryLine';
import { expiryNotice, formatEndDate, noticeDateFromCopy, noticeKey } from '../pass/notice';
import { PendingRequestsScreen } from './PendingRequestsScreen';
import { ClubManagementScreen } from './ClubManagementScreen';
import { RecordBookScreen, type RecordBookView } from './RecordBookScreen';
import { AlbumsScreen } from './AlbumsScreen';
import { checkPendingJoin } from '../join';
import { PUBLIC_CLUB_ENDPOINT } from '../public';
import { dropOutboxFor } from '../storage/outbox';
import { ChallengeScreen, type ChallengeRead } from './ChallengeScreen';
import type { Member, MembersPage, RankingSummary } from '../api/types';
import { ClubScreen, MemberSettings, type ClubData, type ClubPanel } from './ClubScreen';
import { ClubLink, ScreenFrame } from './common';
import { JoinScreen } from './JoinScreen';
import { MemberScreen } from './MemberScreen';
import { MembersScreen } from './MembersScreen';
import { RankingScreen, type RankingRead } from './RankingScreen';
import './club.css';
import { onlineAvailable } from '../online/api';
import { useOnline } from '../online/useOnline';
import { onlineGeneration } from '../online/storage';
import {
  OnlineBalance,
  OnlineClubScreen,
  OnlineTabs,
  type OnlineTab,
  type OnlineRoomRead,
} from '../online/OnlineScreens';

// View state only: no credentials or persistence. The mounted Play screen owns
// bounded foreground refresh; cached results carry their monotonic freshness.
// Reset invalidates all reads; membership changes select a different cache key.
const onlineReads = new Map<string, OnlineRoomRead>();
let readGeneration = onlineGeneration();
function onlineRead(
  connection: ClubConnection,
  game?: ClubRootProps['onlineGame'],
): OnlineRoomRead {
  const generation = onlineGeneration();
  if (generation !== readGeneration) {
    onlineReads.clear();
    readGeneration = generation;
  }
  const key = `${connection.endpoint}:${connection.memberId}`;
  let read = onlineReads.get(key);
  if (!read || (game !== undefined && read.filter !== game)) {
    read = { filter: game ?? '', listings: null, searched: false };
    if (onlineReads.size >= 30) onlineReads.delete(onlineReads.keys().next().value!);
    onlineReads.set(key, read);
  }
  return read;
}

interface ClubStep {
  kind: 'club';
  tab?: OnlineTab;
  endpoint: string;
  panel: ClubPanel;
  /** What the Club screen last read; absent until it has, and on a fresh open. */
  data?: ClubData;
  /** A screen above changed what the lists hold (a deleted row): read them again on return. */
  stale?: boolean;
}

type Screen =
  | { kind: 'discover' }
  | { kind: 'all'; forSettings?: boolean }
  | { kind: 'member-settings'; endpoint: string }
  | {
      kind: 'join';
      invite: ClubInvite | null;
      publicClub?: boolean;
      endpoint?: string;
      clubName?: string;
    }
  | { kind: 'directory'; view?: DirectoryView }
  | { kind: 'managed' }
  | { kind: 'pending' }
  | { kind: 'manage'; endpoint: string }
  | { kind: 'albums'; connection: ClubConnection }
  | {
      kind: 'records';
      view?: RecordBookView;
      connection?: ClubConnection;
      managed?: { origin: string; owner: OwnerSpace; token: string };
    }
  | ClubStep
  /** The Club's people: the lists come from the Club step below, not from a request. */
  | {
      kind: 'members';
      endpoint: string;
      /** Where the list was scrolled to when a member's view was opened over it. */
      scrollTop?: number;
    }
  /** One member (`GET /members/:id`); `nickname` is the name that was pressed. */
  | { kind: 'member'; endpoint: string; memberId: string; nickname: string }
  | {
      kind: 'challenge';
      endpoint: string;
      challengeId: string;
      /** What the screen last read; absent until it has. */
      read?: ChallengeRead;
      /** Something changed what `read` holds: show it, and read it again. */
      stale?: boolean;
      scrollTop?: number;
    }
  | {
      kind: 'ranking';
      endpoint: string;
      gameId: string;
      /** The mode on screen; null: the game's first. */
      paramsKey: string | null;
      /** The game's tables from the Club screen's list: its modes, known without a request. */
      tables: RankingSummary[];
      /** The table the screen last read, for the mode it was read for; absent until it has. */
      read?: RankingRead;
      /** Something changed what `read` holds: show it, and read it again. */
      stale?: boolean;
      scrollTop?: number;
    };

/** What the first screen is, given who this device has joined (club.md §9「入口」). */
function rootFor(connections: readonly ClubConnection[], online = false): Screen[] {
  if (online) return [{ kind: 'all' }];
  if (connections.length === 0) return [{ kind: 'discover' }];
  if (connections.length === 1) {
    return [{ kind: 'club', endpoint: connections[0]!.endpoint, panel: 'none' }];
  }
  return [{ kind: 'all' }];
}

// Web can resume a saved owner space but cannot set one up or recover it via a store.
function canOpenOwnerSpace(owner: ManagedClubOwner | null) {
  return (
    import.meta.env.MODE !== 'web' ||
    (owner !== null && owner.origin === MANAGED_CLUB_ORIGIN && !owner.pendingTrial)
  );
}

/** The same destinations on both entry screens, in the same order. */
function ClubChoices({
  showOwner,
  joinedPublic,
  invite,
  pending,
  push,
}: {
  showOwner: boolean;
  joinedPublic: boolean;
  invite: boolean;
  pending: boolean;
  push: (next: Screen) => void;
}) {
  const { t } = useSettings();
  const link = (title: string, Icon: typeof IconPeople, next: Screen) => (
    <ClubLink icon={<Icon />} title={title} onOpen={() => push(next)} />
  );
  const canJoin = PRIVATE_CLUBS_ENABLED || MANAGED_CLUB_ORIGIN;
  if (joinedPublic && !canJoin && !pending) return null;
  return (
    <div className="club-choices">
      {joinedPublic
        ? null
        : link(t('clubJoinPublic'), IconPeople, { kind: 'join', invite: null, publicClub: true })}
      {canJoin
        ? link(t(invite ? 'clubJoinWithLink' : 'clubJoinAnother'), IconAdd, {
            kind: 'join',
            invite: null,
          })
        : null}
      {MANAGED_CLUB_ORIGIN ? (
        <>
          {link(t('clubFindClubs'), IconSearch, { kind: 'directory' })}
          {showOwner ? link(t('clubOwnerSpace'), IconGear, { kind: 'managed' }) : null}
        </>
      ) : null}
      {pending ? link(t('clubJoinRequests'), IconHistory, { kind: 'pending' }) : null}
    </div>
  );
}

export function ClubRoot(props: ClubRootProps) {
  const [stack, setStack] = useState<Screen[]>([]);
  const top = stack.at(-1);
  const panel = top?.kind === 'club' && top.panel !== 'none' ? top.panel : undefined;
  return (
    <ClubNavigation
      depth={stack.length + Number(!!panel)}
      page={panel ?? top?.kind ?? ''}
      tab={top?.kind === 'club' ? (top.tab ?? 'records') : undefined}
      onBack={props.onBack}
    >
      <ClubPages {...props} stack={stack} setStack={setStack} />
    </ClubNavigation>
  );
}

function ClubPages({
  stack,
  setStack,
  onlineGame,
  onlineEndpoint,
  clubEndpoint,
  clubTab,
  onlineSessionActive = false,
  onPlayOnline,
  entry,
  invite,
  focus,
  onBack,
  onPlayChallenge,
  onConnectionsChanged,
}: ClubRootProps & { stack: Screen[]; setStack: Dispatch<SetStateAction<Screen[]>> }) {
  const { t, locale } = useSettings();
  const onlineEnabled = onlineAvailable() && onPlayOnline !== undefined;
  const [connections, setConnections] = useState<ClubConnection[] | null>(null);
  const top = stack[stack.length - 1];
  const choosingSettings = top?.kind === 'all' && top.forSettings;
  const online = useOnline(
    onlineEnabled && connections !== null && !choosingSettings && top?.kind !== 'member-settings',
    onlineSessionActive,
  );
  const [pending, setPending] = useState<PendingClubJoin[]>([]);
  const [readError, setReadError] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  /** The device copy of the owner state: where the expiry notice reads its date (storage only). */
  const [ownerCopy, setOwnerCopy] = useState<ManagedClubOwner | null>(null);
  /**
   * Counts the reads of the device copy. Reads of the stored owner run in the order
   * they were asked for, so only the last one asked may set the copy.
   */
  const ownerReads = useRef(0);
  const alive = useRef(true);

  /** The door that opened the Club decides the first screen (club.md §9「入口」). */
  const firstScreens = (
    loaded: ClubConnection[],
    requests: PendingClubJoin[],
    owner: ManagedClubOwner | null,
    lastClubEndpoint?: string,
  ): Screen[] => {
    // The settings row edits a membership. Never mount records underneath it.
    if (entry === 'settings' && loaded.length > 0) {
      return loaded.length === 1
        ? [{ kind: 'member-settings', endpoint: loaded[0]!.endpoint }]
        : [{ kind: 'all', forSettings: true }];
    }
    const root = rootFor(loaded, onlineEnabled);
    if (clubEndpoint && loaded.some((c) => c.endpoint === clubEndpoint)) {
      return [
        ...root,
        {
          kind: 'club',
          endpoint: clubEndpoint,
          panel: 'none',
          tab: onlineEnabled && clubTab === 'play' ? 'play' : 'records',
        },
      ];
    }
    if (onlineEnabled && onlineEndpoint && loaded.some((c) => c.endpoint === onlineEndpoint)) {
      return [...root, { kind: 'club', endpoint: onlineEndpoint, panel: 'none', tab: 'play' }];
    }
    if (onlineEnabled && onlineGame) {
      const previous = loaded.find((c) => c.endpoint === lastClubEndpoint);
      const selected = previous ?? (loaded.length === 1 ? loaded[0] : undefined);
      if (selected)
        return [...root, { kind: 'club', endpoint: selected.endpoint, panel: 'none', tab: 'play' }];
    }
    // Only a configured Managed service may resume its explicit owner screen.
    if (entry === 'managed' && MANAGED_CLUB_ORIGIN && canOpenOwnerSpace(owner))
      return [...root, { kind: 'managed' }];
    // The home's "Join a new Club House": the ways in, over the Clubs already joined.
    if (entry === 'join' && loaded.length > 0) return [...root, { kind: 'discover' }];
    // An invite link is acted on only while Private Clubs are on (club.md §14, decision 44).
    if (
      entry === 'invite' &&
      invite &&
      (PRIVATE_CLUBS_ENABLED ||
        (MANAGED_CLUB_ORIGIN && invite.endpoint.startsWith(`${MANAGED_CLUB_ORIGIN}/clubs/`)))
    ) {
      if (loaded.some((c) => c.endpoint === invite.endpoint)) {
        return [{ kind: 'club', endpoint: invite.endpoint, panel: 'none' }];
      }
      if (requests.some((request) => request.endpoint === invite.endpoint)) {
        return [...root, { kind: 'pending' }];
      }
      return [{ kind: 'join', invite }];
    }
    const target = focus ? loaded.find((c) => c.endpoint === focus.endpoint) : undefined;
    if (focus && target) {
      const base: Screen[] = loaded.length >= 2 ? [{ kind: 'all' }] : [];
      return [
        ...base,
        { kind: 'club', endpoint: target.endpoint, panel: 'none' },
        { kind: 'challenge', endpoint: target.endpoint, challengeId: focus.challengeId },
      ];
    }
    return root;
  };

  /**
   * Each stored request, asked about once as the Club House opens. An approved one is
   * stored as the membership; a decided or forgotten one leaves the device; one that
   * cannot be reached stays for the next open. If the person is still on the first
   * screen, the Club they were let into opens — otherwise where they went is left alone.
   */
  const settlePending = async (requests: PendingClubJoin[], first: Screen[]) => {
    let admitted: { connection: ClubConnection; count: number } | null = null;
    let changed = false;
    for (const request of requests) {
      let outcome;
      try {
        outcome = await checkPendingJoin(request);
      } catch {
        continue;
      }
      if (!alive.current) return;
      if (outcome.kind === 'approved') {
        const next = await admitPendingJoin(outcome.connection, request).catch(() => null);
        if (!alive.current) return;
        if (next === null) continue;
        apply(next);
        admitted = { connection: outcome.connection, count: next.length };
        changed = true;
      } else if (outcome.kind === 'closed') {
        try {
          await forgetPendingJoin(request);
          changed = true;
        } catch {
          // Its receipt stays available on the next open.
        }
      }
    }
    if (!alive.current) return;
    if (changed) setPending(await loadPendingJoins());
    if (!alive.current || admitted === null) return;
    // A door the person chose (another invite, the owner space, a challenge, joining one
    // more Club) stays theirs: the membership is stored, and is there when they look.
    const chosen = first[first.length - 1]?.kind;
    if (
      chosen === 'join' ||
      chosen === 'managed' ||
      chosen === 'challenge' ||
      (chosen === 'discover' && first.length > 1)
    )
      return;
    const { connection, count } = admitted;
    const club: Screen = { kind: 'club', endpoint: connection.endpoint, panel: 'none' };
    setStack((current) =>
      current === first ? (count >= 2 ? [{ kind: 'all' }, club] : [club]) : current,
    );
  };

  useEffect(() => {
    alive.current = true;
    const ownerRead = ++ownerReads.current;
    let closed = false;
    void readClubOverview(onlineEnabled && !!onlineGame).then(
      ({ connections: loaded, pending: requests, lastClub, owner }) => {
        if (closed) return;
        setConnections(loaded);
        setPending(requests);
        if (ownerRead === ownerReads.current) setOwnerCopy(owner);
        const first = firstScreens(loaded, requests, owner, lastClub);
        setStack(first);
        // Editing a membership should not check pending joins or navigate away
        // from the editor if a different Club admits the player.
        // Opening the Club House is the person's own action, so it is also when a
        // request they sent is asked about (once — never on a timer): an approved one
        // becomes the membership without a second press of Check request.
        if (requests.length > 0 && !(entry === 'settings' && loaded.length > 0)) {
          void settlePending(requests, first);
        }
      },
      () => {
        if (!closed) setReadError(true);
      },
    );
    return () => {
      closed = true;
      alive.current = false;
    };
    // The door that opened the Club decides the first screen, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readAttempt]);

  /** The stack with its top step changed in place (a panel, a chip, the lists read): never a new step. */
  const replaceTop = useCallback(
    (change: (screen: Screen) => Screen) => {
      setStack((current) => {
        const last = current[current.length - 1];
        if (last === undefined) return current;
        const next = change(last);
        return next === last ? current : [...current.slice(0, -1), next];
      });
    },
    [setStack],
  );

  /**
   * What a screen above changed on the server (one of the viewer's rows deleted, a
   * member erased or renamed): what the steps of this endpoint kept no longer holds.
   * They stay as they are on the stack and are shown and read again when the person
   * comes back to them. `club: false` leaves the Club's lists alone — a rename is
   * written into them already, and only the names in a table or a daily are old.
   */
  const markStale = (endpoint: string, { club = true }: { club?: boolean } = {}) => {
    setStack((current) => {
      let changed = false;
      const next = current.map((step): Screen => {
        switch (step.kind) {
          case 'club':
            if (club && step.endpoint === endpoint && step.data !== undefined && !step.stale) {
              changed = true;
              return { ...step, stale: true };
            }
            return step;
          case 'ranking':
          case 'challenge':
            if (step.endpoint === endpoint && step.read !== undefined && !step.stale) {
              changed = true;
              return { ...step, stale: true };
            }
            return step;
          default:
            return step;
        }
      });
      return changed ? next : current;
    });
  };

  /**
   * The lists the Club step for this endpoint holds, changed by a screen above it
   * (the Members screen: a page of older members, a rename, a removal). The step
   * nearest the top is the one the person came through; a Club that never read
   * its lists has nothing to change.
   */
  const patchClubData = (endpoint: string, change: (data: ClubData) => ClubData) => {
    setStack((current) => {
      for (let i = current.length - 1; i >= 0; i--) {
        const step = current[i]!;
        if (step.kind !== 'club' || step.endpoint !== endpoint) continue;
        if (step.data === undefined) return current;
        const data = change(step.data);
        if (data === step.data) return current;
        const next = [...current];
        next[i] = { ...step, data };
        return next;
      }
      return current;
    });
  };

  /**
   * A page of older members, read on the Members screen, joins the Club's list (no member
   * twice). A page that adds nobody is the end of the list, whatever the total says — the
   * total drifts as people join and leave, and the page size is the server's to set.
   */
  const onMembersPage = (endpoint: string, page: MembersPage) =>
    patchClubData(endpoint, (data) => {
      const known = new Set(data.members.map((m) => m.id));
      const added = page.members.filter((m) => !known.has(m.id));
      return {
        ...data,
        members: [...data.members, ...added],
        memberCount: page.memberCount,
        ...(added.length === 0 ? { olderExhausted: true } : {}),
      };
    });

  /** The server has no older page to give (a 404): the Members screen stops offering one, for good. */
  const onNoOlderMembers = (endpoint: string) =>
    patchClubData(endpoint, (data) =>
      data.olderExhausted ? data : { ...data, olderExhausted: true },
    );

  /**
   * A name was pressed on the Members screen, a table or a daily: that member's view opens
   * over it. Where the screen below was scrolled to is kept on its step, so the way back
   * lands on the row it left.
   */
  const openMember = (endpoint: string, memberId: string, nickname: string, scrollTop: number) =>
    setStack((current) => {
      const last = current[current.length - 1];
      if (last === undefined) return current;
      const below: Screen =
        last.kind === 'members' || last.kind === 'ranking' || last.kind === 'challenge'
          ? { ...last, scrollTop }
          : last;
      return [...current.slice(0, -1), below, { kind: 'member', endpoint, memberId, nickname }];
    });

  /**
   * The Owner renamed a member: every list, and every view of them on the stack, carries
   * the new name; the tables and dailies that were read with the old one are read again.
   */
  const onMemberRenamed = (endpoint: string, renamed: Member) => {
    const apply = (m: Member): Member => (m.id === renamed.id ? { ...m, ...renamed } : m);
    patchClubData(endpoint, (data) => ({
      ...data,
      members: data.members.map(apply),
      reported: data.reported.map((r) => ({ ...r, member: apply(r.member) })),
    }));
    setStack((current) =>
      current.map((step) =>
        step.kind === 'member' &&
        step.endpoint === endpoint &&
        step.memberId === renamed.id &&
        step.nickname !== renamed.nickname
          ? { ...step, nickname: renamed.nickname }
          : step,
      ),
    );
    markStale(endpoint, { club: false });
  };

  /**
   * The Owner removed a member. They leave both lists and the total. `purge` also
   * erased their results and ranking rows server-side (club.md §17-3): the tables
   * and the Today results the Club screen holds, and the tables and dailies kept on
   * the stack, are stale, so they are read again.
   */
  const onMemberRemoved = (endpoint: string, memberId: string, purge: boolean) => {
    patchClubData(endpoint, (data) => ({
      ...data,
      members: data.members.filter((m) => m.id !== memberId),
      reported: data.reported.filter((r) => r.member.id !== memberId),
      memberCount: Math.max(0, data.memberCount - 1),
    }));
    if (purge) markStale(endpoint);
  };

  /**
   * The Member screen of a member who was just removed goes, if it is still the
   * screen on top: the person may have pressed Back while the request ran, and
   * then the step to leave is not this one.
   */
  const leaveMember = (endpoint: string, memberId: string) => {
    setStack((current) => {
      const last = current[current.length - 1];
      return last?.kind === 'member' && last.endpoint === endpoint && last.memberId === memberId
        ? current.slice(0, -1)
        : current;
    });
  };

  /** What the Club step for this endpoint last read; the screens above it show those lists. */
  const clubDataOf = (endpoint: string): ClubData | undefined => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const step = stack[i]!;
      if (step.kind === 'club' && step.endpoint === endpoint) return step.data;
    }
    return undefined;
  };

  // A club's own panel (Invite / Settings) is a step back too, even at the root.
  const stepBack = useCallback(() => {
    if (top?.kind === 'club' && top.panel !== 'none') {
      replaceTop((screen) =>
        screen.kind === 'club' ? { ...screen, panel: 'none' as const } : screen,
      );
    } else if (stack.length <= 1) {
      onBack();
    } else {
      setStack((current) => current.slice(0, -1));
    }
  }, [top, stack.length, onBack, replaceTop, setStack]);

  const apply = (next: ClubConnection[]) => {
    setConnections(next);
    onConnectionsChanged(next.map(summarize));
  };

  const joined = async (connection: ClubConnection, request?: PendingClubJoin) => {
    if (!alive.current) return;
    const next = request
      ? await admitPendingJoin(connection, request)
      : await addClubConnection(connection);
    if (!alive.current || !next) return;
    apply(next);
    setPending((current) => current.filter((item) => item.endpoint !== connection.endpoint));
    const club: Screen = {
      kind: 'club',
      endpoint: connection.endpoint,
      panel: 'none',
      ...(onlineGame ? { tab: 'play' as const } : {}),
    };
    setStack((current) =>
      current === stack
        ? onlineEnabled || next.length >= 2
          ? [{ kind: 'all' }, club]
          : [club]
        : current,
    );
  };

  const refreshPending = async () => {
    setPending(await loadPendingJoins());
  };
  const requested = async (request: PendingClubJoin) => {
    if (!alive.current) return;
    await savePendingJoin(request);
    if (!alive.current) return;
    await refreshPending();
    setStack((current) => (current === stack ? [{ kind: 'all' }, { kind: 'pending' }] : current));
  };

  const openManagedClub = async (connection: ClubConnection) => {
    // Reopening the same owner membership preserves its explicit sending consent.
    const previous = connections?.find(
      (c) => c.endpoint === connection.endpoint && c.memberId === connection.memberId,
    );
    const { autoSend: _autoSend, ...newConnection } = connection;
    await joined(
      previous ? { ...connection, ...previous } : onlineEnabled ? newConnection : connection,
    );
  };

  const disconnect = async (endpoint: string) => {
    const connection = connections?.find((c) => c.endpoint === endpoint);
    // The credentials stay as a departed entry: joining again returns the same member (§4-1).
    const next = await departClubConnection(endpoint);
    // Losing the network must never prevent a local disconnect or stop sending.
    if (onlineEnabled && connection) void online.client.revoke(connection).catch(() => undefined);
    // Nothing could send them any more (club.md §4-2).
    await dropOutboxFor(endpoint);
    apply(next);
    if (top?.kind === 'member-settings') {
      if (stack.length === 1 || next.length === 0) onBack();
      else stepBack();
    } else {
      setStack(rootFor(next, onlineEnabled));
    }
  };

  const saveNickname = async (endpoint: string, nickname: string) => {
    const next = await updateNickname(endpoint, nickname);
    if (alive.current) apply(next);
  };

  const connectionOf = (endpoint: string) => connections?.find((c) => c.endpoint === endpoint);

  const push = (screen: Screen) => setStack((current) => [...current, screen]);

  /**
   * The device copy was written or cleared: read it again, so a later end date, a
   * refused key or a replaced key takes the notice away. A local read only, never a
   * request.
   */
  const refreshOwnerCopy = () => {
    const read = ++ownerReads.current;
    void loadManagedOwner()
      .then((copy) => {
        if (alive.current && read === ownerReads.current) setOwnerCopy(copy);
      })
      .catch(() => undefined);
  };

  // Every verified write of the stored owner is read again while the Club House is
  // open, whoever wrote it: a check of earlier purchases started on an owner screen
  // that has since gone, even one of an earlier Club House, replaces the key the
  // notice is dated by. Reading the copy tells no one, so this never feeds itself.
  const refreshOwnerRef = useRef(refreshOwnerCopy);
  refreshOwnerRef.current = refreshOwnerCopy;
  useEffect(() => subscribeManagedOwner(() => refreshOwnerRef.current()), []);

  // The owner's expiry notice (managed-clubs.md chapter 9 「期限のお知らせ」), dated by
  // the device copy. Read at render: a boundary crossed while a screen is open shows
  // on the next render, with no timer of its own.
  const noticeDate = noticeDateFromCopy(ownerCopy, MANAGED_CLUB_ORIGIN);
  const notice = expiryNotice(noticeDate, Date.now(), ownerCopy?.adRemoval?.graceUntil);
  const noticeLine =
    notice && noticeDate ? (
      <OwnerExpiryLine
        text={t(noticeKey(notice), { date: formatEndDate(noticeDate, locale) })}
        onOpen={() => push({ kind: 'managed' })}
      />
    ) : null;
  // The first screen is the only step of the stack, and only the one rootFor gives:
  // a door that opens on a pushed step (a Club, a match, joining, the owner screen)
  // shows nothing on that step, unless it is a Club this device owns (below); after
  // Back from it the first screen is the only step again and shows the notice. An
  // invite to a Club already joined opens that Club alone, which is the first screen
  // only when it is the only Club.
  const atRoot = stack.length === 1 && (stack[0]!.kind !== 'club' || connections?.length === 1);
  /**
   * A Club this device owns on the official Managed service shows the notice at its
   * top at any depth. The copy records no Club, so an owner connection left from an
   * earlier key shows the current key's date (the canon's accepted limit).
   */
  const ownedManaged = (connection: ClubConnection) =>
    connection.role === 'owner' &&
    MANAGED_CLUB_ORIGIN !== null &&
    connection.endpoint.startsWith(`${MANAGED_CLUB_ORIGIN}/clubs/`);

  if (connections === null || top === undefined) {
    return (
      <ScreenFrame title={readError ? t('clubDiscoverTitle') : ''} onBack={onBack} t={t}>
        {readError ? (
          <>
            <p role="alert" className="club-note club-note-error">
              {t('clubDeviceReadError')}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setReadError(false);
                setReadAttempt((n) => n + 1);
              }}
            >
              {t('clubReload')}
            </button>
          </>
        ) : (
          <p role="status" className="club-quiet">
            {t('clubLoading')}
          </p>
        )}
      </ScreenFrame>
    );
  }

  const joinedPublic = connections.some((c) => c.endpoint === PUBLIC_CLUB_ENDPOINT);

  switch (top.kind) {
    case 'discover':
      return (
        // Over a joined Club (the home's "Join a new Club House"), Back returns to it.
        <ScreenFrame
          title={t('clubDiscoverTitle')}
          onBack={stack.length > 1 ? stepBack : onBack}
          t={t}
        >
          {atRoot ? noticeLine : null}
          <p className="club-quiet">
            {t(PRIVATE_CLUBS_ENABLED ? 'clubDiscoverBody' : 'clubDiscoverBodyPublic')}
          </p>
          <ClubChoices
            showOwner={canOpenOwnerSpace(ownerCopy)}
            joinedPublic={joinedPublic}
            invite
            pending={pending.length > 0}
            push={push}
          />
        </ScreenFrame>
      );

    case 'member-settings': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      return (
        <MemberSettings
          key={connection.endpoint}
          connection={connection}
          expiryNotice={atRoot || ownedManaged(connection) ? noticeLine : null}
          onBack={stepBack}
          onDisconnect={() => disconnect(connection.endpoint)}
          onRenamedMe={(nickname) => saveNickname(connection.endpoint, nickname)}
        />
      );
    }

    case 'all':
      return (
        <ScreenFrame
          title={t(onlineEnabled && !choosingSettings ? 'clubOnlineTitle' : 'clubAllClubs')}
          onBack={stepBack}
          t={t}
        >
          {atRoot ? noticeLine : null}
          {onlineEnabled && !choosingSettings ? (
            <>
              <p className="club-quiet">{t('clubOnlineLead')}</p>
              <OnlineBalance model={online} />
            </>
          ) : null}
          {connections.map((c) => (
            <div key={c.endpoint} className="club-entry-row">
              <button
                type="button"
                className="settings-row club-line"
                onClick={() =>
                  push(
                    choosingSettings
                      ? { kind: 'member-settings', endpoint: c.endpoint }
                      : {
                          kind: 'club',
                          endpoint: c.endpoint,
                          panel: 'none',
                          ...(onlineGame ? { tab: 'play' } : {}),
                        },
                  )
                }
              >
                <span className="settings-row-label">{c.clubName}</span>
                <span className="settings-row-chevron" aria-hidden="true">
                  <IconChevronRight />
                </span>
              </button>
              {onlineEnabled && !choosingSettings && !onlineGame ? (
                <button
                  type="button"
                  className="club-text-btn club-entry-play"
                  aria-label={`${c.clubName} · ${t('clubOnlinePlay')} ${ONLINE_BETA_LABEL}`}
                  onClick={() =>
                    push({ kind: 'club', endpoint: c.endpoint, panel: 'none', tab: 'play' })
                  }
                >
                  {t('clubOnlinePlay')}
                  <OnlineBetaMark />
                </button>
              ) : null}
            </div>
          ))}
          <ClubChoices
            showOwner={canOpenOwnerSpace(ownerCopy)}
            joinedPublic={joinedPublic}
            invite={connections.length === 0}
            pending={pending.length > 0}
            push={push}
          />
        </ScreenFrame>
      );

    case 'join':
      return (
        <JoinScreen
          invite={top.invite}
          publicClub={top.publicClub === true}
          endpoint={top.endpoint}
          clubName={top.clubName}
          connectionCount={connections.length}
          online={onlineEnabled}
          t={t}
          onBack={stepBack}
          onJoined={joined}
          onPending={requested}
        />
      );

    case 'directory':
      return MANAGED_CLUB_ORIGIN ? (
        <DirectoryScreen
          origin={MANAGED_CLUB_ORIGIN}
          view={top.view}
          onBack={stepBack}
          connections={connections}
          pending={pending}
          onJoin={(club, view) => {
            const next: Screen = connections.some((c) => c.endpoint === club.endpoint)
              ? { kind: 'club', endpoint: club.endpoint, panel: 'none' }
              : pending.some((request) => request.endpoint === club.endpoint)
                ? { kind: 'pending' }
                : { kind: 'join', invite: null, endpoint: club.endpoint, clubName: club.name };
            // Going back from a preview restores the same public results.
            // Leaving the directory drops them, including the local filter.
            setStack((current) => [...current.slice(0, -1), { kind: 'directory', view }, next]);
          }}
        />
      ) : null;
    case 'managed':
      return MANAGED_CLUB_ORIGIN ? (
        <ManagedScreen
          origin={MANAGED_CLUB_ORIGIN}
          onBack={stepBack}
          onOwnerSaved={refreshOwnerCopy}
          onOpen={openManagedClub}
          onRecords={(owner, token) =>
            push({ kind: 'records', managed: { origin: MANAGED_CLUB_ORIGIN!, owner, token } })
          }
        />
      ) : null;
    case 'pending':
      return (
        <PendingRequestsScreen
          requests={pending}
          onChanged={(request) =>
            setPending((list) =>
              list.filter(
                (item) =>
                  item.endpoint !== request.endpoint || item.requestId !== request.requestId,
              ),
            )
          }
          onJoined={joined}
          onBack={stepBack}
        />
      );
    case 'manage': {
      const connection = connectionOf(top.endpoint);
      return connection ? (
        <ClubManagementScreen
          connection={connection}
          onBack={stepBack}
          onChanged={() => {
            markStale(connection.endpoint);
            void readMemberships()
              .then(({ connections: next }) => {
                if (alive.current) apply(next);
              })
              .catch(() => undefined);
          }}
        />
      ) : null;
    }
    case 'records':
      return (
        <RecordBookScreen
          connection={top.connection}
          managed={top.managed}
          onBack={stepBack}
          onOwnerSaved={refreshOwnerCopy}
          view={top.view}
          onAlbums={(connection, view) =>
            setStack((current) => [
              ...current.slice(0, -1),
              { ...top, view },
              { kind: 'albums', connection },
            ])
          }
        />
      );
    case 'albums':
      return <AlbumsScreen connection={top.connection} onBack={stepBack} />;

    case 'club': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      const selectTab = (tab: OnlineTab) =>
        replaceTop((screen) =>
          screen.kind === 'club' ? { ...screen, tab, panel: 'none' } : screen,
        );
      const tab = top.tab ?? 'records';
      if (onlineEnabled && onPlayOnline && tab !== 'records')
        return (
          <OnlineClubScreen
            key={`${connection.endpoint}:${tab}`}
            connection={connection}
            model={online}
            tab={tab}
            game={onlineGame}
            read={onlineRead(connection, onlineGame)}
            onTab={selectTab}
            onBack={stepBack}
            onSwitch={() => push({ kind: 'all' })}
            onPublic={() => {
              const joined = connections.find((c) => c.endpoint === PUBLIC_CLUB_ENDPOINT);
              if (joined)
                push({ kind: 'club', endpoint: joined.endpoint, panel: 'none', tab: 'play' });
              else push({ kind: 'join', invite: null, publicClub: true });
            }}
            onLaunch={onPlayOnline}
            expiryNotice={ownedManaged(connection) ? noticeLine : null}
          />
        );
      return (
        <ClubScreen
          navigation={
            onlineEnabled ? <OnlineTabs selected="records" onSelect={selectTab} /> : undefined
          }
          key={connection.endpoint}
          connection={connection}
          expiryNotice={atRoot || ownedManaged(connection) ? noticeLine : null}
          panel={top.panel}
          cached={top.data}
          refresh={top.stale === true}
          onData={(data) =>
            // Only lists read anew clear `stale`: the cached ones handed back on a return do not.
            replaceTop((screen) =>
              screen.kind === 'club' &&
              screen.endpoint === connection.endpoint &&
              screen.data !== data
                ? { ...screen, data, stale: false }
                : screen,
            )
          }
          onPanel={(panel) =>
            replaceTop((screen) => (screen.kind === 'club' ? { ...screen, panel } : screen))
          }
          onBack={stepBack}
          onOpenChallenge={(challengeId) =>
            push({ kind: 'challenge', endpoint: connection.endpoint, challengeId })
          }
          onOpenRanking={(gameId, paramsKey, tables) =>
            push({ kind: 'ranking', endpoint: connection.endpoint, gameId, paramsKey, tables })
          }
          onOpenMembers={() => push({ kind: 'members', endpoint: connection.endpoint })}
          onManage={() => push({ kind: 'manage', endpoint: connection.endpoint })}
          onRecords={() => push({ kind: 'records', connection })}
          onAlbums={() => push({ kind: 'albums', connection })}
          onAllClubs={() => push({ kind: 'all' })}
          onDisconnect={() => disconnect(connection.endpoint)}
          onRenamedMe={(nickname) => saveNickname(connection.endpoint, nickname)}
          onAcceptAutoSend={async () => {
            const next = await acceptAutoSend(connection.endpoint);
            if (alive.current) apply(next);
          }}
          onRenamed={(clubName) => {
            void updateClubName(connection.endpoint, clubName)
              .then((next) => {
                if (alive.current) apply(next);
              })
              .catch(() => undefined);
          }}
        />
      );
    }

    case 'members': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      const data = clubDataOf(connection.endpoint);
      return (
        <MembersScreen
          key={connection.endpoint}
          connection={connection}
          members={data?.members ?? []}
          memberCount={data?.memberCount ?? 0}
          reported={data?.reported ?? []}
          exhausted={data?.olderExhausted === true}
          scrollTop={top.scrollTop}
          onMore={(page) => onMembersPage(connection.endpoint, page)}
          onNoOlder={() => onNoOlderMembers(connection.endpoint)}
          onOpenMember={(memberId, nickname, scrollTop) =>
            openMember(connection.endpoint, memberId, nickname, scrollTop)
          }
          onRenamed={(member) => onMemberRenamed(connection.endpoint, member)}
          onRemoved={(memberId, purge) => onMemberRemoved(connection.endpoint, memberId, purge)}
          onBack={stepBack}
        />
      );
    }

    case 'member': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      return (
        <MemberScreen
          key={`${connection.endpoint}:${top.memberId}`}
          connection={connection}
          memberId={top.memberId}
          nickname={top.nickname}
          tables={clubDataOf(connection.endpoint)?.rankings ?? []}
          onOpenRanking={(gameId, paramsKey, tables) =>
            push({ kind: 'ranking', endpoint: connection.endpoint, gameId, paramsKey, tables })
          }
          onRenamed={(member) => onMemberRenamed(connection.endpoint, member)}
          onRemoved={(memberId, purge) => {
            onMemberRemoved(connection.endpoint, memberId, purge);
            // The member is gone: back to wherever the person came from.
            leaveMember(connection.endpoint, memberId);
          }}
          onBack={stepBack}
        />
      );
    }

    case 'challenge': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      return (
        <ChallengeScreen
          key={`${connection.endpoint}:${top.challengeId}`}
          connection={connection}
          challengeId={top.challengeId}
          cached={top.read}
          refresh={top.stale === true}
          scrollTop={top.scrollTop}
          onRead={(read) =>
            // Only a read made anew clears `stale`; the cached one handed back never comes here.
            replaceTop((screen) =>
              screen.kind === 'challenge' &&
              screen.endpoint === connection.endpoint &&
              screen.challengeId === top.challengeId
                ? { ...screen, read, stale: false }
                : screen,
            )
          }
          onOpenMember={(memberId, nickname, scrollTop) =>
            openMember(connection.endpoint, memberId, nickname, scrollTop)
          }
          onBack={stepBack}
          onPlay={onPlayChallenge}
        />
      );
    }

    case 'ranking': {
      const connection = connectionOf(top.endpoint);
      if (!connection) return null;
      return (
        // Keyed by the game, not the mode: a chip changes the table, and focus stays on the chip.
        <RankingScreen
          key={`${connection.endpoint}:${top.gameId}`}
          connection={connection}
          gameId={top.gameId}
          paramsKey={top.paramsKey}
          tables={top.tables}
          cached={top.read}
          refresh={top.stale === true}
          scrollTop={top.scrollTop}
          onRead={(read) =>
            // Only a read made anew clears `stale`; the cached one handed back never comes here.
            replaceTop((screen) =>
              screen.kind === 'ranking' &&
              screen.endpoint === connection.endpoint &&
              screen.gameId === top.gameId
                ? { ...screen, read, stale: false }
                : screen,
            )
          }
          onMode={(paramsKey) =>
            // Only Back from a member reuses the last read. A chip always
            // asks once, even on A → B → A before B has answered.
            replaceTop((screen) =>
              screen.kind === 'ranking'
                ? { ...screen, paramsKey, read: undefined, scrollTop: undefined }
                : screen,
            )
          }
          onChanged={() => markStale(connection.endpoint)}
          onOpenMember={(memberId, nickname, scrollTop) =>
            openMember(connection.endpoint, memberId, nickname, scrollTop)
          }
          onBack={stepBack}
        />
      );
    }
  }
}
