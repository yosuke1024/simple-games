import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { initCategoryDisclosure } from '../../app/categoryDisclosure';
import {
  getFavoriteShelf,
  initFavoriteGames,
  subscribeFavoriteShelf,
  toggleFavoriteGame,
} from '../../app/favoriteGames';
import { initRecentGames } from '../../app/recentGames';
import { GAMES } from '../../app/registry';
import { pickBackupFile } from '../../backup/picker';
import type { BackupProblem, PreparedRestore, RestoreOutcome } from '../../backup/restore';
import type { MessageKey } from '../../i18n';
import { initAdRemoval } from '../../monetization/adRemoval';
import { initReview } from '../../services/review';
import { useSettings } from '../../state/SettingsContext';
import { preferencesKVWithReadStatus } from '../../storage/kv';
import { clearLocalData, loadRecordWithStatus } from '../../storage/repo';
import { settingsSchema, STORAGE_KEYS } from '../../storage/schemas';

const problemMessage: Record<BackupProblem, MessageKey> = {
  unreadable: 'backupFileUnreadable',
  newer: 'backupFileNewer',
  damaged: 'backupFileDamaged',
  unavailable: 'backupReadFailed',
};

const restoreMessage: Record<RestoreOutcome, MessageKey> = {
  restored: 'backupRestoreDone',
  failed: 'backupRestoreFailed',
  unverified: 'backupRestoreUnverified',
};

type Operation = 'export' | 'check' | 'restore' | 'reset' | 'store';
type Feedback = { operation: Operation; message: MessageKey; startY: number };
type Job = { operation: Operation; controller: AbortController; opener: HTMLButtonElement };
type Question = { prepared: PreparedRestore; name: string; bytes: number } | 'reset' | null;

interface DataOptions {
  displayVersion: string;
  onResetNearby?: () => Promise<void>;
  onBeforeRestore?: () => Promise<void>;
}

