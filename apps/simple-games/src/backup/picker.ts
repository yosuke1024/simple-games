/**
 * Opens the document picker and resolves with the chosen file, or null when
 * the player backed out.
 *
 * Must be called straight from the click handler with nothing awaited first:
 * `input.click()` spends the gesture's user activation, and a picker asked for
 * after an await is a picker some browsers refuse to open.
 *
 * A dismissed picker is not reported the same way everywhere — `cancel` is
 * recent, and the WebViews this app supports do not all fire it — so the
 * window regaining focus is watched as well. Without that second path a
 * player who opened the picker and changed their mind would leave this promise
 * pending and the Settings screen busy forever.
 */
export function pickBackupFile(signal?: AbortSignal): Promise<File | null> {
  if (typeof document === 'undefined' || signal?.aborted) return Promise.resolve(null);

  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    // A plain `.json` (backup/format.ts), named both ways because Android's
    // picker filters by MIME type and desktop browsers by extension.
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    document.body.appendChild(input);

    let settled = false;
    let fallback: number | undefined;
    const finish = (file: File | null, blocked = false) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(fallback);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      signal?.removeEventListener('abort', cancel);
      input.remove();
      if (blocked) reject(new Error('File picker unavailable'));
      else resolve(file);
    };

    // `change` can arrive after the window is focused again, so give it a
    // moment before concluding that nothing was picked. Some WebViews
    // return from a file manager with only a visibility change.
    const onFocus = () => {
      window.clearTimeout(fallback);
      if (!document.hidden) fallback = window.setTimeout(chosen, 1000);
    };
    const chosen = () => finish(input.files?.[0] ?? null);
    const cancel = () => finish(null);

    input.addEventListener('change', chosen);
    input.addEventListener('cancel', cancel);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    signal?.addEventListener('abort', cancel, { once: true });

    try {
      input.click();
    } catch {
      finish(null, true);
    }
  });
}
