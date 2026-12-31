import '../i18n';
import { preferencesKV, type KVStore } from '../../../storage/kv';
import { loadRecord } from '../../../storage/repo';
import { useLoadedRecords } from '../../../ui/useLoadedRecords';
import { ShisenShoProvider, useShisenSho } from '../state/GameContext';
import { loadSavedGames } from '../storage/gamePersistence';
import { flagsSchema, statsSchema } from '../storage/schemas';
import { HomeScreen } from './screens/HomeScreen';
import { TutorialScreen } from './screens/TutorialScreen';
import { GameScreen } from './screens/GameScreen';
import { StatsScreen } from './screens/StatsScreen';
import { LevelsScreen } from './screens/LevelsScreen';
import '@/ui/boards/tabletop.css';
import './shisen-sho.css';

const defaults = () => ({
  stats: statsSchema.defaultValue(),
  flags: flagsSchema.defaultValue(),
  sessions: { level: null, daily: null },
  latest: null,
});
async function load(kv: KVStore) {
  const [stats, flags, saved] = await Promise.all([
    loadRecord(statsSchema, kv),
    loadRecord(flagsSchema, kv),
    loadSavedGames(kv),
  ]);
  return { stats, flags, ...saved };
}
interface RootProps {
  onExit: () => void;
  entry?: 'collection' | 'shortcut';
  kv?: KVStore;
}
export function ShisenShoRoot({ onExit, entry, kv = preferencesKV }: RootProps) {
  const data = useLoadedRecords(kv, load, defaults);
  if (!data) return null;
  return (
    <ShisenShoProvider
      initialStats={data.stats}
      initialFlags={data.flags}
      initialSessions={data.sessions}
      latest={data.latest}
      onExit={onExit}
      entry={entry}
      kv={kv}
    >
      <Screens />
    </ShisenShoProvider>
  );
}
function Screens() {
  const { screen, run } = useShisenSho();
  if (screen === 'tutorial') return <TutorialScreen />;
  if (screen === 'game') return <GameScreen key={run} />;
  if (screen === 'stats') return <StatsScreen />;
  if (screen === 'levels') return <LevelsScreen />;
  return <HomeScreen />;
}
