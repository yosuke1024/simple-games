import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useHardwareBackExit } from '../../../ui/useHardwareBackExit';
import { useOnUnmount } from '../../../ui/useOnUnmount';
import { recordGameCompleted } from '../../../services/review';
import { sounds } from '../../../services/sound';
import { haptics } from '../../../services/haptics';
import { type KVStore } from '../../../storage/kv';
import { saveRecord } from '../../../storage/repo';
import { start, type Session, cpuTurn, humanTurn, points, type Config } from '../game';
import { saveGame } from '../storage/gamePersistence';
import {
  type Stats,
  type Flags,
  flagsSchema,
  statsSchema,
  type Prefs,
  prefsSchema,
} from '../storage/schemas';

export type Screen = 'home' | 'tutorial' | 'stats' | 'game';
export const CPU_DELAY_MS = 580;
interface ContextValue {
  screen: Screen;
  run: number;
  navigate: (screen: Screen) => void;
  session: Session | null;
  stats: Stats;
  preferred: Config;
  begin: (config: Config) => void;
  resumeGame: () => void;
  startPlaying: () => void;
  commit: (next: Session) => boolean;
  goHome: () => void;
  exitToCollection: () => void;
  setPaused: (paused: boolean) => void;
  active: boolean;
  tutorialCompleted: boolean;
  completeTutorial: () => void;
}
const GameContext = createContext<ContextValue | null>(null);
interface Props {
  initialStats: Stats;
  initialFlags: Flags;
  initialPrefs: Prefs;
  initialSession: Session | null;
  entry?: 'collection' | 'shortcut';
  onExit: () => void;
  kv: KVStore;
  children: ReactNode;
}
export function KoiKoiProvider({
  initialFlags,
  initialStats,
  initialPrefs,
  initialSession,
  entry,
  onExit,
  kv,
  children,
}: Props) {
  const [resumeMode] = useState(
    () => entry === 'shortcut' && initialFlags.tutorialCompleted && initialSession !== null,
  );
  const [preferred, setPreferred] = useState(initialPrefs.config);
  const [session, setSession] = useState(initialSession);
  const mountedSeconds = initialSession?.elapsedSeconds ?? 0;
  const [screen, setScreen] = useState<Screen>(
    resumeMode ? 'game' : initialFlags.tutorialCompleted ? 'home' : 'tutorial',
  );
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [foreground, setForeground] = useState(() => document.visibilityState !== 'hidden');
  const [stats, setStats] = useState(initialStats);
  const [flags, setFlags] = useState(initialFlags);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const elapsedRef = useRef(mountedSeconds);
  const bookedRef = useRef(mountedSeconds);
  const playingRef = useRef(Boolean(resumeMode));
  const active = screen === 'game' && foreground && !paused;
  const playing = active && session?.status === 'playing';

  const put = useCallback((next: Session) => {
    sessionRef.current = next;
    setSession(next);
  }, []);
  const persistStats = useCallback(
    (next: Stats) => {
      statsRef.current = next;
      setStats(next);
      void saveRecord(statsSchema, next, kv);
    },
    [kv],
  );
  const book = useCallback(
    (next: Session) => {
      const seconds = Math.max(0, elapsedRef.current - bookedRef.current);
      bookedRef.current = elapsedRef.current;
      if (!seconds && next.status === 'playing') return;
      const update = {
        ...statsRef.current,
        totalPlaySeconds: statsRef.current.totalPlaySeconds + seconds,
      };
      if (next.status !== 'playing') {
        update[next.status]++;
      }
      persistStats(update);
    },
    [persistStats],
  );
  const syncActiveGame = useCallback(() => {
    if (!playingRef.current) return;
    const current = sessionRef.current;
    if (!current || current.status !== 'playing') return;
    const next = { ...current, elapsedSeconds: elapsedRef.current };
    book(next);
    put(next);
    void saveGame(next, kv);
  }, [book, put, kv]);
  const open = (next: Session) => {
    elapsedRef.current = next.elapsedSeconds;
    bookedRef.current = next.elapsedSeconds;

    playingRef.current = true;
    setPaused(false);
    setRun((r) => r + 1);
    setScreen('game');
  };
  const begin = (config: Config) => {
    syncActiveGame();
    const next = start(config, Math.floor(Math.random() * 0x100000000));
    setPreferred(config);
    void saveRecord(prefsSchema, { schemaVersion: 1, config }, kv);
    put(next);
    open(next);
    void saveGame(next, kv);
  };
  const resumeGame = () => {
    const saved = sessionRef.current;
    if (saved?.status === 'playing') open(saved);
  };
  const startPlaying = () => {
    if (sessionRef.current?.status === 'playing') resumeGame();
    else begin(preferred);
  };

  // Refuse a stale pointer or CPU callback even before React renders the new turn.
  const commit = useCallback(
    (changed: Session) => {
      if (
        (!playing && session?.phase !== 'round') ||
        !playingRef.current ||
        sessionRef.current !== session ||
        changed === session
      )
        return false;
      const next = { ...changed, elapsedSeconds: elapsedRef.current };
      put(next);
      book(next);
      void saveGame(next, kv);
      if (next.status !== 'playing') {
        playingRef.current = false;
        recordGameCompleted();
      }
      // A yaku can come from the hand, a manual choice, or the automatic
      // draw. Signal the accepted change once, never a render or a restore.
      const earned =
        next.taken[0] !== session.taken[0] && points(next.taken[0]) > points(session.taken[0]);
      if (next.status === 'won') {
        sounds.clear();
        void haptics.clear();
      } else if (earned) {
        sounds.clear();
        void haptics.match();
      } else if (next.status !== 'playing') {
        sounds.gameOver();
      } else if (session.phase !== 'round') {
        if (next.taken[0].length > session.taken[0].length) sounds.match();
        else sounds.select();
        if (humanTurn(session)) void haptics.tap();
      }
      return true;
    },
    [session, playing, put, book, kv],
  );
  useEffect(() => {
    if (!playing || !session || humanTurn(session)) return;
    const timer = window.setTimeout(
      () => {
        if (document.hidden || !playingRef.current || sessionRef.current !== session) return;
        const next = cpuTurn(session);
        commit(next);
      },
      session.phase === 'draw' ? 480 : CPU_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [playing, session, commit]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && playingRef.current) elapsedRef.current++;
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    const pause = () => {
      setForeground(false);
      syncActiveGame();
    };
    const resume = () => setForeground(!document.hidden);
    const visible = () => (document.hidden ? pause() : resume());
    document.addEventListener('visibilitychange', visible);
    const handles = Capacitor.isNativePlatform()
      ? [CapacitorApp.addListener('pause', pause), CapacitorApp.addListener('resume', resume)]
      : [];
    return () => {
      document.removeEventListener('visibilitychange', visible);
      for (const h of handles) void h.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, [syncActiveGame]);
  useOnUnmount(syncActiveGame);
  const completeTutorial = () => {
    if (flags.tutorialCompleted) return;
    const next: Flags = { schemaVersion: 1, tutorialCompleted: true };
    setFlags(next);
    void saveRecord(flagsSchema, next, kv);
  };
  const goHome = () => {
    syncActiveGame();
    playingRef.current = false;
    setPaused(false);
    setScreen('home');
  };
  const exitToCollection = () => {
    syncActiveGame();
    playingRef.current = false;
    onExit();
  };
  useHardwareBackExit(() => {
    if (screen === 'home') {
      exitToCollection();
    } else {
      if (screen === 'tutorial') completeTutorial();
      goHome();
    }
  });
  return (
    <GameContext.Provider
      value={{
        screen,
        run,
        session,
        stats,
        preferred,
        navigate: setScreen,
        begin,
        resumeGame,
        startPlaying,
        commit,
        goHome,
        exitToCollection,
        setPaused,
        active,
        tutorialCompleted: flags.tutorialCompleted,
        completeTutorial,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}
export function useKoiKoi() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useKoiKoi requires KoiKoiProvider');
  return value;
}
