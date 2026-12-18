import { useEffect, useRef, useState } from 'react';
import type { ClubConnection } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import {
  createManagedClient,
  newOwnerKey,
  operationId,
  TRIAL_CAPACITY,
  type ManagedMembership,
  type OwnerSpace,
} from '../api/managed';
import { ClubApiError } from '../api/errors';
import {
  clearManagedOwnerAdRemoval,
  loadManagedOwner,
  saveManagedOwner,
  saveVerifiedManagedOwner,
} from '../storage/connections';
import {
  DAY_MS,
  estimatedEnd,
  expiryNotice,
  formatEndDate,
  noticeKey,
  remainingTerm,
} from '../pass/notice';
import { fetchPasses } from '../pass/passesApi';
import { errorText, NICKNAME_MAX, ScreenFrame } from './common';
import { ManagedPassRecover } from './ManagedPassRecover';
import { ManagedPassSection } from './ManagedPassSection';
import { useManagedPass, type PassRead } from './useManagedPass';

/**
 * Counts the owner answers saved to the device copy, across every mount of the owner
 * screen: a pass read's late 401 compares it to tell whether a newer answer has saved
 * the copy since the read started. It assumes one owner screen mounted at a time, as
 * ClubRoot renders it, and counts an answer only once its save has finished. The
 * writes to the copy run one after another, so a 401 landing while a newer answer's
 * save is queued clears the copy after that save, and the copy stays cleared until
 * the next owner read (an accepted limit).
 */
let ownerAnswersAccepted = 0;

export function membershipConnection(joined: ManagedMembership): ClubConnection {
  return {
    endpoint: joined.endpoint,
    clubId: joined.club.id,
    clubName: joined.club.name,
    memberId: joined.member.id,
    memberToken: joined.memberToken,
    nickname: joined.member.nickname,
    role: joined.member.role,
    joinedAt: joined.member.joinedAt,
  };
}

