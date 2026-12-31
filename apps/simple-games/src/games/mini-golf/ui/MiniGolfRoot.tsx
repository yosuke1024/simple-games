import type { PlayTogetherProps } from '@/ui/components/PlayTogetherButton';
import '../i18n';
import { preferencesKV, type KVStore } from '../../../storage/kv';
import { loadRecord } from '../../../storage/repo';
import { useLoadedRecords } from '../../../ui/useLoadedRecords';
import { MiniGolfProvider, useMiniGolf } from '../state/GameContext';
import { loadSavedGames } from '../storage/gamePersistence';
import { flagsSchema, statsSchema, unlocked } from '../storage/schemas';
import { HomeScreen } from './screens/HomeScreen';
import { TutorialScreen } from './screens/TutorialScreen';
import { GameScreen } from './screens/GameScreen';
import { StatsScreen } from './screens/StatsScreen';
import { LevelsScreen } from './screens/LevelsScreen';
import '@/ui/boards/tabletop.css';
import './mini-golf.css';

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
  // A partial backup can contain a later course without its qualifying results.
  const round = saved.sessions.level?.round;
  if (round && round.index > unlocked(stats)) {
    saved.sessions.level = null;
    saved.latest = saved.sessions.daily ? 'daily' : null;
  }
  return { stats, flags, ...saved };
}
interface RootProps extends PlayTogetherProps {
  onExit: () => void;
  entry?: 'collection' | 'shortcut';
  kv?: KVStore;
}
export function MiniGolfRoot({
  onExit,
  entry,
  kv = preferencesKV,
  onPlayTogether,
  playTogetherActive,
}: RootProps) {
  const data = useLoadedRecords(kv, load, defaults);
  if (!data) return null;
  return (
    <MiniGolfProvider
      initialStats={data.stats}
      initialFlags={data.flags}
      initialSessions={data.sessions}
      latest={data.latest}
      onExit={onExit}
      entry={entry}
      kv={kv}
    >
      <Screens onPlayTogether={onPlayTogether} playTogetherActive={playTogetherActive} />
    </MiniGolfProvider>
  );
}
function Screens(props: PlayTogetherProps) {
  const { screen, run } = useMiniGolf();
  if (screen === 'tutorial') return <TutorialScreen />;
  if (screen === 'game') return <GameScreen key={run} />;
  if (screen === 'stats') return <StatsScreen />;
  if (screen === 'levels') return <LevelsScreen />;
  return <HomeScreen {...props} />;
}
