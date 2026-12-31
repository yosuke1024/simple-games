import '../i18n';
import { loadRecord } from '@/storage/repo';
import { useSettings } from '@/state/SettingsContext';
import { BoardHintSetting } from '@/ui/components/BoardHintSetting';
import { prefsSchema } from '../storage/prefs';

export function KoiKoiSettingsSection() {
  const { t } = useSettings();
  return (
    <BoardHintSetting
      title={t('koiKoiName')}
      label={t('koiKoiShowMonthNumbers')}
      note={t('koiKoiShowMonthNumbersNote')}
      schema={prefsSchema}
      preference="showMonthNumbers"
    />
  );
}

export async function loadBoardHints() {
  return (await loadRecord(prefsSchema)).showMonthNumbers;
}
