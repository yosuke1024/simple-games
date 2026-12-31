import '../i18n';
import { loadRecord } from '@/storage/repo';
import { useSettings } from '@/state/SettingsContext';
import { BoardHintSetting } from '@/ui/components/BoardHintSetting';
import { prefsSchema } from '../storage/prefs';

export function Go9x9SettingsSection() {
  const { t } = useSettings();
  return (
    <BoardHintSetting
      title={t('go9x9Name')}
      label={t('go9x9ShowTerritory')}
      note={t('go9x9ShowTerritoryNote')}
      schema={prefsSchema}
      preference="showTerritory"
    />
  );
}

export async function loadBoardHints() {
  return (await loadRecord(prefsSchema)).showTerritory;
}