/** New Trial keys persist before signup so a lost reply can be retried with the same credential. */
export function ManagedScreen({
  origin,
  onOpen,
  onRecords,
  onBack,
  onOwnerSaved,
}: {
  origin: string;
  onOpen: (c: ClubConnection) => Promise<void>;
  onRecords: (owner: OwnerSpace, ownerToken: string) => void;
  onBack: () => void;
  /**
   * The device copy of the owner state was written or cleared: the screens below
   * read their expiry notice from it (managed-clubs.md chapter 9 「期限のお知らせ」).
   */
  onOwnerSaved?: () => void;
}) {
  const { t, locale } = useSettings();
  // Web retains joins and access with an existing owner key, without signup, club creation or store reads.
  const appBuild = import.meta.env.MODE !== 'web';
  const [key, setKey] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [pendingTrial, setPendingTrial] = useState(false);
  const [space, setSpace] = useState<OwnerSpace | null>(null);
  // The saved key was refused (reissued by the operator, say): offer the key form again.
  const [rejected, setRejected] = useState(false);
  const [, redrawTerm] = useState(0);
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // The pass state read with this key (chapter 9 「パスの API」); shown only for the key it was read with.
  const [passes, setPasses] = useState<{ token: string; read: PassRead } | null>(null);
  // A purchase finished in the store when its key was refused: said above the key form.
  const [passSaved, setPassSaved] = useState(false);
  const createId = useRef<string | null>(null);
  // Numbers the pass reads: only the newest one may change the screen.
  const passesRead = useRef(0);
  // Counts the owner answers the pass section handed in: an owner read that started
  // before one of them was accepted is older than the card it would replace.
  const passAnswers = useRef(0);
  const running = useRef(false);
  const alive = useRef(true);
  // Moves on when a recovered key replaces the screen's: an owner read of the older key
  // still in flight then changes nothing (no refused key, no card, no error).
  const ownerGen = useRef(0);
  /**
   * Tells ClubRoot to read the copy again after every write that ran, even when this
   * screen has gone meanwhile: the screens below still show the notice from the copy.
   */
  const ownerSaved = () => onOwnerSaved?.();
  const showError = (e: unknown) =>
    e instanceof ClubApiError && e.code === 'unauthorized'
      ? t('clubOwnerKeyInvalid')
      : errorText(e, t);
  /** Any pass read still in flight belongs to an older owner read: drop its answer. */
  const dropPasses = () => {
    passesRead.current += 1;
  };
  /**
   * One read of the pass state after an owner answer was accepted, never retried and
   * on no timer (docs/OFFLINE_POLICY.md: the owner opened or reloaded the space). Not
   * through `ownerRequest`: its 401 handling guards only on `alive`, and a late 401
   * for an older key must not take away the space a newer key has just opened.
   */
  const readPasses = (value: string) => {
    if (import.meta.env.MODE === 'web') return;
    const id = ++passesRead.current;
    const accepted = ownerAnswersAccepted;
    const current = () => alive.current && passesRead.current === id;
    void fetchPasses(origin, value)
      .then(
        (view) => {
          if (current()) setPasses({ token: value, read: { kind: 'view', view } });
        },
        async (e: unknown) => {
          // A failed read is kept with its code: the Web build shows nothing for it, the
          // app offers to read again; a refused key is handled below (chapter 9
          // 「販売を終えるとき」).
          if (!(e instanceof ClubApiError && e.code === 'unauthorized')) {
            if (current()) {
              const code = e instanceof ClubApiError ? e.code : 'internal_error';
              setPasses({ token: value, read: { kind: 'failed', code } });
            }
            return;
          }
          if (current()) setPasses(null);
          try {
            // The server refused this key: clear its copy as a refused owner read does. The
            // clear is per credential, so it never touches another key's copy. An owner
            // answer accepted since this read started is newer than the refusal and saved
            // the copy again: it wins, as the newest answer does on the screen. Accepted
            // limit: when the 401 lands after a Reload was pressed but before its answer is
            // saved, the copy is cleared while the screen, no longer current, keeps the old
            // card; if that Reload then fails, the card shows the benefit the copy no longer
            // holds until the next read.
            if (
              accepted === ownerAnswersAccepted &&
              (await clearManagedOwnerAdRemoval({ origin, ownerToken: value }))
            ) {
              ownerSaved();
            }
          } finally {
            // The key form follows even when the storage write failed.
            if (current()) {
              setSpace(null);
              setRejected(true);
              setError(t('clubOwnerKeyInvalid'));
            }
          }
        },
      )
      .catch(() => undefined);
  };
  const acceptOwner = async (value: string, data: OwnerSpace, readPassState = true) => {
    if (!alive.current) return false;
    // Before the first wait: a pass read already in flight belongs to the earlier card
    // and must not land between this answer and its own pass read.
    if (readPassState) dropPasses();
    const saved = await saveVerifiedManagedOwner(
      { origin, ownerToken: value },
      data.benefits.adRemoval,
    );
    if (saved) ownerAnswersAccepted += 1;
    ownerSaved();
    // A Reset, a forgotten key or a different owner must win over a delayed reply.
    if (!alive.current) return false;
    if (!saved) throw new Error('owner_state_not_saved');
    setToken(value);
    setPendingTrial(false);
    setRejected(false);
    setPassSaved(false);
    setSpace(data);
    // The card and the pass line come from the same answer: an earlier line goes with
    // the earlier card when a new read follows. The re-read after creating a Club reads
    // no pass state, so it keeps the line it has rather than leave the screen without one.
    if (readPassState) {
      setPasses(null);
      readPasses(value);
    }
    return true;
  };
  async function ownerRequest<T>(value: string, work: () => Promise<T>): Promise<T> {
    const gen = ownerGen.current;
    try {
      return await work();
    } catch (e) {
      if (
        alive.current &&
        gen === ownerGen.current &&
        e instanceof ClubApiError &&
        e.code === 'unauthorized'
      ) {
        await clearManagedOwnerAdRemoval({ origin, ownerToken: value });
        ownerSaved();
        // A recovered key may have replaced this one during the clear: the refusal is
        // the older key's, so the newer key's screen is left as it is.
        if (alive.current && gen === ownerGen.current) {
          setSpace(null);
          setRejected(true);
        }
      }
      throw e;
    }
  }
  const readOwner = (value: string, readPassState = true) => {
    dropPasses();
    const answersBefore = passAnswers.current;
    const ownPassRead = passesRead.current;
    const gen = ownerGen.current;
    return ownerRequest(value, async () => {
      const data = await createManagedClient(origin, value).owner();
      // A recovered key replaced this one meanwhile: this answer is not the screen's.
      if (gen !== ownerGen.current) return false;
      if (passAnswers.current !== answersBefore) {
        // A purchase's answer was accepted while this read was in flight: the card on
        // screen is as new as this data or newer, so this data is not used. The pass
        // state is still read once when nothing has read it since this read began.
        if (!alive.current) return false;
        if (readPassState && passesRead.current === ownPassRead) readPasses(value);
        return true;
      }
      return acceptOwner(value, data, readPassState);
    });
  };
  /** An owner answer the pass section hands in, counted before anything is awaited. */
  const acceptPassAnswer = (value: string, data: OwnerSpace, readPassState: boolean) => {
    passAnswers.current += 1;
    return acceptOwner(value, data, readPassState);
  };
  useEffect(() => {
    alive.current = true;
    // This run's own flag: `alive` is shared, so a development build's StrictMode rerun
    // would set it back and let the first run read the owner and the passes as well.
    let cancelled = false;
    // A recovered key that replaced the screen's while this read ran wins over it.
    const gen = ownerGen.current;
    void loadManagedOwner()
      .then(async (saved) => {
        if (cancelled || !alive.current || gen !== ownerGen.current || saved?.origin !== origin)
          return;
        if (import.meta.env.MODE === 'web' && saved.pendingTrial) return;
        setToken(saved.ownerToken);
        setPendingTrial(saved.pendingTrial === true);
        // Resume an unfinished signup only when its owner presses Continue.
        if (!saved.pendingTrial) await readOwner(saved.ownerToken);
      })
      .catch((e: unknown) => {
        if (!cancelled && alive.current && gen === ownerGen.current) setError(showError(e));
      })
      .finally(() => {
        // After a switch to a recovered key, the read of that key owns the busy flag.
        if (!cancelled && alive.current && gen === ownerGen.current) setBusy(false);
      });
    return () => {
      cancelled = true;
      alive.current = false;
    };
    // The owner asked to open this space; no background refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);
  const validUntil = space?.owner.validUntil ?? null;
  const graceUntil = space?.owner.graceUntil;
  // Refresh the local label at its next boundary, including the end of grace.
  // No polling of the store or server. A resumed WebView may have slept past it.
  useEffect(() => {
    if (!validUntil) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      redrawTerm((n) => n + 1);
      schedule();
    };
    const schedule = () => {
      const now = Date.now();
      const paid = Date.parse(validUntil) - now;
      const left = paid > 0 ? paid : graceUntil ? Date.parse(graceUntil) - now : 0;
      if (left <= 0 || !Number.isFinite(left)) return;
      const step = left > DAY_MS || paid <= 0 ? DAY_MS : left > 3600000 ? 3600000 : 60000;
      timer = setTimeout(refresh, left % step || step);
    };
    schedule();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [validUntil, graceUntil]);
  const run = async (work: () => Promise<void>) => {
    if (running.current) return;
    // A recovered key that replaces the screen's takes the screen over from this run
    // (`recovered`): from then on this run shows no error and leaves the busy flag alone.
    const gen = ownerGen.current;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      if (alive.current && gen === ownerGen.current) setError(showError(e));
    } finally {
      if (gen === ownerGen.current) {
        running.current = false;
        if (alive.current) setBusy(false);
      }
    }
  };
  /**
   * True while no recovered key has replaced the screen's since `gen` was taken. The
   * server hands a recovered key out only once, so a run of the older key checks this
   * before each save and each change of the screen's key: past a switch it writes nothing.
   */
  const notReplaced = (gen: number) => alive.current && gen === ownerGen.current;
  const connectOwner = () =>
    run(async () => {
      const gen = ownerGen.current;
      setPassSaved(false);
      const value = key.trim();
      dropPasses();
      const data = await createManagedClient(origin, value).owner();
      if (!notReplaced(gen)) return;
      await saveManagedOwner({ origin, ownerToken: value });
      ownerSaved();
      if (!notReplaced(gen)) return;
      setToken(value);
      if (await acceptOwner(value, data)) setKey('');
    });
  const startTrial = () =>
    run(async () => {
      const gen = ownerGen.current;
      const value = pendingTrial && token ? token : newOwnerKey();
      if (!alive.current) return;
      // A safeguard only: the Trial card shows only before any pass read has started on
      // this mount (a read sets the key and ends the pending signup), so none is in flight.
      dropPasses();
      if (!pendingTrial) {
        await saveManagedOwner({ origin, ownerToken: value, pendingTrial: true });
        ownerSaved();
        if (!notReplaced(gen)) return;
        setToken(value);
        setPendingTrial(true);
      }
      await ownerRequest(value, async () => {
        const data = await createManagedClient(origin, value).startTrial();
        if (!notReplaced(gen)) return;
        await acceptOwner(value, data);
      });
    });
  const create = () =>
    run(async () => {
      if (!token) return;
      const gen = ownerGen.current;
      createId.current ??= operationId();
      const api = createManagedClient(origin, token);
      const clientId = createId.current;
      const joined = await ownerRequest(token, () =>
        api.create(name.trim(), nickname.trim(), clientId),
      );
      if (!alive.current) return;
      createId.current = null;
      // Past a switch the screen is the recovered key's and its own read is already
      // running: the form and the re-read below belong to the older key's screen and are
      // skipped (the re-read would read the older key as the screen's).
      if (gen === ownerGen.current) {
        setName('');
        setNickname('');
        // No pass read: opening the new Club replaces this screen at once, so nobody
        // would see its answer.
        try {
          await readOwner(token, false);
        } catch (e) {
          // A failure with no switch is the owner's to see, and the Club is not opened.
          // Past a switch the read was the older key's and its failure is not the
          // screen's: the new Club is opened as when the read answered.
          if (gen === ownerGen.current) throw e;
        }
      }
      // The new Club is opened all the same: its member token comes only in this answer,
      // and opening writes the membership, not the owner.
      if (alive.current) await onOpen(membershipConnection(joined));
    });
  const open = (id: string) =>
    run(async () => {
      if (!token) return;
      const joined = await ownerRequest(token, () =>
        createManagedClient(origin, token).connect(id),
      );
      if (alive.current) await onOpen(membershipConnection(joined));
    });
  /** The pass section asks for one more read of the pass state (its Retry). */
  const rereadPasses = () => {
    if (!token) return;
    setPasses(null);
    readPasses(token);
  };
  /**
   * The owner card's Reload, for an answer that owes a fresh owner state: one owner
   * read and the pass read after it. Resolves true when the owner answer was accepted,
   * false when it could not run (`run` drops it while another run is busy) or failed;
   * on false the pass section reads the pass state itself, once.
   */
  const reloadOwner = async (): Promise<boolean> => {
    let accepted = false;
    await run(async () => {
      if (token) accepted = await readOwner(token);
    });
    return accepted;
  };
  /** A send refused the key the screen shows: as a refused owner read does. */
  const refusedByPass = async (value: string, purchaseSaved: boolean) => {
    if (!alive.current || value !== token) return;
    const gen = ownerGen.current;
    await clearManagedOwnerAdRemoval({ origin, ownerToken: value });
    ownerSaved();
    // A recovered key that replaced this one during the clear keeps its screen.
    if (alive.current && gen === ownerGen.current) {
      setSpace(null);
      setRejected(true);
      setError(t('clubOwnerKeyInvalid'));
      // A purchase kept in the store stays said when a later send of the same refused key
      // kept nothing; trying another key or an accepted owner answer clears it.
      setPassSaved((was) => was || purchaseSaved);
    }
  };
  /**
   * "Check earlier purchases" saved a new key (managed-clubs.md §9 「鍵をなくしたとき」):
   * the screen switches to it and reads the owner once, as when a key is entered. The
   * key is set before the read, so Reload uses it when that read fails.
   */
  const recovered = (value: string) => {
    // Opened after the save: the screen already reads the new key on its own.
    if (!alive.current || token === value) return;
    ownerGen.current += 1;
    // The old key's benefit is gone from the copy: ClubRoot reads it again.
    ownerSaved();
    dropPasses();
    setPasses(null);
    setSpace(null);
    setRejected(false);
    setPendingTrial(false);
    setPassSaved(false);
    setError(null);
    setKey('');
    setToken(value);
    // A run still in flight belongs to the older key and no longer owns the screen, so the
    // new key's read starts now rather than being dropped. The older run's request still
    // gets its answer, but past this point it shows no error, leaves the busy flag alone,
    // starts no save of the owner and changes neither the screen's key nor its space: an
    // owner read drops its answer and a refusal clears nothing, Connect and Start Trial
    // stop before their next save or key change, and Create neither clears its form nor
    // reads the older key again. A save already started before the switch still finishes.
    // Opening a Club already being joined, or the Club a Create in flight made, still
    // opens it, also when Create's re-read of the older key fails: that writes the
    // membership, not the owner.
    running.current = false;
    void run(async () => {
      await readOwner(value);
    });
  };
  const pass = useManagedPass({
    origin,
    token,
    ready: space !== null && !pendingTrial && !rejected,
    passes,
    onOwnerAnswer: acceptPassAnswer,
    onReread: rereadPasses,
    onReloadOwner: reloadOwner,
    onRefusedKey: (value, saved) => void refusedByPass(value, saved),
    rejected,
    clubCount: space?.clubs.length ?? null,
    screenBusy: busy,
    onRecovered: recovered,
  });
  // While "Check earlier purchases" runs, the screen's own buttons wait too: each of them
  // could change the key or the space the recover is replacing.
  const locked = busy || pass.recover.kind === 'recovering';
  const date = validUntil ? formatEndDate(validUntil, locale) : '';
  // Inside the notice window the notice takes the end-date line's place, from the
  // owner answer just read, not the device copy (chapter 9 「期限のお知らせ」).
  const now = Date.now();
  const paidEnd = validUntil ? Date.parse(validUntil) : 0;
  const priorGraceDays = graceUntil && paidEnd ? (Date.parse(graceUntil) - paidEnd) / DAY_MS : 0;
  const inGrace = !!graceUntil && Date.parse(graceUntil) > now;
  const notice = expiryNotice(validUntil, now, graceUntil);
  const expired = validUntil !== null && Date.parse(validUntil) <= now;
  // Either signal stops the plan: the server's status, or the device clock past the end date.
  const stopped = space?.owner.status === 'expired' || expired;
  // An ended Basic keeps the free floor (chapter 9 「期限が過ぎたあと」); a stopped Trial does not.
  const lapsedBasic = space?.owner.plan === 'basic' && stopped;
  // The floor's first Club: the server's status alone is enough, so a device clock running
  // behind still offers it. The server refuses it for a stopped Trial, so the form never shows.
  const lateWeek = lapsedBasic && inGrace && now >= paidEnd + 7 * DAY_MS;
  const remaining =
    !stopped && space?.owner.plan === 'basic' ? remainingTerm(paidEnd, now, locale) : null;
  const confirmation = pass.state.kind === 'confirming' ? pass.state : null;
  let preview: string | undefined;
  if (confirmation) {
    const extendsPlan = space?.owner.plan === 'basic' && paidEnd && (!stopped || inGrace);
    const base = extendsPlan && !(lateWeek && confirmation.term === 'week') ? paidEnd : now;
    const end = estimatedEnd(confirmation.term, base);
    const duration = remainingTerm(end, now, locale);
    if (duration)
      preview = t('clubPassEstimate', {
        duration,
        date: formatEndDate(new Date(end).toISOString(), locale),
      });
  }
  const floorCreate = lapsedBasic && space.clubs.length === 0;
  const canCreate =
    (space?.owner.status === 'active' && !expired && space.clubs.length < space.limits.maxClubs) ||
    floorCreate;
  const benefit = space?.benefits.adRemoval;
  // The note below says the plan stopped whenever the server does, so the date line
  // says "ended" then too, even when the device clock is still before the end date.
  // The rows outside this screen read only the device copy's date, so in that case
  // they still say "ends on" the same date (an accepted difference).
  const noticeLineKey = notice ? (stopped ? 'clubPassEnded' : noticeKey(notice)) : null;
  return (
    <ScreenFrame title={t('clubOwnerSpace')} onBack={onBack} t={t}>
      {busy ? (
        <p className="club-quiet" role="status">
          {t('clubLoading')}
        </p>
      ) : null}
      {error ? (
        <p className="club-note club-note-error" role="alert">
          {error}
        </p>
      ) : null}
      {appBuild && !space && (!token || pendingTrial) ? (
        <section className="club-managed-card">
          <h2>{t('clubTrialPlan')}</h2>
          <p>{t('clubTrialHelp')}</p>
          <p className="club-quiet">{t('clubPassEntry')}</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={locked}
            onClick={() => void startTrial()}
          >
            {t(pendingTrial ? 'clubTrialRetry' : 'clubTrialStart')}
          </button>
        </section>
      ) : null}
      {!space && token && !pendingTrial && !rejected ? (
        <button
          type="button"
          className="btn btn-ghost"
          disabled={locked}
          onClick={() =>
            void run(async () => {
              await readOwner(token);
            })
          }
        >
          {t('clubReload')}
        </button>
      ) : null}
      {!space && (!token || rejected) && passSaved ? (
        <p className="club-note">{t('clubPassSaved')}</p>
      ) : null}
      {!space && (!token || rejected) ? (
        <form
          className="club-form"
          onSubmit={(e) => {
            e.preventDefault();
            void connectOwner();
          }}
        >
          <label className="club-field">
            <span>{t('clubOwnerKey')}</span>
            <input
              className="club-input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              value={key}
              maxLength={128}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
          <p className="club-quiet">{t('clubOwnerKeyHelp')}</p>
          <button className="btn btn-primary" disabled={locked || key.trim().length < 16}>
            {t('clubOwnerConnect')}
          </button>
        </form>
      ) : space ? (
        <>
          <section className="club-managed-card">
            <h2>{space.owner.plan === 'trial' ? t('clubTrialPlan') : t('clubBasicPlan')}</h2>
            {/* The wire still carries 3 × 50 for an ended Basic; the card does not show it,
                because only the floor works now (chapter 9 「期限が過ぎたあと」). */}
            {lapsedBasic ? null : (
              <p>
                {t('clubOwnerUsage', {
                  used: space.clubs.length,
                  max: space.limits.maxClubs,
                  members: space.limits.maxMembersPerClub,
                })}
              </p>
            )}
            {remaining ? (
              <p role="status">
                <strong>{t('clubPassRemaining', { duration: remaining })}</strong>
              </p>
            ) : null}
            <p className="club-quiet">
              {validUntil === null
                ? t('clubTrialNoExpiry')
                : noticeLineKey
                  ? t(noticeLineKey, { date })
                  : t('clubOwnerExpires', { date })}
            </p>
            {lapsedBasic && inGrace && graceUntil ? (
              <p className="club-note">
                {t('clubGraceUntil', { date: formatEndDate(graceUntil, locale) })}
                {lateWeek ? ' ' + t('clubLateWeek') : null}
              </p>
            ) : lapsedBasic ? (
              <p className="club-note">{t('clubPassAfter', { members: TRIAL_CAPACITY.members })}</p>
            ) : stopped ? (
              <p className="club-note">{t('clubSubscriptionExpired')}</p>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost"
              disabled={locked}
              onClick={() =>
                void run(async () => {
                  if (token) await readOwner(token);
                })
              }
            >
              {t('clubReload')}
            </button>
          </section>
          {appBuild ? (
            <ManagedPassSection
              pass={pass}
              preview={preview}
              plan={space.owner.plan}
              lapsedBasic={lapsedBasic}
              inGrace={lapsedBasic && inGrace}
              priorGraceDays={priorGraceDays}
              lateWeek={lateWeek}
              t={t}
            />
          ) : null}
          {benefit ? (
            <section className="club-managed-card">
              <h2>{t('clubOwnerAdRemovalTitle')}</h2>
              <p>
                {t('clubOwnerMemberProgress', {
                  n: benefit.memberCount,
                  required: benefit.requiredMembers,
                })}
              </p>
              <progress
                className="club-owner-progress"
                aria-label={t('clubOwnerAdRemovalTitle')}
                aria-valuetext={t('clubOwnerMemberProgress', {
                  n: benefit.memberCount,
                  required: benefit.requiredMembers,
                })}
                value={Math.min(benefit.memberCount, benefit.requiredMembers)}
                max={benefit.requiredMembers}
              />
              <p role="status">
                {t(
                  benefit.active && !expired
                    ? 'clubOwnerAdRemovalActive'
                    : 'clubOwnerAdRemovalInactive',
                )}
              </p>
              <p className="club-quiet">
                {t('clubOwnerAdRemovalHelp', { required: benefit.requiredMembers })}
              </p>
              <p className="club-quiet">{t('clubOwnerMemberCountHelp')}</p>
            </section>
          ) : null}
          {space.clubs.map((club) => (
            <button
              key={club.id}
              type="button"
              className="settings-row club-line"
              disabled={locked}
              onClick={() => void open(club.id)}
            >
              <span className="settings-row-label">{club.name}</span>
              <span className="settings-row-value">
                {t('clubMembersCount', { n: club.memberCount })}
              </span>
            </button>
          ))}
          {space.clubs.length > 0 ? (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={locked}
              onClick={() => {
                if (token) onRecords(space, token);
              }}
            >
              {t('clubRecordBook')}
            </button>
          ) : null}
          {appBuild && canCreate ? (
            <form
              className="club-form club-managed-card"
              onSubmit={(e) => {
                e.preventDefault();
                void create();
              }}
            >
              <h2>{t('clubCreate')}</h2>
              <label className="club-field">
                <span>{t('clubName')}</span>
                <input
                  className="club-input"
                  value={name}
                  maxLength={40}
                  onChange={(e) => {
                    setName(e.target.value);
                    createId.current = null;
                  }}
                />
              </label>
              <label className="club-field">
                <span>{t('clubNickname')}</span>
                <input
                  className="club-input"
                  value={nickname}
                  maxLength={NICKNAME_MAX}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    createId.current = null;
                  }}
                />
              </label>
              <button
                className="btn btn-primary"
                disabled={locked || !name.trim() || !nickname.trim()}
              >
                {t('clubCreate')}
              </button>
            </form>
          ) : null}
        </>
      ) : null}
      {/* With no space shown, "Check earlier purchases" sits below the key form. */}
      {appBuild && !space && (!token || rejected) ? <ManagedPassRecover pass={pass} t={t} /> : null}
    </ScreenFrame>
  );
}
