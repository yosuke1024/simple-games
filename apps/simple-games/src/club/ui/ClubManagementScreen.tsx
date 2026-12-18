import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClubConnection } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { createClient } from '../api/client';
import type { ClubSettings, JoinApplication } from '../api/managementTypes';
import { updateClubGames, updateClubName } from '../storage/connections';
import { ActionFeedback, dateLabel, errorText, revealClubChoice, ScreenFrame } from './common';
import { shelfGames } from './standings';

import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import { ClubGameOptions } from './ClubGameOptions';

function changedSettings(before: ClubSettings | null, draft: ClubSettings | null) {
  const result: Partial<ClubSettings> = {};
  if (!before || !draft) return result;
  if (draft.visibility !== before.visibility) result.visibility = draft.visibility;
  if (draft.approvalRequired !== before.approvalRequired)
    result.approvalRequired = draft.approvalRequired;
  const a = before.allowedGameIds,
    b = draft.allowedGameIds;
  if (a !== b && (!a || !b || a.length !== b.length || b.some((id) => !a.includes(id))))
    result.allowedGameIds = b;
  return result;
}

export function ClubManagementScreen({
  connection,
  onChanged,
  onBack,
}: {
  connection: ClubConnection;
  onChanged: () => void;
  onBack: () => void;
}) {
  const { t, locale } = useSettings();
  const [settings, setSettings] = useState<ClubSettings | null>(null);
  const [original, setOriginal] = useState<ClubSettings | null>(null);
  const [savedName, setSavedName] = useState(connection.clubName);
  const [requests, setRequests] = useState<JoinApplication[] | null>(null);
  const [name, setName] = useState(connection.clubName);
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<{ id?: string; text: string } | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [unsynced, setUnsynced] = useState<'settings' | 'name' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const alive = useRef(true);
  const submitting = useRef(false);
  const requesting = useRef(false);
  const previousChoices = useRef<string[] | null>(null);
  const api = () => createClient(connection.endpoint, connection.memberToken);
  const games = useMemo(() => [...shelfGames().values()].map(({ game }) => game), []);
  const patch = changedSettings(original, settings);
  const changed = Object.keys(patch).length > 0;
  const renamed = name.trim() !== savedName;
  const dirty = changed || renamed || unsynced !== null;

  // Requests and settings have independent responses. A failed read does
  // not mean there are no applicants, nor should a refresh undo a draft.
  const loadSettings = async () => {
    setReading(true);
    setError(null);
    try {
      const value = await api().settings();
      if (!alive.current) return;
      setSettings(value);
      setOriginal(value);
      previousChoices.current = value.allowedGameIds;
    } catch (e) {
      if (alive.current) setError(errorText(e, t));
    } finally {
      if (alive.current) setReading(false);
    }
  };

  const readOrDecide = async (decision?: { id: string; answer: 'approve' | 'reject' }) => {
    if (requesting.current) return;
    requesting.current = true;
    setDeciding(decision?.id ?? null);
    setRequestBusy(true);
    setRequestError(null);
    try {
      if (decision) {
        await api().decideJoinRequest(decision.id, decision.answer);
        if (!alive.current) return;
        setRequests((rows) => rows?.filter((row) => row.id !== decision.id) ?? null);
        onChanged();
      } else {
        const pending = await api().joinRequests();
        if (alive.current) setRequests(pending);
      }
    } catch (e) {
      if (alive.current) setRequestError({ id: decision?.id, text: errorText(e, t) });
    } finally {
      requesting.current = false;
      if (alive.current) {
        setRequestBusy(false);
        setDeciding(null);
      }
    }
  };

  useEffect(() => {
    alive.current = true;
    void loadSettings();
    void readOrDecide();
    return () => {
      alive.current = false;
    };
  }, [connection.endpoint]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!dirty || !name.trim() || !settings || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError(null);
    setSaved(false);
    let committed = false;
    try {
      // The server can accept a change even when the device copy fails.
      // Retry only that local write, using the last accepted value. The
      // person can continue editing the draft in the meantime.
      if (unsynced) {
        if (unsynced === 'settings')
          await updateClubGames(connection.endpoint, original!.allowedGameIds);
        else await updateClubName(connection.endpoint, savedName);
        if (!alive.current) return;
        committed = true;
        setUnsynced(null);
      }
      if (changed) {
        const result = await api().updateSettings(patch);
        if (!alive.current) return;
        committed = true;
        setSettings(result);
        setOriginal(result);
        setUnsynced('settings');
        await updateClubGames(connection.endpoint, result.allowedGameIds);
        if (!alive.current) return;
        setUnsynced(null);
      }
      if (renamed) {
        const club = await api().renameClub(name.trim());
        if (!alive.current) return;
        committed = true;
        setName(club.name);
        setSavedName(club.name);
        setUnsynced('name');
        await updateClubName(connection.endpoint, club.name);
        if (!alive.current) return;
        setUnsynced(null);
      }
      setSaved(true);
    } catch (e) {
      if (alive.current) setError(errorText(e, t));
    } finally {
      submitting.current = false;
      if (alive.current) {
        setSaving(false);
        if (committed) onChanged();
      }
    }
  };

  function edit(next: ClubSettings) {
    setError(null);
    setSaved(false);
    setSettings(next);
    if (next.allowedGameIds !== null) previousChoices.current = next.allowedGameIds;
  }

  const busy = saving || requestBusy;
  // Waiting requests come first: they are what the owner came for (2026-10-24).
  const requestsSection = (
    <section className="club-requests" aria-labelledby="club-requests-title">
      <div className="club-toolbar">
        <h2 id="club-requests-title" className="home-section-label">
          {t('clubJoinRequests')}
        </h2>
        <button
          type="button"
          className="club-text-btn"
          disabled={busy}
          onClick={() => void readOrDecide()}
        >
          {t('clubReload')}
        </button>
      </div>
      {requestBusy && !deciding && (
        <p role="status" className="club-quiet">
          {t('clubLoading')}
        </p>
      )}
      {requestError && !requestError.id && (
        <p role="alert" className="club-note club-note-error">
          {requestError.text}
        </p>
      )}
      {requests?.length === 0 && !requestError && !requestBusy ? (
        <p className="club-quiet">{t('clubNothingYet')}</p>
      ) : null}
      {requests?.map((request, index) => (
        <section key={request.id} className="club-managed-card club-request">
          <h3 id={`club-request-${index}`}>{request.nickname}</h3>
          <time className="club-quiet" dateTime={request.expiresAt}>
            {t('clubRequestUntil', { date: dateLabel(request.expiresAt, locale) })}
          </time>
          <div className="club-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              aria-describedby={`club-request-${index}`}
              onClick={() => void readOrDecide({ id: request.id, answer: 'approve' })}
            >
              {t('clubApprove')}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              aria-describedby={`club-request-${index}`}
              onClick={() => void readOrDecide({ id: request.id, answer: 'reject' })}
            >
              {t('clubReject')}
            </button>
          </div>
          {deciding === request.id ? (
            <p role="status" className="club-quiet">
              {t('clubLoading')}
            </p>
          ) : null}
          {requestError?.id === request.id ? (
            <ActionFeedback>{requestError.text}</ActionFeedback>
          ) : null}
        </section>
      ))}
    </section>
  );
  const waiting = !!requests?.length || !!requestError;

  return (
    <ScreenFrame
      title={t('clubManageClub')}
      onBack={() => {
        if (dirty && !saving) setLeaving(true);
        else onBack();
      }}
      t={t}
      dialog={
        leaving && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubLeaveDraft')}
            cancelLabel={t('cancel')}
            confirmLabel={t('clubLeaveWithoutSaving')}
            onCancel={() => setLeaving(false)}
            onConfirm={onBack}
          />
        )
      }
    >
      {waiting && requestsSection}
      {reading && (
        <p role="status" className="club-quiet">
          {t('clubLoading')}
        </p>
      )}
      {!settings && error && (
        <>
          <p role="alert" className="club-note club-note-error">
            {error}
          </p>
          <button type="button" className="btn btn-secondary" onClick={() => void loadSettings()}>
            {t('clubReload')}
          </button>
        </>
      )}
      {settings ? (
        <form
          className="club-form club-management"
          onFocus={revealClubChoice}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset className="club-edit" disabled={saving}>
            <label className="club-field">
              <span className="club-field-label">{t('clubName')}</span>
              <input
                className="club-input"
                maxLength={40}
                required
                autoComplete="off"
                value={name}
                onChange={(event) => {
                  setSaved(false);
                  setError(null);
                  setName(event.target.value);
                }}
              />
            </label>
            <fieldset className="club-managed-fieldset">
              <legend>{t('clubVisibility')}</legend>
              <label className="club-choice">
                <input
                  type="radio"
                  name="visibility"
                  checked={settings.visibility === 'public'}
                  onChange={() => edit({ ...settings, visibility: 'public' })}
                />
                {t('clubVisibilityPublic')}
              </label>
              <label className="club-choice">
                <input
                  type="radio"
                  name="visibility"
                  checked={settings.visibility === 'private'}
                  onChange={() => edit({ ...settings, visibility: 'private' })}
                />
                {t('clubVisibilityPrivate')}
              </label>
              <p className="club-quiet">{t('clubVisibilityHelp')}</p>
            </fieldset>
            <label className="club-choice">
              {/* Said as what happens without the owner (2026-10-24): ticked, a request is a
                member at once; unticked, it waits for the owner. The stored setting is
                `approvalRequired`, the opposite of the box. */}
              <input
                type="checkbox"
                checked={!settings.approvalRequired}
                onChange={(e) => edit({ ...settings, approvalRequired: !e.target.checked })}
              />
              {t('clubAutoApprove')}
            </label>
            <fieldset className="club-managed-fieldset">
              <legend>{t('clubGames')}</legend>
              <label className="club-choice">
                <input
                  type="radio"
                  name="games"
                  checked={settings.allowedGameIds === null}
                  onChange={() => edit({ ...settings, allowedGameIds: null })}
                />
                {t('clubGamesAll')}
              </label>
              <label className="club-choice">
                <input
                  type="radio"
                  name="games"
                  checked={settings.allowedGameIds !== null}
                  onChange={() =>
                    edit({
                      ...settings,
                      allowedGameIds: previousChoices.current ?? games.map((g) => g.id),
                    })
                  }
                />
                {t('clubGamesSelected')}
              </label>
              {settings.allowedGameIds !== null ? (
                <ClubGameOptions
                  games={games}
                  ids={settings.allowedGameIds}
                  onChange={(allowedGameIds) => edit({ ...settings, allowedGameIds })}
                />
              ) : null}
            </fieldset>
          </fieldset>
          <div className="club-save" data-edited={dirty || !!error || saved || undefined}>
            {error && (
              <p className="club-note club-note-error" role="alert">
                {error}
              </p>
            )}
            {saved && (
              <p className="club-quiet" role="status">
                {t('clubSettingsSaved')}
              </p>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !dirty || !name.trim()}
            >
              {t(saving ? 'clubLoading' : 'clubSave')}
            </button>
          </div>
        </form>
      ) : null}
      {!waiting && requestsSection}
    </ScreenFrame>
  );
}
