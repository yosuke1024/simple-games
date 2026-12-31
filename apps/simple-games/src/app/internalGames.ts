/**
 * Early-access games in the owner's internal Android + TestFlight build.
 * The checked-in manifest is also required by the tag/version checker. A
 * public tag requires its removal. No URL, preference or remote flag can
 * opt into this preview. The public web and store catalogues stay unchanged.
 */
export const INTERNAL_BUILD = typeof __SG_INTERNAL_BUILD__ !== 'undefined' && __SG_INTERNAL_BUILD__;

// Keep the leaf independent of the registry so discovery can also close the
// door in a public build. Retire an ID from here when promoting that title.
export const PREVIEW_GAMES: readonly string[] = [
  'mini-golf',
  'shisen-sho',
  'go-9x9',
  'shogi',
  'koi-koi',
];
