/**
 * Settings context: loads persisted settings, applies side effects
 * (theme, language, sound, vibration, reduced motion), persists changes.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  resolveLocale,
  translate,
  type Locale,
  type MessageKey,
  type TranslateVars,
} from '../i18n';
import { setVibrationEnabled } from '../services/haptics';
import { setSoundEnabled } from '../services/sound';
import { checkedRecord, savePreference } from '../storage/repo';
import { settingsSchema, type Settings } from '../storage/schemas';

type Change = Partial<Omit<Settings, 'schemaVersion'>>;
type Failure = 'read' | 'save';

export interface SettingsContextValue {
  settings: Settings;
  updateSettings: (partial: Change) => void;
  replaceSettings: (settings: Settings, readable?: boolean) => void;
  retrySettingsLoad?: () => void;
  retrySettingsSave?: () => void;
  locale: Locale;
  t: (key: MessageKey, vars?: TranslateVars) => string;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function watchDeviceLanguage(refresh: () => void) {
  window.addEventListener('languagechange', refresh);
  return () => window.removeEventListener('languagechange', refresh);
}

function applyTheme(theme: Settings['theme']) {
  if (typeof document === 'undefined') return;
  const media = theme === 'system' ? window.matchMedia?.('(prefers-color-scheme: dark)') : null;
  const sync = () => {
    const current = theme === 'system' ? (media?.matches ? 'dark' : 'light') : theme;
    document.documentElement.dataset.theme = current;
    // The two tags follow the OS before boot. After boot, the address bar
    // should also follow an explicit choice made in the app.
    for (const tag of document.querySelectorAll<HTMLMetaElement>('meta[data-sg-theme]')) {
      tag.media = tag.dataset.sgTheme === current ? 'all' : 'not all';
    }
  };
  sync();
  media?.addEventListener('change', sync);
  return () => media?.removeEventListener('change', sync);
}

function applyDocumentEffects(reducedMotion: boolean, locale: Locale): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
  root.lang = locale;
  // The site menu can arrive after a language change and set <html lang>
  // to its own language. Keep the application's language on its own tree.
  const app = document.getElementById('root');
  if (app) app.lang = locale;
}

export function SettingsProvider({
  initialSettings,
  initialReadable = true,
  children,
}: {
  initialSettings: Settings;
  initialReadable?: boolean;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const settingsRef = useRef(settings);
  const [failure, setFailure] = useState<Failure | null>(initialReadable ? null : 'read');
  const pending = useRef<Change | null>(initialReadable ? null : {});
  const saving = useRef<Settings | null>(null);
  const currentLocale = () => resolveLocale(settings.language);
  const locale = useSyncExternalStore(watchDeviceLanguage, currentLocale, currentLocale);

  // Commit visual preferences before painting the first interactive frame.
  useLayoutEffect(() => applyTheme(settings.theme), [settings.theme]);
  useLayoutEffect(
    () => applyDocumentEffects(settings.reducedMotion, locale),
    [settings.reducedMotion, locale],
  );

  useEffect(() => {
    setSoundEnabled(settings.sound);
    setVibrationEnabled(settings.vibration);
  }, [settings.sound, settings.vibration]);

  // Side effects stay outside the setState updater (StrictMode calls
  // updaters twice in dev, which would double-save and double-track).
  // A single interaction can enqueue several changes before React paints.
  // The next one must use the most recent choice, including a restore.
  const replaceSettings = useCallback((next: Settings, readable = true) => {
    settingsRef.current = next;
    pending.current = readable ? null : {};
    saving.current = null;
    setFailure(readable ? null : 'read');
    setSettings(next);
  }, []);

  const persist = useCallback(() => {
    const value = settingsRef.current;
    if (saving.current === value) return;
    saving.current = value;
    const changes = pending.current;
    // A retry before the first edit is strictly read-only. After an edit
    // recover earlier settings, applying just the explicit choices on top.
    const readOnly = changes && Object.keys(changes).length === 0;
    const result = readOnly
      ? checkedRecord(settingsSchema, null).catch(() => null)
      : savePreference(
          settingsSchema,
          value,
          changes ? (stored) => ({ ...stored, ...changes }) : undefined,
        );

    void result.then((saved) => {
      if (value !== settingsRef.current || saving.current !== value) return;
      saving.current = null;
      if (!saved) setFailure(readOnly ? 'read' : 'save');
      else if (changes) replaceSettings(saved);
      else setFailure(null);
    });
  }, [replaceSettings]);

  const updateSettings = useCallback(
    (partial: Change) => {
      const next = { ...settingsRef.current, ...partial };
      if (pending.current) pending.current = { ...pending.current, ...partial };
      settingsRef.current = next;
      setSettings(next);
      setFailure(null);
      persist();
    },
    [persist],
  );

  const t = useCallback(
    (key: MessageKey, vars?: TranslateVars) => translate(locale, key, vars),
    [locale],
  );

  const value = useMemo(
    () => ({
      settings,
      updateSettings,
      replaceSettings,
      retrySettingsLoad: failure === 'read' ? persist : undefined,
      retrySettingsSave: failure === 'save' ? persist : undefined,
      locale,
      t,
    }),
    [settings, updateSettings, replaceSettings, failure, persist, locale, t],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error('useSettings must be used inside SettingsProvider');
  return value;
}
