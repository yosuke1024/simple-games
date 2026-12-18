/**
 * The people of one Club (club.md §9「Members」, §17-2): a screen of its own, so
 * the Club screen stays about play and a long list never pushes the rankings
 * out of reach. It asks for nothing when it opens — the newest page, the total
 * and (for the Owner) the Reported list are the lists the Club screen already
 * read, handed down by ClubRoot. `Show older members` is the one request here,
 * one page per press (never a scroll that loads by itself). It stops offering it
 * when a page adds nobody or the server is from before the route (404); that is
 * kept with the lists (`ClubData.olderExhausted`), not here, because this screen
 * is rebuilt each time a member's view is closed. The page size is the server's
 * (an operator may set it), so no count of ours says which page is the last.
 *
 * A name opens that member's view (`MemberScreen`); one's own name is plain
 * text. The Owner has Rename / Remove on every other row, and above the list
 * the members others reported (§17-3). What the Owner does is sent here and
 * then handed to ClubRoot, which keeps the lists the Club screen will show when
 * it is back.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import type { ClubConnection } from '@/storage/schemas';
import { createClient, type ClubClient } from '../api/client';
import { ClubApiError } from '../api/errors';
import type { Member, MembersPage, ReportedMember } from '../api/types';
import { ActionFeedback, dateLabel, errorText, ScreenFrame, useRestoredScroll } from './common';
import { MemberTools, RemoveDialog } from './memberActions';

export function MembersScreen({
  connection,
  members,
  memberCount,
  reported,
  exhausted,
  scrollTop,
  onMore,
  onNoOlder,
  onOpenMember,
  onRenamed,
  onRemoved,
  onBack,
}: {
  connection: ClubConnection;
  /** The newest page, and the older pages read since: the Club screen's list. */
  members: readonly Member[];
  /** All members of the Club. */
  memberCount: number;
  /** Owner only: members others reported, most reported first. */
  reported: readonly ReportedMember[];
  /** There is no older page to ask for (ClubRoot keeps this with the lists). */
  exhausted: boolean;
  /** Where the list was scrolled to when a member's view was opened over it. */
  scrollTop?: number;
  /** An older page was read: ClubRoot appends it to the Club screen's list. */
  onMore: (page: MembersPage) => void;
  /** The server has no older page to give (a 404): ClubRoot stops offering the button. */
  onNoOlder: () => void;
  /** A name was pressed; `scrollTop` is where the list is now, for the way back. */
  onOpenMember: (memberId: string, nickname: string, scrollTop: number) => void;
  /** The Owner renamed a member: the server's answer. */
  onRenamed: (member: Member) => void;
  /** The Owner removed a member; `purge` also erased their results. */
  onRemoved: (memberId: string, purge: boolean) => void;
  onBack: () => void;
}) {
  const { t, locale } = useSettings();
  const [paging, setPaging] = useState(false);
  const [pagingError, setPagingError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<{ key: string; member: Member } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ key: string; message: string } | null>(null);
  const clientRef = useRef<ClubClient | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const older = useRef<HTMLButtonElement>(null);
  const start = useRef<{ index: number; scroll: number } | null>(null);
  const alive = useRef(true);
  useRestoredScroll(bodyRef, scrollTop);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const isOwner = connection.role === 'owner';
  const client = () => {
    clientRef.current ??= createClient(connection.endpoint, connection.memberToken);
    return clientRef.current;
  };

  const last = members[members.length - 1];
  const more = !exhausted && last !== undefined && members.length < memberCount;

  // Continue at the first newly added person, not the end of the new page.
  // Never drag someone back who has since scrolled or chosen a different row.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const from = start.current;
    if (paging || !body || !from) return;
    start.current = null;
    if (
      Math.abs(from.scroll - body.scrollTop) > 4 ||
      (document.activeElement !== document.body && document.activeElement !== older.current)
    )
      return;
    const name = body.querySelector<HTMLButtonElement>(
      `#club-members-nickname-${from.index} button`,
    );
    name?.focus({ preventScroll: true });
    name?.closest('.club-member-row')?.scrollIntoView?.({ block: 'nearest' });
  }, [members, paging]);

  /** The members who joined before the last one shown, one server page of them (club.md §5-3). */
  const showOlder = async () => {
    if (paging || last === undefined) return;
    start.current = { index: members.length, scroll: bodyRef.current?.scrollTop ?? 0 };
    setPaging(true);
    setPagingError(null);
    try {
      const page = await client().membersBefore(last.id);
      if (!alive.current) return;
      // ClubRoot appends it, and stops offering the button when it added nobody.
      onMore(page);
    } catch (e) {
      if (!alive.current) return;
      // A server from before the route has nothing older to offer; say nothing (club.md §17-2).
      if (e instanceof ClubApiError && e.code === 'not_found') onNoOlder();
      else setPagingError(errorText(e, t, connection.clubName));
    } finally {
      if (alive.current) setPaging(false);
    }
  };

  function edit(key: string | null) {
    setRenaming(key);
    setActionError(null);
  }

  const rename = async (member: Member, nickname: string, key: string) => {
    setActionError(null);
    try {
      const renamed = await client().renameMember(member.id, nickname);
      // The lists are ClubRoot's, so they follow even if this screen was left meanwhile.
      onRenamed(renamed);
      if (alive.current) setRenaming((active) => (active === key ? null : active));
    } catch (e) {
      if (alive.current) setActionError({ key, message: errorText(e, t, connection.clubName) });
    }
  };

  const remove = async (member: Member, key: string, purge: boolean) => {
    if (removing) return;
    setRemoving(member.id);
    setConfirmRemove(null);
    setActionError(null);
    try {
      await client().removeMember(member.id, { purge });
      onRemoved(member.id, purge);
    } catch (e) {
      if (alive.current) setActionError({ key, message: errorText(e, t, connection.clubName) });
    } finally {
      if (alive.current) setRemoving(null);
    }
  };

  /**
   * One member line. A name opens that member's view for anyone but oneself;
   * the Owner also gets Rename / Remove on everyone else (club.md §17-3).
   */
  const memberLine = (section: string, m: Member, value: string, index: number) => {
    const key = `${section}:${m.id}`;
    const nameId = `club-${section}-nickname-${index}`;
    const other = m.id !== connection.memberId;
    return (
      <div className="settings-row settings-row-static club-line club-member-row" key={key}>
        <div className="club-member-info">
          <span className="settings-row-label" id={nameId}>
            {other ? (
              <button
                type="button"
                className="club-name-btn"
                onClick={() => onOpenMember(m.id, m.nickname, bodyRef.current?.scrollTop ?? 0)}
              >
                {m.nickname}
              </button>
            ) : (
              m.nickname
            )}
          </span>
          <span className="settings-row-value">{value}</span>
        </div>
        {other && isOwner ? (
          <MemberTools
            member={m}
            t={t}
            editing={renaming === key}
            pending={removing === m.id}
            removalLocked={removing !== null}
            describedBy={nameId}
            onEdit={(active) => edit(active ? key : null)}
            onSave={(nickname) => rename(m, nickname, key)}
            onRemove={() => setConfirmRemove({ member: m, key })}
          />
        ) : null}
        {actionError?.key === key ? <ActionFeedback>{actionError.message}</ActionFeedback> : null}
      </div>
    );
  };

  const reportedOthers = isOwner ? reported.filter((r) => r.member.id !== connection.memberId) : [];

  return (
    <ScreenFrame
      title={t('clubMembers')}
      onBack={renaming ? () => edit(null) : onBack}
      bodyRef={bodyRef}
      t={t}
      dialog={
        confirmRemove ? (
          <RemoveDialog
            member={confirmRemove.member}
            t={t}
            onCancel={() => setConfirmRemove(null)}
            onRemove={(purge) => void remove(confirmRemove.member, confirmRemove.key, purge)}
          />
        ) : null
      }
    >
      {reportedOthers.length > 0 ? (
        <>
          <h2 className="home-section-label club-section">{t('clubReported')}</h2>
          {reportedOthers.map((r, index) =>
            memberLine('reported', r.member, t('clubReportCount', { n: r.reportCount }), index),
          )}
        </>
      ) : null}

      <h2 className="home-section-label club-section">
        {t('clubMembersCount', { n: memberCount })}
      </h2>
      {members.map((m, index) =>
        memberLine('members', m, t('clubJoinedOn', { date: dateLabel(m.joinedAt, locale) }), index),
      )}

      {more ? (
        <button
          ref={older}
          type="button"
          className="btn btn-ghost club-older"
          aria-busy={paging}
          aria-disabled={paging}
          onClick={() => void showOlder()}
        >
          {t(paging ? 'clubLoading' : 'clubOlderMembers')}
        </button>
      ) : null}
      {pagingError ? <ActionFeedback>{pagingError}</ActionFeedback> : null}
    </ScreenFrame>
  );
}