export function useSettingsData({ displayVersion, onResetNearby, onBeforeRestore }: DataOptions) {
  const { replaceSettings } = useSettings();
  const favorites = useSyncExternalStore(subscribeFavoriteShelf, getFavoriteShelf);
  const [revision, setRevision] = useState(0);
  const [question, setQuestion] = useState<Question>(null);
  const [pending, setPending] = useState<Operation | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const job = useRef<Job | null>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const focusOnFinish = useRef<HTMLButtonElement | null>(null);

  // A picker can return to a screen that no longer exists. A confirmed
  // replacement, on the other hand, must finish even after an unmount.
  useEffect(
    () => () => {
      job.current?.controller.abort();
      job.current = null;
    },
    [],
  );

  useLayoutEffect(() => {
    if (pending || question || !focusOnFinish.current) return;
    const opener = focusOnFinish.current;
    focusOnFinish.current = null;
    const active = document.activeElement;
    if (
      active === document.body ||
      !active?.isConnected ||
      active.matches('.settings-screen > .screen-header')
    ) {
      opener.focus({ preventScroll: true });
    }
  }, [pending, question]);

  function cancelRead() {
    const active = job.current;
    if (!active || (active.operation !== 'export' && active.operation !== 'check')) return false;
    job.current = null;
    active.controller.abort();
    setPending(null);
    setFeedback(null);
    focusOnFinish.current = active.opener;
    return true;
  }

  // Enforce one file, store or deletion operation at a time. Only reads
  // can be cancelled. Fast operations need no intermediate announcement.
  async function run(
    operation: Operation,
    opener: HTMLButtonElement,
    work: (signal: AbortSignal) => Promise<MessageKey | null>,
    failure: MessageKey | null,
  ) {
    if (job.current) return;
    const controller = new AbortController();
    const startY = window.scrollY;
    job.current = { operation, controller, opener };
    setPending(operation);
    setFeedback(null);
    const delay = window.setTimeout(() => {
      if (!controller.signal.aborted)
        setFeedback({ operation, message: 'operationPending', startY });
    }, 400);
    controller.signal.addEventListener('abort', () => window.clearTimeout(delay), { once: true });

    let message = failure;
    try {
      // Invoked synchronously so the file picker and store keep the click.
      message = await work(controller.signal);
    } catch {
      // A failed import or platform call is recoverable from this screen.
    } finally {
      window.clearTimeout(delay);
      if (job.current?.controller === controller) {
        job.current = null;
        focusOnFinish.current = opener;
        setPending(null);
        setFeedback(message ? { operation, message, startY } : null);
      }
    }
  }

  // A reset or restore can also replace an open game's *settings* record.
  // Bump its mount key after storage settles, keeping the rest of the form.
  async function refresh(reset: boolean) {
    const [next] = await Promise.all([
      loadRecordWithStatus(settingsSchema, preferencesKVWithReadStatus),
      initRecentGames(),
      initFavoriteGames(),
      initCategoryDisclosure(),
      initAdRemoval(),
      reset ? initReview() : undefined,
    ]);
    replaceSettings(next.value, next.readable);
    setRevision((n) => n + 1);
  }

  function exportBackup(opener: HTMLButtonElement) {
    void run(
      'export',
      opener,
      async (signal) => {
        const [
          { createBackup },
          { backupFileName, serializeBackup },
          { currentPlatform, saveBackupFile },
        ] = await Promise.all([
          import('../../backup/export'),
          import('../../backup/format'),
          import('../../backup/file'),
        ]);
        if (signal.aborted) return null;
        const backup = await createBackup({
          appVersion: displayVersion,
          platform: currentPlatform(),
        });
        if (signal.aborted) return null;
        const name = backupFileName(new Date(backup.createdAt));
        // The OS share sheet or browser download is the only success signal.
        return (await saveBackupFile(name, serializeBackup(backup), signal))
          ? null
          : 'backupExportFailed';
      },
      'backupExportFailed',
    );
  }

  function chooseBackup(opener: HTMLButtonElement) {
    void run(
      'check',
      opener,
      async (signal) => {
        // This must precede any await, even a cached module import.
        const file = await pickBackupFile(signal);
        if (!file || signal.aborted) return null;
        const { readBackupFile } = await import('../../backup/restore');
        if (signal.aborted) return null;
        const read = await readBackupFile(file);
        if (!read.ok) return problemMessage[read.problem];
        if (!signal.aborted) {
          // Echo only the selected file's name and size, never a path or
          // any user identifiers from its contents. Keep them off storage.
          const name =
            file.name
              ?.split(/[/\\]/)
              .pop()
              ?.replace(/[\r\n\u202a-\u202e\u2066-\u2069]/g, '') ?? '';
          setQuestion({ prepared: read.prepared, name, bytes: file.size });
        }
        return null;
      },
      'backupReadFailed',
    );
  }

  function confirm() {
    setQuestion(null);
    if (question === 'reset' && resetButton.current) {
      void run(
        'reset',
        resetButton.current,
        async () => {
          await onResetNearby?.();
          const keys = [
            ...Object.values(STORAGE_KEYS),
            ...GAMES.flatMap((game) => game.storageKeys),
          ];
          try {
            await clearLocalData(keys);
          } finally {
            // Even a partial deletion changes what the settings should show.
            await refresh(true);
          }
          return 'localDataResetDone';
        },
        'localDataResetFailed',
      );
    } else if (question && question !== 'reset' && restoreButton.current) {
      void run(
        'restore',
        restoreButton.current,
        async () => {
          const { applyBackup } = await import('../../backup/restore');
          try {
            await onBeforeRestore?.();
          } catch {
            return 'backupRestoreFailed';
          }
          const outcome = await applyBackup(question.prepared);
          // On a verified rollback keep the values already in memory. A
          // temporary read failure must not make every preference look reset.
          if (outcome === 'failed') await initAdRemoval();
          else await refresh(false);
          return restoreMessage[outcome];
        },
        'backupRestoreUnverified',
      );
    }
  }

  return {
    ...favorites,
    toggleFavorite: toggleFavoriteGame,
    revision,
    question,
    resetButton,
    restoreButton,
    feedback,
    busy: !!pending,
    writing: pending === 'reset' || pending === 'restore',
    canCancel: pending === 'export' || pending === 'check',
    cancelRead,
    askReset: () => setQuestion('reset'),
    dismiss: () => setQuestion(null),
    confirm,
    exportBackup,
    chooseBackup,
    store: (opener: HTMLButtonElement, action: () => Promise<boolean>) =>
      void run(
        'store',
        opener,
        async () => {
          await action();
          return null;
        },
        null,
      ),
  };
}
