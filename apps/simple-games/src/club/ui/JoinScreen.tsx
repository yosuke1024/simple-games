/**
 * Join a Club (club.md §7-3, §7-4): an invite link, a nickname, one request.
 * Whatever the way in, the screen first says that every game finished from now on
 * is sent to this Club by itself (`clubAutoSendDisclosure`) — the consent the
 * automatic send rests on (club.md §2-2). A Club this device left earlier is
 * joined by coming back as the same member (`joinOrRestore`, decision 43); the
 * typed nickname wins, and the field is never prefilled (a cached name can be stale).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { revealTextField } from '@/ui/revealTextField';
import { inviteFromHref } from '../invite';
import { joinOrRestore, type JoinOutcome, type PendingJoinOutcome } from '../join';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { PUBLIC_CLUB_ENDPOINT } from '../public';
import { findDeparted } from '../storage/connections';
import { createClient } from '../api/client';
import type { Admission } from '../api/managementTypes';
import { MANAGED_CLUB_ORIGIN, PRIVATE_CLUBS_ENABLED } from '@/ui/clubFeatures';
import { CLUB_CONNECTIONS_MAX, type ClubConnection, type PendingClubJoin } from '@/storage/schemas';
import type { ClubInvite } from '@/ui/clubBridge';
import { errorText, NICKNAME_MAX, ScreenFrame, type T } from './common';

function acceptsLink(invite: ClubInvite) {
  return (
    PRIVATE_CLUBS_ENABLED ||
    (MANAGED_CLUB_ORIGIN && invite.endpoint.startsWith(`${MANAGED_CLUB_ORIGIN}/clubs/`))
  );
}

export function JoinScreen({
  online = false,
  invite,
  publicClub = false,
  endpoint,
  clubName,
  connectionCount,
  t,
  onBack,
  onJoined,
  onPending,
}: {
  online?: boolean;
  /** Opened from an invite link: the paste field stays hidden. */
  invite: ClubInvite | null;
  /** The Public Club House: no link, a nickname alone — and the disclosure comes first (PRODUCT_PRINCIPLES「公開されることを、参加の前に言う」). */
  publicClub?: boolean;
  /** A listed managed Club: joining still requires the disclosure and possibly approval. */
  endpoint?: string;
  clubName?: string;
  connectionCount: number;
  t: T;
  onBack: () => void;
  onJoined: (connection: ClubConnection) => Promise<void>;
  onPending?: (request: PendingClubJoin) => Promise<void>;
}) {
  const [link, setLink] = useState('');
  const [linkEntered, setLinkEntered] = useState(false);
  const nicknameInput = useRef<HTMLInputElement>(null);
  const failure = useRef<HTMLParagraphElement>(null);
  const [shareRecords, setShareRecords] = useState(false);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  // A server reply may be the only copy of a member token or pending
  // receipt. A failed local save must never turn Retry into a second join.
  const [unsaved, setUnsaved] = useState<JoinOutcome | PendingJoinOutcome | null>(null);
  const [leaving, setLeaving] = useState(false);
  const locked = busy || unsaved !== null;
  const [error, setError] = useState<string | null>(null);
  const [wasHere, setWasHere] = useState(false);
  const [admission, setAdmission] = useState<Admission | null>(null);
  const [admissionBusy, setAdmissionBusy] = useState(false);
  // Kept apart from `error`: a member coming back does not need the invite to be current.
  const [admissionError, setAdmissionError] = useState<string | null>(null);
  // Bumped by the Retry button: the invite's fragment is already gone from the address.
  const [admissionAttempt, setAdmissionAttempt] = useState(0);
  const alive = useRef(true);
  // Synchronous, unlike `busy`: a second tap during the first await must not join twice
  // (a second membership's token would be lost; club.md §7-4).
  const submitting = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A partial token can already look valid. A paste, Enter or leaving the
  // field commits a link. Never perform an admission read for every key.
  const parsed = invite ?? (linkEntered ? inviteFromHref(link) : null);
  const linkProblem =
    linkEntered &&
    !publicClub &&
    !endpoint &&
    invite === null &&
    link.trim() !== '' &&
    (parsed === null || !acceptsLink(parsed));
  const name = nickname.trim();
  const nicknameOk = name.length >= 1 && name.length <= NICKNAME_MAX;
  const target = linkProblem
    ? null
    : (endpoint ?? (publicClub ? PUBLIC_CLUB_ENDPOINT : (parsed?.endpoint ?? null)));
  const managed = target !== null && /\/clubs\/[A-Za-z0-9_-]+$/.test(target);

  useEffect(() => {
    let alive = true;
    setAdmission(null);
    setAdmissionError(null);
    if (!managed || !target) {
      setAdmissionBusy(false);
      return;
    }
    setAdmissionBusy(true);
    setError(null);
    void createClient(target)
      .admission(parsed?.token)
      .then((value) => {
        if (alive) setAdmission(value);
      })
      .catch((e: unknown) => {
        if (alive) setAdmissionError(errorText(e, t));
      })
      .finally(() => {
        if (alive) setAdmissionBusy(false);
      });
    return () => {
      alive = false;
    };
    // Reading admission is caused only by opening/pasting this Club or Retry, never a timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, parsed?.token, managed, admissionAttempt]);

  // A Club this device left: say so. The old name is not offered — an owner may have renamed since.
  useEffect(() => {
    let alive = true;
    setWasHere(false);
    if (target !== null) {
      void findDeparted(target)
        .then((departed) => {
          if (!alive || departed === null) return;
          setWasHere(true);
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [target]);

  const ready =
    target !== null &&
    !linkProblem &&
    nicknameOk &&
    !busy &&
    // A departed member is restored with their own saved credential (club.md §7-4), which
    // does not depend on the invite: an owner may have made a new link since.
    (!managed || admission !== null || wasHere) &&
    !admissionBusy;

  useLayoutEffect(() => {
    if (error) failure.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error]);

  // The preview can add an approval note above the name after Enter has
  // already focused it. Keep the current editor in view without refocusing.
  useLayoutEffect(() => {
    const body = nicknameInput.current?.closest<HTMLElement>('.club-body');
    if (body) revealTextField(body);
  }, [admission, wasHere]);

  const submit = async () => {
    if (!ready || target === null || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    let outcome = unsaved;
    try {
      // The stored count, including pending receipts, is also checked at join.
      if (!outcome && connectionCount >= CLUB_CONNECTIONS_MAX) {
        setError(t('clubErr_too_many_connections'));
        setBusy(false);
        return;
      }
      // The disclosure above was on this screen, whichever way in: that is the
      // consent (the connection is stored with `autoSend`).
      outcome ??= await joinOrRestore({
        endpoint: target,
        inviteToken: parsed?.token ?? null,
        nickname: name,
        allowPending: true,
        autoSend: online ? shareRecords : true,
      });
      // Closing this screen withdraws the local join action. In particular,
      // a later network reply must not repopulate credentials after Reset.
      if (!alive.current) return;
      if ('pending' in outcome) {
        await onPending?.(outcome.pending);
      } else {
        await onJoined({
          ...outcome.connection,
          ...(admission ? { allowedGameIds: admission.allowedGameIds } : {}),
        });
      }
    } catch (e) {
      if (alive.current) {
        setUnsaved(outcome);
        setError(errorText(e, t));
        setBusy(false);
      }
    } finally {
      submitting.current = false;
    }
  };

  return (
    <ScreenFrame
      title={
        admission?.club.name ?? clubName ?? (publicClub ? t('clubPublicTitle') : t('clubJoinClub'))
      }
      onBack={unsaved ? () => setLeaving(true) : onBack}
      t={t}
      dialog={
        leaving && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubLeaveDraft')}
            body={t('clubKeepForRetry')}
            cancelLabel={t('cancel')}
            confirmLabel={t('clubLeaveWithoutSaving')}
            onCancel={() => setLeaving(false)}
            onConfirm={onBack}
          />
        )
      }
    >
      <form
        className="club-form club-join-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {publicClub ? <p className="club-disclosure">{t('clubPublicDisclosure')}</p> : null}
        {/* Every way in says it, before the button: results are sent by themselves from here on. */}
        <p className="club-disclosure">
          {t(
            online
              ? 'clubOnlineJoinDisclosure'
              : managed
                ? 'clubManagedJoinDisclosure'
                : 'clubAutoSendDisclosure',
          )}
        </p>
        {online ? (
          <label className="club-opt-in">
            <input
              type="checkbox"
              checked={shareRecords}
              disabled={locked}
              onChange={(event) => setShareRecords(event.target.checked)}
            />
            <span>{t('clubOnlineShareRecords')}</span>
          </label>
        ) : null}
        {admission?.approvalRequired ? (
          <p className="club-quiet">{t('clubApprovalRequired')}</p>
        ) : null}
        {wasHere ? <p className="club-quiet">{t('clubRejoinNote')}</p> : null}
        {invite === null && !publicClub && !endpoint ? (
          <label className="club-field">
            <span className="club-field-label">{t('clubInviteLink')}</span>
            <input
              className="club-input"
              type="text"
              inputMode="url"
              enterKeyHint="next"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t('clubInvitePaste')}
              value={link}
              readOnly={locked}
              aria-invalid={linkProblem || undefined}
              aria-describedby={linkProblem ? 'club-link-error' : undefined}
              onChange={(event) => {
                const value = event.target.value;
                const type = (event.nativeEvent as InputEvent).inputType;
                // WebViews can omit inputType when the whole field is replaced.
                const entered =
                  type === 'insertFromPaste' ||
                  type === 'insertFromDrop' ||
                  (!type && value.length > 1) ||
                  value.length > link.length + 1;
                if (target && value.trim() !== link.trim()) setShareRecords(false);
                setError(null);
                setLink(value);
                setLinkEntered(entered);
              }}
              onBlur={() => setLinkEntered(true)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229)
                  return;
                event.preventDefault();
                if (event.repeat) return;
                setLinkEntered(true);
                const pasted = inviteFromHref(link);
                if (pasted && acceptsLink(pasted)) nicknameInput.current?.focus();
              }}
            />
          </label>
        ) : null}
        {linkProblem ? (
          <p className="club-note club-note-error" role="alert" id="club-link-error">
            {t('clubErr_not_invite')}
          </p>
        ) : null}
        <label className="club-field">
          <span className="club-field-label">
            {t('clubNickname')}
            {nickname && (
              <span className="club-name-count" aria-hidden="true">
                {nickname.length} / {NICKNAME_MAX}
              </span>
            )}
          </span>
          <input
            ref={nicknameInput}
            className="club-input"
            type="text"
            maxLength={NICKNAME_MAX}
            readOnly={locked}
            required
            autoComplete="off"
            value={nickname}
            onChange={(event) => {
              setError(null);
              setNickname(event.target.value);
            }}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={!ready}>
          {unsaved
            ? t(busy ? 'clubLoading' : 'clubRetrySave')
            : busy
              ? t('clubJoining')
              : admissionBusy
                ? t('clubLoading')
                : t(admission?.approvalRequired ? 'clubRequestJoin' : 'clubJoinAndPlay')}
        </button>
        {error ? (
          <p className="club-note club-note-error" role="alert" ref={failure}>
            {error}
            {unsaved ? <> {t('clubKeepForRetry')}</> : null}
          </p>
        ) : null}
        {!error && admissionError && !wasHere ? (
          <>
            <p className="club-note club-note-error" role="alert">
              {admissionError}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={admissionBusy}
              onClick={() => setAdmissionAttempt((n) => n + 1)}
            >
              {t('clubReload')}
            </button>
          </>
        ) : null}
      </form>
    </ScreenFrame>
  );
}
