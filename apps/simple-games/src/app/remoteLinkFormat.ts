import { APP_LINK_SCHEME } from '@simple-games/brand';

// Routing constants only. Importing these never loads a transport or starts networking.
export const REMOTE_SIGNAL_ORIGIN = 'https://simple-games-remote-beta.snapmeal.workers.dev';
export const REMOTE_INVITE_PREFIX = `${REMOTE_SIGNAL_ORIGIN}/invite#`;
export const REMOTE_APP_PREFIX = `${APP_LINK_SCHEME}://remote#`;
export function remoteFragment(raw: string): string | null {
  if (raw.length > 18000) return null;
  const prefix = [REMOTE_INVITE_PREFIX, REMOTE_APP_PREFIX].find((candidate) =>
    raw.startsWith(candidate),
  );
  return prefix ? raw.slice(prefix.length) : null;
}
