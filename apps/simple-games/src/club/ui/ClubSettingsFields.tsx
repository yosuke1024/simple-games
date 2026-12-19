import { useMemo, useRef } from 'react';
import { useSettings } from '@/state/SettingsContext';
import type { ClubSettings } from '../api/managementTypes';
import { ClubGameOptions } from './ClubGameOptions';
import { shelfGames } from './standings';

export const INITIAL_CLUB_SETTINGS: ClubSettings = {
  visibility: 'private',
  approvalRequired: false,
  allowedGameIds: null,
};

export function changedSettings(before: ClubSettings | null, draft: ClubSettings | null) {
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

export function ClubSettingsFields({
  settings,
  onChange,
  creating = false,
}: {
  settings: ClubSettings;
  onChange: (next: ClubSettings) => void;
  creating?: boolean;
}) {
  const { t } = useSettings();
  const games = useMemo(() => [...shelfGames().values()].map(({ game }) => game), []);
  const previousChoices = useRef(settings.allowedGameIds);
  function edit(next: ClubSettings) {
    if (next.allowedGameIds !== null) previousChoices.current = next.allowedGameIds;
    onChange(next);
  }
  return (
    <>
      <fieldset className="club-managed-fieldset">
        <legend>{t('clubVisibility')}</legend>
        <label className="club-choice">
          <input
            type="radio"
            name="visibility"
            checked={settings.visibility === 'private'}
            onChange={() => edit({ ...settings, visibility: 'private' })}
          />
          {t('clubVisibilityPrivate')}
        </label>
        <label className="club-choice">
          <input
            type="radio"
            name="visibility"
            checked={settings.visibility === 'public'}
            onChange={() => edit({ ...settings, visibility: 'public' })}
          />
          {t('clubVisibilityPublic')}
        </label>
        {!creating ? <p className="club-quiet">{t('clubVisibilityHelp')}</p> : null}
      </fieldset>
      <label className="club-choice">
        {/* A checked auto-approval box means approvalRequired is false. */}
        <input
          type="checkbox"
          checked={!settings.approvalRequired}
          onChange={(e) => edit({ ...settings, approvalRequired: !e.target.checked })}
        />
        {t('clubAutoApprove')}
      </label>
      {creating && (settings.approvalRequired || settings.visibility === 'public') ? (
        <p className="club-quiet club-create-access" role="status">
          {t(settings.approvalRequired ? 'clubApprovalRequired' : 'clubOpenJoinNotice')}
        </p>
      ) : null}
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
                allowedGameIds: previousChoices.current ?? (creating ? [] : games.map((g) => g.id)),
              })
            }
          />
          {t('clubGamesSelected')}
        </label>
        {creating && settings.allowedGameIds?.length === 0 ? (
          <p className="club-quiet" role="status">
            {t('clubNoGames')}
          </p>
        ) : null}
        {settings.allowedGameIds !== null ? (
          <ClubGameOptions
            games={games}
            ids={settings.allowedGameIds}
            onChange={(allowedGameIds) => edit({ ...settings, allowedGameIds })}
          />
        ) : null}
      </fieldset>
    </>
  );
}
