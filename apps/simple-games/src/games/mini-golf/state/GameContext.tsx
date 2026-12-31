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
import { type KVStore } from '../../../storage/kv';
import { saveRecord } from '../../../storage/repo';
import { start, type Session, dailyLevel, resultValue, type Mode as GameMode } from '../game';
import { saveGame, type SavedGames, todayKey } from '../storage/gamePersistence';
import { type Stats, type Flags, flagsSchema, statsSchema, unlocked } from '../storage/schemas';

import { courses, HOLES, total, nextHole, roundHole } from '../game/round';
export type Screen = 'home' | 'tutorial' | 'stats' | 'game' | 'levels';
const INITIAL_MODE: GameMode = 'level';
interface ContextValue {
  screen: Screen;
  run: number;
  navigate: (screen: Screen) => void;
  session: Session | null;
  stats: Stats;
  sessions: SavedGames;
  begin: (level: number, date?: string | null) => void;
  startRound: (index: number) => void;
  advance: () => void;
  practice: (index: number, hole: number) => void;
  resumeGame: (mode: GameMode) => void;
  startDaily: () => void;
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
  initialSessions: SavedGames;
  latest: keyof SavedGames | null;
  entry?: 'collection' | 'shortcut';
  onExit: () => void;
  kv: KVStore;
  children: ReactNode;
}
export function MiniGolfProvider({
  initialFlags,
  initialStats,
  initialSessions: savedSlots,
  latest,
  entry,
  onExit,
  kv,
  children,
}: Props) {
  const [resumeMode] = useState(() =>
    entry === 'shortcut' && initialFlags.tutorialCompleted ? latest : null,
  );
  const mountedMode = resumeMode ?? INITIAL_MODE;
  const [mode, setMode] = useState<GameMode>(mountedMode);
  const modeRef = useRef(mode);
  // Practice is memory-only and always starts empty on mount.
  const initialSessions: Record<GameMode, Session | null> = { ...savedSlots, practice: null };
  const [sessions, setSessions] = useState(initialSessions);
  const session = sessions[mode];
  const mountedSeconds = initialSessions[mountedMode]?.elapsedSeconds ?? 0;
  const [screen, setScreen] = useState<Screen>(
    resumeMode ? 'game' : initialFlags.tutorialCompleted ? 'home' : 'tutorial',
  );
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [foreground, setForeground] = useState(() => document.visibilityState !== 'hidden');
  const [stats, setStats] = useState(initialStats);
  const [flags, setFlags] = useState(initialFlags);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const statsRef = useRef(stats);
  statsRef.current = stats;
  const elapsedRef = useRef(mountedSeconds);
  const bookedRef = useRef(mountedSeconds);
  const playingRef = useRef(Boolean(resumeMode));
  const active = screen === 'game' && foreground && !paused;
  const playing = active && session?.status === 'playing';

  const put = useCallback((next: Session) => {
    const update = { ...sessionsRef.current, [next.mode]: next };
    sessionsRef.current = update;
    setSessions(update);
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
      if (next.status !== 'playing' && next.mode !== 'practice') {
        update.completed++;
        const value = resultValue(next);
        if (next.dailyDate) {
          const key = next.dailyDate;
          update.daily = { ...update.daily, [key]: Math.min(update.daily[key] ?? Infinity, value) };
        } else if (next.round) {
          const { index, scores } = next.round;
          if (scores.length === HOLES - 1) {
            update.courseBest = {
              ...update.courseBest,
              [index]: Math.min(update.courseBest[index] ?? Infinity, total(scores) + next.strokes),
            };
          }
        } else {
          update.best = {
            ...update.best,
            [next.level]: Math.min(update.best[next.level] ?? Infinity, value),
          };
        }
      }
      persistStats(update);
    },
    [persistStats],
  );
  const syncActiveGame = useCallback(() => {
    if (!playingRef.current) return;
    const current = sessionsRef.current[modeRef.current];
    if (!current || current.status !== 'playing') return;
    const next = { ...current, elapsedSeconds: elapsedRef.current };
    book(next);
    put(next);
    void saveGame(next, kv);
  }, [book, put, kv]);
  const open = (next: Session) => {
    elapsedRef.current = next.elapsedSeconds;
    bookedRef.current = next.elapsedSeconds;
    modeRef.current = next.mode;
    setMode(next.mode);
    playingRef.current = true;
    setPaused(false);
    setRun((r) => r + 1);
    setScreen('game');
  };
  const launch = (next: Session) => {
    syncActiveGame();
    put(next);
    open(next);
    void saveGame(next, kv);
  };
  const begin = (level: number, date: string | null = null) => launch(start(level, date));
  const startRound = (index: number) => {
    if (courses[index] && index <= unlocked(statsRef.current)) launch(roundHole(index));
  };
  const practice = (index: number, hole: number) => {
    const level = courses[index]?.levels[hole];
    if (level && index <= unlocked(statsRef.current)) launch({ ...start(level), mode: 'practice' });
  };
  const advance = () => {
    if (!session) return;
    const next = nextHole(session);
    if (next) launch(next);
  };
  const resumeGame = (slot: GameMode) => {
    const saved = sessionsRef.current[slot];
    if (saved?.status === 'playing' && (!saved.dailyDate || saved.dailyDate === todayKey()))
      open(saved);
  };
  const startDaily = () => {
    const today = todayKey();
    const saved = sessionsRef.current.daily;
    if (saved?.status === 'playing' && saved.dailyDate === today) resumeGame('daily');
    else begin(dailyLevel(today), today);
  };
  const startPlaying = () => {
    const saved = sessionsRef.current.level;
    if (saved?.status === 'playing') resumeGame('level');
    else if (
      sessionsRef.current.daily?.status === 'playing' &&
      sessionsRef.current.daily.dailyDate === todayKey()
    )
      resumeGame('daily');
    else startRound(unlocked(statsRef.current));
  };

  // Refuse a stale pointer or CPU callback even before React renders the new turn.
  const commit = useCallback(
    (changed: Session) => {
      if (
        !playing ||
        !playingRef.current ||
        sessionsRef.current[modeRef.current] !== session ||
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
      return true;
    },
    [session, playing, put, book, kv],
  );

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
    if (session) {
      const next = nextHole(session);
      if (next) put(next);
    }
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
        sessions,
        startDaily,
        navigate: setScreen,
        begin,
        startRound,
        advance,
        practice,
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
export function useMiniGolf() {
  const value = useContext(GameContext);
  if (!value) throw new Error('useMiniGolf requires MiniGolfProvider');
  return value;
}
