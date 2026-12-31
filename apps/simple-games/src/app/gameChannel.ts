/**
 * Which of the registry's titles this build actually offers — the runtime
 * guard behind the browser version's early-release channel
 * (docs/WEB_VERSION.md「先行公開(ベータ)」, issue #194).
 *
 * The registry lists every title the code carries; `GameDefinition.channel`
 * says where each one ships. A title with no channel is released everywhere.
 * A `'web-beta'` title is available on the web and, for selected titles,
 * in the owner's internal build. On a public native release it must
 * be absent from every door a game can be opened through: the home's shelves
 * and sections, the search, the favourites picker, the `?game=` address the
 * browser reads and the home-screen shortcut carries, and the lazy root the
 * shell mounts. An `'in-development'` title is offered nowhere — there is no
 * game behind it yet (WEB_VERSION.md「遊べるものだけを出す」) — so the browser
 * keeps it off the same doors the app keeps a beta title off. A title marked
 * `unavailableOn: 'ios'` is off the same doors in the iOS app only
 * (app/iosWithheldGames.ts; Android and the browser keep it). All of those
 * ask here, and nowhere else, so "not in this build" is one decision rather
 * than six. The Nearby layer may not import the registry, so it asks
 * app/iosWithheldGames.ts directly for its own doors (the supported-games
 * list, discovery and joining, the group history).
 *
 * Platform is decided at runtime. A checked-in internal-release manifest
 * selects the same owner-approved previews on both native platforms.
 * The beta title's code
 * ships in the app bundle too, even when the public app cannot reach it, and an
 * in-development title's chunk is in both bundles the same way. That is also
 * why the guard is `Capacitor.isNativePlatform()` and not a mode check — the
 * same seam every other web/app difference in this product uses
 * (app/webRoute.ts) — and `Capacitor.getPlatform() === 'ios'` for the one
 * title set that differs between the two stores.
 *
 * What is deliberately NOT gated: `storageKeys` and `loadStorageSchemas`.
 * "Reset Local Data" wipes every key the registry knows and a backup restores
 * every record its owner can validate, whichever build made it — a browser
 * backup carrying a beta save must restore on the app without losing that
 * save, so the schemas stay registered on both (src/backup/owners.ts).
 */
import { Capacitor } from '@capacitor/core';
import { INTERNAL_BUILD, PREVIEW_GAMES } from './internalGames';
import { isIosApp } from './iosWithheldGames';
import { GAMES, type GameDefinition, type GameId } from './registry';

/**
 * Whether this build offers the title: released everywhere, beta in the
 * browser and selected internal builds, in development nowhere — and a title withheld from iOS
 * everywhere but the iOS app.
 */
export function isGameAvailable(game: GameDefinition): boolean {
  if (game.channel === 'in-development') return false;
  if (game.unavailableOn === 'ios' && isIosApp()) return false;
  return (
    game.channel !== 'web-beta' ||
    !Capacitor.isNativePlatform() ||
    (INTERNAL_BUILD && PREVIEW_GAMES.includes(game.id))
  );
}

/** The registry, minus the titles this build keeps off its doors. Registry order. */
export function availableGames(): readonly GameDefinition[] {
  return GAMES.filter(isGameAvailable);
}

/** The title an id names — only if this build offers it. */
export function findAvailableGame(id: string): GameDefinition | undefined {
  return GAMES.find((game) => game.id === id && isGameAvailable(game));
}

/** The id check every door uses: a registry id, and one this build offers. */
export const isAvailableGameId = (id: string | null | undefined): id is GameId =>
  typeof id === 'string' && findAvailableGame(id) !== undefined;
