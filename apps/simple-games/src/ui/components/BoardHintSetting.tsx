import { useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { preferencesKVWithReadStatus } from '@/storage/kv';
import { loadRecordWithStatus, savePreference } from '@/storage/repo';
import type { SchemaDef } from '@/storage/schemas';
import { useLoadedRecords } from '../useLoadedRecords';
import { Toggle } from './Toggle';

/** A single display switch in a game's own preferences record. */
export function BoardHintSetting<K extends string, T extends Record<K, boolean>>({
  title,
  label,
  note,
  schema,
  preference,
}: {
  title: string;
  label: string;
  note: string;
  schema: SchemaDef<T>;
  preference: K;
}) {
  const { t } = useSettings();
  const loaded = useLoadedRecords(
    preferencesKVWithReadStatus,
    (kv) => loadRecordWithStatus(schema, kv),
    () => ({ value: schema.defaultValue(), readable: false }),
  );
  const [choice, setChoice] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const revision = useRef(0);
  if (!loaded) return null;
  // The contribution boundary offers a retry. Never replace unreadable
  // match options with a default difficulty or round count.
  if (!loaded.readable) throw new Error('Could not read display preferences');
  const change = (value: boolean) => {
    const attempt = ++revision.current;
    setChoice(value);
    setFailed(false);
    void savePreference(schema, { ...loaded.value, [preference]: value }).then((saved) => {
      if (attempt === revision.current && !saved) setFailed(true);
    });
  };
  return (
    <section className="settings-group" aria-label={title}>
      <h2 className="settings-group-title">{title}</h2>
      <Toggle label={label} checked={choice ?? loaded.value[preference]} onChange={change} />
      <p className="settings-note">{note}</p>
      {failed && choice !== null && (
        <div role="alert">
          <p className="settings-note">{t('settingsSaveFailed')}</p>
          <button className="btn btn-secondary" type="button" onClick={() => change(choice)}>
            {t('gameLoadRetry')}
          </button>
        </div>
      )}
    </section>
  );
}
