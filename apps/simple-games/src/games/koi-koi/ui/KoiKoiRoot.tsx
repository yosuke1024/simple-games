import type { PlayTogetherProps } from '@/ui/components/PlayTogetherButton';
import '../i18n';
import { BoardHints } from '@/ui/BoardHints';
import { preferencesKV, type KVStore } from '../../../storage/kv';
import { loadRecord } from '../../../storage/repo';
import { useLoadedRecords } from '../../../ui/useLoadedRecords';
import { KoiKoiProvider, useKoiKoi } from '../state/GameContext';
import { loadSavedGame } from '../storage/gamePersistence';
import { flagsSchema, prefsSchema, statsSchema } from '../storage/schemas';
import { HomeScreen } from './screens/HomeScreen';
import { TutorialScreen } from './screens/TutorialScreen';
import { GameScreen } from './screens/GameScreen';
import { StatsScreen } from './screens/StatsScreen';

import '@/ui/boards/tabletop.css';
import './koi-koi.css';

const defaults = () => ({
  stats: statsSchema.defaultValue(),
  flags: flagsSchema.defaultValue(),
  prefs: prefsSchema.defaultValue(),
  session: null,
});
async function load(kv: KVStore) {
  const [stats, flags, prefs, session] = await Promise.all([
    loadRecord(statsSchema, kv),
    loadRecord(flagsSchema, kv),
    loadRecord(prefsSchema, kv),
    loadSavedGame(kv),
  ]);
  return { stats, flags, prefs, session };
}
interface RootProps extends PlayTogetherProps {
  onExit: () => void;
  entry?: 'collection' | 'shortcut';
  kv?: KVStore;
}
export function KoiKoiRoot({
  onExit,
  entry,
  kv = preferencesKV,
  onPlayTogether,
  playTogetherActive,
}: RootProps) {
  const data = useLoadedRecords(kv, load, defaults);
  if (!data) return null;
  return (
    <KoiKoiProvider
      initialStats={data.stats}
      initialFlags={data.flags}
      initialPrefs={data.prefs}
      initialSession={data.session}
      onExit={onExit}
      entry={entry}
      kv={kv}
    >
      <BoardHints value={data.prefs.showMonthNumbers}>
        <Screens onPlayTogether={onPlayTogether} playTogetherActive={playTogetherActive} />
      </BoardHints>
    </KoiKoiProvider>
  );
}
function Screens(props: PlayTogetherProps) {
  const { screen, run } = useKoiKoi();
  if (screen === 'tutorial') return <TutorialScreen />;
  if (screen === 'game') return <GameScreen key={run} />;
  if (screen === 'stats') return <StatsScreen />;

  return <HomeScreen {...props} />;
}
