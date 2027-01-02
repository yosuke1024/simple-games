/**
 * Simple Games by PixApps — brand constants.
 *
 * Simple Games is a label (series name) owned by PixApps, not a separate company.
 * Keep this package tiny: names, shared URLs, and the palette only.
 * Game-specific concepts must not leak into this package.
 *
 * Marketing copy does not belong here. On-screen wording lives in the locale
 * catalogs, where the `Messages` type forces every shipped language to carry it;
 * store and screenshot copy lives in docs/BRAND.md. A hard-coded English and
 * Japanese pair could serve neither: it covers two languages, not the catalog,
 * and because nothing imports it, it drifts out of step with the wording rules
 * in docs/BRAND.md without anything failing.
 */

export const SERIES_NAME = 'Simple Games';
/**
 * The publisher. Its name is the one tappable thing in the brand footer
 * (apps/simple-games/src/ui/components/BrandFooter.tsx): it opens the PixApps
 * site's top page in the system browser — the way from an installed app to the
 * rest of what PixApps makes. The trailing slash is the canonical form of the
 * origin.
 */
export const PUBLISHER_NAME = 'PixApps';
export const PUBLISHER_URL = 'https://pixapps.ai/';
export const SERIES_BY_LINE = `by ${PUBLISHER_NAME}`;
export const SERIES_ATTRIBUTION = 'A Simple Game by PixApps';
export const SERIES_CREDIT = 'Simple Games by PixApps';

/**
 * The public repository — part of the product, not just of development:
 * "Honest by design" means every brand promise is verifiable here.
 * The About screen links straight to it.
 */
export const COMMUNITY_URL = 'https://www.reddit.com/r/SimpleGamesApp/';
export const SOURCE_REPO_URL = 'https://github.com/yosuke1024/simple-games';

/**
 * Per-game landing pages (static, on the PixApps site). The app keeps only
 * Quick Rules; long-form rules, examples and FAQs live at
 * `${LANDING_BASE_URL}/games/<game-id>/<locale>/` behind a "Learn More" link.
 */
export const LANDING_BASE_URL = 'https://pixapps.ai/simple-games';

/**
 * The browser version itself (docs/WEB_VERSION.md): one static page, with the
 * game to open carried in `?game=<id>` (issue #83, `app/webRoute.ts`).
 *
 * A shared URL rather than an app-local one because it is the address the
 * browser and launcher shortcuts use; the landing site links here from guides.
 * Result sharing uses SHARE_BASE_URL instead. The trailing
 * slash is part of it: the page is served from a directory, and dropping it
 * costs a redirect on every shared link.
 */
export const WEB_PLAY_URL = `${LANDING_BASE_URL}/play/`;

/** Shared HTTPS links open the native game, or its install landing page. */
export const SHARE_BASE_URL = `${LANDING_BASE_URL}/share/`;

/** Explicit "Open in app" fallback; never used for automatic redirects. */
export const APP_LINK_SCHEME = 'com.pixapps.simplegames';

/**
 * The privacy policy and terms of use. These pages are the SINGLE SOURCE for
 * both documents (2026-08-02): the app links to them instead of carrying its
 * own copy.
 *
 * The copy it used to carry was five bundled sentences in fourteen languages,
 * which meant the same facts lived in three places and had to be kept in step
 * by hand — and twelve of those languages were machine translations of exactly
 * the wording docs/I18N_POLICY.md names as "a mistranslation here hands out a
 * promise we cannot keep". One page, reviewed once, beats fourteen copies
 * nobody has read.
 *
 * The cost is real and deliberate: these need a connection. Offline they do
 * nothing, like the GitHub links beside them. What a player can still read
 * offline is the part that affects them directly — what deleting their data
 * removes, and that one banner and one optional purchase exist — because
 * those strings are needed by the Settings screen anyway.
 */
export const PRIVACY_URL = `${LANDING_BASE_URL}/privacy`;
export const TERMS_URL = `${LANDING_BASE_URL}/terms`;

/**
 * Where the in-app "not really" feedback path opens a mail draft. Also the
 * public support address on the store listing and in the privacy policy, so
 * every road leads to the same inbox — which is why this value is not free to
 * drift: Play Console and `docs/PRIVACY_POLICY.md` carry it too
 * (`docs/RELEASE_CHECKLIST.md` §5.5).
 */
export const SUPPORT_EMAIL = 'suzuki.yosuke@pixapps.ai';

/**
 * The collection's Play Store listing — the fallback review destination when
 * the native in-app review card cannot be shown on Android.
 *
 * Also carried by the landing page (sibling `pixapps-landing`,
 * public/simple-games/index.html and public/index.html), which keeps its own
 * copy by hand; `tests/ui.test.js` over there pins the same string, so a
 * change here is a change in two repositories.
 */
export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.pixapps.simplegames';

/**
 * The App Store listing — the same fallback on iOS, where opening Google Play
 * would send the player to a store their device cannot install from.
 *
 * Deliberately the storefront-less short form: the app ships fourteen UI
 * languages, so Apple should route each visitor to their own storefront
 * rather than pinning everyone to `/jp/`. The landing page carries this same
 * string by hand, as above.
 */
export const APP_STORE_URL = 'https://apps.apple.com/app/id6802321137';

/**
 * PixApps' other apps: the rows at the very end of the collection home
 * (issue #276, apps/simple-games/src/ui/components/MoreFromPixApps.tsx;
 * docs/PRODUCT_PRINCIPLES.md「PixApps の自社アプリの一覧は広告ではない」).
 * Names and addresses only. What each app is for is on-screen wording and
 * lives in the locale catalogs, like every other sentence (see the header).
 *
 * The store addresses are the ones the apps' own pages publish (sibling
 * `pixapps-landing`, public/index.html), with the App Store links in the
 * storefront-less form for the same reason as APP_STORE_URL above. On
 * 2026-10-29 every one of them resolved, and each listing named the same
 * developer as Simple Games' own. The landing page is for a browser that
 * cannot be told apart (a desktop), which has no store to install from.
 *
 * PixTale joined on 2026-11-25 by the owner's decision, once its 2.0.3 was
 * live in both stores. Its three addresses resolved that day, and both
 * listings named the same developer.
 */
export interface PixAppsApp {
  readonly name: string;
  readonly playStoreUrl: string;
  readonly appStoreUrl: string;
  readonly landingUrl: string;
}

export const PIXMEAL: PixAppsApp = {
  name: 'PixMeal',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.miumiu.mealdiary',
  appStoreUrl: 'https://apps.apple.com/app/id6766399104',
  landingUrl: 'https://pixapps.ai/pixmeal/',
};

export const PIXWORK: PixAppsApp = {
  name: 'PixWork',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.pixapps.pixwork',
  appStoreUrl: 'https://apps.apple.com/app/id6779703689',
  landingUrl: 'https://pixapps.ai/pixwork/',
};

export const PIXTALE: PixAppsApp = {
  name: 'PixTale',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.pixapps.pixtale',
  appStoreUrl: 'https://apps.apple.com/app/id6778444069',
  landingUrl: 'https://pixapps.ai/pixtale/',
};

/**
 * The series base: a warm, paper-like surface that stays readable for a long
 * sitting and calm in a dark cabin. Every Simple Games title shares these —
 * they are what makes two different games look like the same series.
 */
export const seriesColors = {
  /** Page background. */
  paper: '#f3f0e9',
  /** Raised surfaces: tiles, cards, rows. */
  surface: '#fffdf8',
  /** Recessed surfaces: a cleared cell. */
  surfaceRecessed: '#e8e4d9',
  /** Hairlines and borders. */
  line: '#ddd7ca',
  /** Primary text. */
  ink: '#232a33',
  /** Secondary text. */
  inkSoft: '#5c6772',

  paperDark: '#14171c',
  surfaceDark: '#212730',
  surfaceRecessedDark: '#1a1f26',
  lineDark: '#333b47',
  inkDark: '#e9e6df',
  inkSoftDark: '#8b95a3',

  /** Gentle warning (game over, destructive confirm). Never alarm-red. */
  warn: '#c2603f',
  warnSoft: '#f6e4db',
  warnDark: '#d9805f',
  warnSoftDark: '#3a2a22',
} as const;

/**
 * One accent per title — the only colour that changes between games. Keeping
 * the base fixed and swapping just this is what lets a new title read as
 * "another Simple Game" at a glance. Add the next game's entry here when it
 * exists; do not invent accents for games that do not.
 */
export const titleAccents = {
  /** Number Match — indigo: quiet in a dark cabin, uncommon among puzzle apps. */
  numberMatch: {
    light: '#3f5b8f',
    /** Text/icons drawn on top of `light`. */
    onLight: '#ffffff',
    /** Tinted surface in the light theme. */
    softLight: '#e2e8f3',
    dark: '#7d9ccf',
    onDark: '#12161c',
    softDark: '#243043',
  },
  /**
   * Sudoku — muted teal. Far enough from the indigo to tell the two games
   * apart at a glance, and still cool and low-saturation so a full grid of
   * accent-coloured entries stays restful to read.
   */
  sudoku: {
    light: '#2f6f62',
    onLight: '#ffffff',
    softLight: '#dcebe6',
    dark: '#6fb3a3',
    onDark: '#101815',
    softDark: '#1e3b34',
  },
  /**
   * Minesweeper — slate blue. The board carries its own colour scale for the
   * numbers, so the chrome stays close to the series ink and lets those
   * numbers be the only thing on screen competing for attention.
   */
  minesweeper: {
    light: '#4a5a72',
    onLight: '#ffffff',
    softLight: '#e3e7ee',
    dark: '#93a4bd',
    onDark: '#12151b',
    softDark: '#262d3a',
  },
  /**
   * Nonogram — muted plum. The board itself is drawn in ink on paper (painted
   * cells carry no accent), so the accent lives in the chrome, the hints and
   * the selection — a quiet violet reads as a marker pen beside the ink, and
   * sits apart from every other title on the collection list.
   */
  nonogram: {
    light: '#6d5192',
    onLight: '#ffffff',
    softLight: '#eae4f2',
    dark: '#a893cf',
    onDark: '#161020',
    softDark: '#2e2740',
  },
  /**
   * Sliding Puzzle — warm clay. The board is a solid field of tiles, so the
   * accent covers more area here than in any other title; a warm, muted tone
   * carries that much surface without shouting.
   */
  slidingPuzzle: {
    light: '#9c5b3c',
    onLight: '#ffffff',
    softLight: '#f2e2d8',
    dark: '#d1926f',
    onDark: '#1a120e',
    softDark: '#3a2820',
  },
  /**
   * Memory Match — dusty rose. The card faces carry their own fifteen-colour
   * symbol palette, so the chrome keeps to one warm, muted hue that none of
   * the symbols use — the accent marks the game, never a card.
   */
  memoryMatch: {
    light: '#9e5468',
    onLight: '#ffffff',
    softLight: '#f2e0e7',
    dark: '#cf8fa4',
    onDark: '#1a1116',
    softDark: '#3a2530',
  },
  /**
   * Water Sort — muted aqua. The tubes carry the game's own nine-colour
   * water palette, so — like Minesweeper — the chrome stays out of the
   * board's way; a watery blue-green marks the game without joining the
   * palette it referees.
   */
  waterSort: {
    light: '#33708c',
    onLight: '#ffffff',
    softLight: '#dfeaf0',
    dark: '#7fb4c9',
    onDark: '#0f171c',
    softDark: '#21333d',
  },
  /**
   * Solitaire — muted felt green. The one color a card table already owns;
   * kept far from the card red so selection and hearts never blur, and
   * desaturated so a full tableau of white cards stays the bright thing on
   * screen.
   */
  solitaire: {
    light: '#557a48',
    onLight: '#ffffff',
    softLight: '#e3ecdf',
    dark: '#97bd8a',
    onDark: '#121810',
    softDark: '#273a22',
  },
  /**
   * Brick Breaker — ochre. The bricks themselves are drawn in the accent, so
   * it has to carry a full wall without shouting; a muted brick-yellow is the
   * one warm slot the series still had open, a clear step yellower than
   * Sliding Puzzle's clay.
   */
  brickBreaker: {
    light: '#8a6a2b',
    onLight: '#ffffff',
    softLight: '#f0e8d3',
    dark: '#c9a765',
    onDark: '#191308',
    softDark: '#3a3018',
  },
  /**
   * Sky Fighter — dusk blue. The enemy craft are drawn in the accent (the
   * player flies in ink), so the sky's color is the *other* side's color: a
   * violet-leaning evening blue, kept between Number Match's navy and
   * Nonogram's plum without touching either, and away from Water Sort's aqua.
   */
  skyFighter: {
    light: '#5d5aa8',
    onLight: '#ffffff',
    softLight: '#e7e6f4',
    dark: '#9d9be0',
    onDark: '#131226',
    softDark: '#2b2a4a',
  },
  /**
   * 2048 — jade. The board is a full field of tiles drawn in tints of the
   * accent, so it covers more area than in any other title and has to stay
   * calm at every value. Green also settles the one question this title
   * raises: the original 2048 is a warm sand palette, and the series does not
   * imitate another game's look (docs/BRAND.md). It sits between Solitaire's
   * felt green and Sudoku's teal, greener and lighter than either.
   */
  game2048: {
    light: '#2b7d59',
    onLight: '#ffffff',
    softLight: '#dcece4',
    dark: '#79c39c',
    onDark: '#0f1a15',
    softDark: '#1e3a2d',
  },
  /**
   * Block Puzzle — orchid. Placed blocks are drawn in the accent and stay on
   * the board for the whole game, so this is the second-largest accent area in
   * the collection; a muted magenta carries it without shouting. It takes the
   * one hue gap left between Nonogram's plum and Memory Match's rose.
   */
  blockPuzzle: {
    light: '#8b4f80',
    onLight: '#ffffff',
    softLight: '#f0e2ee',
    dark: '#c795bd',
    onDark: '#1c1019',
    softDark: '#3a2a38',
  },
  /**
   * Bunny Hop — meadow. The bushes, fences and birds are drawn in the accent
   * while the rabbit and the ground are ink, so the accent is what the player
   * reads as "in the way"; a grass green keeps that legible against both
   * papers without turning the meadow into a warning sign. It takes the
   * yellow-green gap between Solitaire's felt green and Brick Breaker's ochre
   * — the two neighbours it must not be mistaken for on the collection home.
   */
  bunnyHop: {
    light: '#6e7a34',
    onLight: '#ffffff',
    softLight: '#e8ecd6',
    dark: '#b6c274',
    onDark: '#171a0d',
    softDark: '#343a1c',
  },
  /**
   * Reversi — violet. The board is felt and black-and-white discs (all of it
   * game content), so the accent lives in the chrome alone; even the mark on
   * the last disc played is drawn in the other disc's colour, because a
   * single accent cannot be legible on black and white at once.
   *
   * It was moss until Bunny Hop landed with a meadow green one shade away
   * (#6e7a34 against #6d7a3a) — two titles that would have been the same
   * colour on the collection home. Violet is the widest gap the series has
   * left, between Nonogram's plum and Block Puzzle's orchid, and it is the
   * more saturated and bluer of the three; with fifteen titles the palette
   * holds families rather than fifteen separate hues, and this one says so
   * plainly rather than pretending otherwise.
   */
  reversi: {
    light: '#7f4a9c',
    onLight: '#ffffff',
    softLight: '#ece2f4',
    dark: '#c48ad6',
    onDark: '#1b1020',
    softDark: '#33253f',
  },
  /**
   * Connect Four — muted red. Here the accent *is* the player's disc, so it
   * has to hold its own against the opponent's fixed teal at arm's length:
   * red against blue-green is the one high-contrast pair that survives the
   * common colour-vision deficiencies, and the winning line is ringed as
   * well as coloured so the ending never rests on hue alone. Red was the
   * last hue family the series had not used — Sliding Puzzle's clay is
   * orange and Memory Match's rose is pink, and this sits squarely between
   * them. It is desaturated well past the warning colour (`warn`), which no
   * game may be mistaken for.
   */
  connectFour: {
    light: '#a8433d',
    onLight: '#ffffff',
    softLight: '#f5e0dd',
    dark: '#dd8f89',
    onDark: '#1e100e',
    softDark: '#3f2320',
  },
  /**
   * Spider Solitaire — a deeper, truer green than Solitaire's felt. Both are
   * card tables, so both belong in the green a card table has always been; the
   * pair reads as two games of one family without blurring, because this one is
   * greener and colder (dE 22 apart, where the closest pair already shipped is
   * dE 11). Green also keeps the accent away from the card red: this title
   * shows more face-down cards than any other, and their backs are drawn in
   * `--accent-ring-soft` — a warm accent would make a back and a heart answer
   * to the same glance.
   */
  spiderSolitaire: {
    light: '#31802f',
    onLight: '#ffffff',
    softLight: '#dff5de',
    dark: '#7fcc7d',
    onDark: '#0c1a0c',
    softDark: '#183a17',
  },
  /**
   * FreeCell — deep indigo. This was violet until Reversi shipped and took
   * that gap for the same reason this title wanted it; measured against the
   * merged palette the two were dE 10.6 apart in light and dE 2.3 in dark,
   * which is not two colours. Indigo is the slot left: dE 23 from Nonogram's
   * plum and from Sky Fighter's dusk blue, which it separates from by being
   * far darker and more saturated rather than by hue.
   *
   * It is the darkest accent in the series, and that suits the one solitaire
   * where nothing is hidden — every card face up from the deal, the whole
   * problem visible at once. It also sits directly under Solitaire on the
   * collection home, so it takes a hue far from felt green rather than
   * becoming a third card-table colour.
   */
  freecell: {
    light: '#25256a',
    onLight: '#ffffff',
    softLight: '#e0e0f2',
    dark: '#6e6ecf',
    onDark: '#060614',
    softDark: '#1e1e42',
  },
  /**
   * Quick Math — mustard. The board is an equation in ink with one accent
   * blank, so the accent covers almost nothing here and can afford to be the
   * saturated one: it marks the slot being filled in and nothing else. Yellow
   * is the pencil-and-workbook colour, and it takes the gap between Brick
   * Breaker's ochre and Bunny Hop's meadow — the two it must not be mistaken
   * for on the collection home. It is darker and purer than either, which is
   * what separates three neighbours fifteen degrees apart.
   */
  quickMath: {
    light: '#776e18',
    onLight: '#ffffff',
    softLight: '#eeead0',
    dark: '#c4ba6b',
    onDark: '#191807',
    softDark: '#39351a',
  },
  /**
   * Schulte Table — petrol. The grid is deliberately colourless (a coloured
   * cell would be doing the searching, docs/SCHULTE_TABLE_RULES.md §1), so the
   * accent lives on the one number above the board that says what to look for.
   * It sits between Sudoku's muted teal and Water Sort's aqua and is far more
   * saturated than both, which is how three titles share a hue family without
   * sharing a colour — the same trick Minesweeper's slate and Number Match's
   * indigo already play three degrees apart.
   */
  schulteTable: {
    light: '#18787b',
    onLight: '#ffffff',
    softLight: '#dbecec',
    dark: '#6cbcc1',
    onDark: '#0d1a1b',
    softDark: '#1d3739',
  },
  /**
   * Number Recall — deep emerald. Tiles are told apart by their face rather
   * than by hue (a colour-coded face-down tile would hand a different game to a
   * player with a colour vision deficiency), so the accent marks the number
   * wanted next and the ring around a missed tile.
   *
   * It took the gap between Solitaire's felt green and 2048's jade — and then
   * Spider Solitaire landed in the same gap while this branch was open,
   * `#31802f` / `#7fcc7d`. Against the first choice (`#2f7a3e` / `#76c37f`)
   * that measured ΔE 11.0 light and 6.2 dark, and 6.2 would have been the
   * closest pair in the whole collection (the existing closest is 7.9). So the
   * green went deeper and more saturated: Spider is now 14.5 / 15.1 away, and
   * the nearest colour of any title is 2048 at 14.4 light / 12.4 dark. The
   * wheel is full either way — the next title differentiates by lightness and
   * saturation, not by hue (docs/BRAND.md「アクセントを選ぶ手順」).
   */
  numberRecall: {
    light: '#1d6b33',
    onLight: '#ffffff',
    softLight: '#dcefe2',
    dark: '#92dfa8',
    onDark: '#0b1a10',
    softDark: '#1c3a27',
  },
  /**
   * Checkers — walnut. The accent *is* the player's twelve pieces, so this is
   * one of the largest accent areas in the collection, and a wooden draughts
   * set is what the colour should say before anything else; the opponent takes
   * the game's own slate, which is the pair that survives a colour vision
   * deficiency (games/checkers/ui/checkers.css).
   *
   * Measured against all twenty shipped titles it is ΔE 26.8 from Sliding
   * Puzzle's clay in light and ΔE 15.8 from Brick Breaker's ochre in dark —
   * comfortably past the floor, which is the closest pair already shipped
   * (10.9 light, 7.9 dark). The warm quarter of the wheel holds four titles
   * within thirty degrees, so what separates this one is not hue but value:
   * at L27% it is the darkest and least saturated of the five, where Brick
   * Breaker's ochre and Quick Math's mustard are light and pure
   * (docs/BRAND.md「アクセントを選ぶ手順」).
   */
  checkers: {
    light: '#5a4632',
    onLight: '#ffffff',
    softLight: '#ede6de',
    dark: '#cbb08a',
    onDark: '#161310',
    softDark: '#36302b',
  },
  /**
   * Gomoku — peony. The board is black and white stones on a wood field, all
   * of it game content, so the accent lives in the chrome alone (Reversi's
   * arrangement) and can afford to be the saturated one: it never has to sit
   * behind a stone.
   *
   * The magenta band between Reversi's violet, Block Puzzle's orchid and
   * Memory Match's rose is the widest gap the wheel has left at twenty-one
   * titles, and this takes it by being deeper and far more saturated than any
   * of the three: ΔE 22.2 from Block Puzzle in light, 16.2 in dark, against
   * floors of 10.9 and 7.9. It is a magenta rather than a pink on purpose —
   * Memory Match already holds the muted rose, and two quiet pinks would be
   * one colour on the collection home.
   */
  gomoku: {
    light: '#a32d76',
    onLight: '#ffffff',
    softLight: '#f3d8e9',
    dark: '#e086bb',
    onDark: '#190d15',
    softDark: '#3c2533',
  },
  /**
   * Hearts — steel blue. The one title whose name names the colour it cannot
   * have. Its board is a felt table covered in red hearts and diamonds, and
   * the series red is Connect Four's, which measures ΔE 3.1 from the card red
   * all three solitaires draw (#b0483f) — the same colour, not a neighbour of
   * it. A third card-table green is closed too; FreeCell refused that slot for
   * the same reason. Blue is what the wheel had left, and it suits the work
   * the accent does here: it marks which cards may legally be played, so it
   * sits on white card faces among red and black pips and must be neither
   * (ΔE 86.9 from the card red, 58.4 from the black of Q♠).
   *
   * Four blues already ship, so this one separates by saturation rather than by
   * hue — the move docs/BRAND.md prescribes once the wheel is full. At S67% it
   * is the most saturated blue by a wide margin (Minesweeper's slate is 21%,
   * Number Match's indigo 39%, Water Sort's aqua 47%) and sits level with the
   * two most saturated colours the series has, Schulte Table's petrol and Quick
   * Math's mustard. Measured against all twenty-two: ΔE 15.5 from Sky Fighter in
   * light, 12.2 from Water Sort in dark, against floors of 10.9 and 7.9
   * (docs/BRAND.md「アクセントを選ぶ手順」).
   */
  hearts: {
    light: '#2763c4',
    onLight: '#ffffff',
    softLight: '#dce3ef',
    dark: '#96bde4',
    onDark: '#0e141b',
    softDark: '#23303e',
  },
  /**
   * Gin Rummy — deep violet. The accent is chrome alone here (the deadwood
   * count and the knock button; the cards themselves are game content), which
   * is the arrangement that can afford to be the saturated one — Gomoku's
   * reasoning. Like Hearts it may not be red, because the ♢ on its own cards
   * is, and it may not be a card-table green.
   *
   * It shares Reversi's hue, 282° against 285°, and separates the way the
   * series separates colours now: by depth and saturation rather than by hue.
   * L38% S56% against Reversi's L45% S36% is ΔE 16.7 in light and 27.9 in dark
   * (floors 10.9 / 7.9), and the two are never adjacent — Reversi is on the
   * board shelf, this is the last tile of the cards shelf, directly under
   * FreeCell's indigo at ΔE 30.8 light / 28.8 dark.
   */
  ginRummy: {
    light: '#772b97',
    onLight: '#ffffff',
    softLight: '#e9dcef',
    dark: '#b35dd5',
    onDark: '#170e1b',
    softDark: '#36233e',
  },
  /**
   * Takuzu — wine. The board is a field of noughts and ones drawn in ink on two
   * quiet ground tints of its own, so the accent stays in the chrome and on the
   * selected cell: a small area, which is why it can be a mid-tone rather than
   * the near-black a large one would need.
   *
   * At twenty-two titles no hue is free — a sweep in 1° steps found an existing
   * accent within 30° of every band — so this is separated by depth and
   * saturation inside the magenta quarter, sitting below Gomoku's peony and
   * beside Block Puzzle's orchid without being either: ΔE 14.6 from Block
   * Puzzle in light and 9.8 from Gomoku in dark, against floors of 10.9 and
   * 7.9. It is also the tile that shares the logic shelf with Nonogram's plum,
   * where the grid puts them one row apart; that pair measures 29.4 light and
   * 25.5 dark, so the two read as different colours where it matters most.
   *
   * Re-measured when Hearts and Gin Rummy merged: 55.6 / 44.0 from Hearts and
   * 39.4 / 44.9 from Gin Rummy, so the magenta quarter still holds it.
   */
  takuzu: {
    light: '#88355e',
    onLight: '#ffffff',
    softLight: '#f1dce6',
    dark: '#cb7ea4',
    onDark: '#1c0c14',
    softDark: '#3d202e',
  },
  /**
   * Futoshiki — pine. The board is digits and inequality signs in ink, with the
   * accent on the selected cell, its row and column, and the digit pad, so like
   * Sudoku's teal this is a colour a whole grid of entries has to stay restful
   * under — which is why it is deep and only moderately saturated rather than
   * the brighter green the gap could have taken.
   *
   * The green quarter is the collection's most crowded (Solitaire, Spider,
   * Number Recall, 2048, Bunny Hop), and at twenty-three titles no hue is free
   * at all — a 1 degree sweep finds a neighbour within 30 degrees everywhere.
   * This separates on depth: ΔE 12.6 from Number Recall in light and 9.4 in
   * dark, against floors of 10.9 and 7.9. Chosen at the same time as Takuzu's
   * wine and Kakuro's tobacco, since the three share the logic shelf and
   * deciding adjacent tiles one at a time spends the next one's options.
   *
   * Re-measured when Hearts and Gin Rummy merged: nothing either of them took
   * comes near the green quarter (85.1 light is the closest of the four).
   */
  futoshiki: {
    light: '#29603a',
    onLight: '#ffffff',
    softLight: '#ddf0e3',
    dark: '#74c88d',
    onDark: '#0c1c11',
    softDark: '#203d29',
  },
  /**
   * Kakuro — tobacco. A newspaper pencil puzzle, and the colour says so: the
   * board is sums in ink on paper, with the accent on the selected white cell
   * and the two runs it belongs to, so a warm brown reads as the pencil rather
   * than as a second kind of clue.
   *
   * The warm quarter is where Checkers found there was no hue left at twenty
   * titles, and there is still none at twenty-four; this separates on depth
   * and saturation between Sliding Puzzle's clay and Checkers' walnut — ΔE
   * 12.6 from the clay in light and 9.2 in dark, against floors of 10.9 and
   * 7.9. Chosen together with Takuzu's wine and Futoshiki's pine, since the
   * three share the logic shelf.
   *
   * Re-measured when Hearts and Gin Rummy merged: both are cool hues, so the
   * warm quarter is untouched (49.9 dark is the closest of the four).
   */
  kakuro: {
    light: '#794e2f',
    onLight: '#ffffff',
    softLight: '#f1e5dc',
    dark: '#cb9e7e',
    onDark: '#1c130c',
    softDark: '#3d2c20',
  },
  /**
   * Mahjong Solitaire — deep blue-violet. The board is a field of paper
   * tiles whose faces carry the set's own red and green (game content, like
   * the cards), and the accent sits ON those faces as the selection and hint
   * rings — which is why red and green were excluded before measuring, and
   * the tiles themselves stay paper in both themes.
   *
   * Chosen in the three-title selection of docs/plans/2026-08-08-mahjong-
   * bubble-ludo.md Phase 1 (with Bubble Pop's oxblood and Ludo's magenta,
   * since the three ship together and mutual distance is part of the floor):
   * candidates were clamped to the shipped palette's median band (|S−44| ≤
   * 10, |L−37| ≤ 7) and the weakest margin over every floor maximized,
   * rather than maximizing raw distance — the unconstrained winners were
   * primaries that read as another product. Re-measured at registration
   * against everything in main (27 accents + --warn + the two reserved
   * parallels), per BRAND.md step 5: closest light is Gin Rummy at ΔE 19.1,
   * closest dark Sky Fighter at 13.9, against floors of 10.9 / 7.9 with the
   * 1.15 margin required; home neighbours (2048 right, Block Puzzle below)
   * are 40.0+ light / 28.3+ dark against their 15 / 11 floor. White ink
   * 10.17; the dark value clears the dark paper at 4.52 — above FreeCell's
   * shipped 4.10, and depth was chosen over brightness on purpose: at L65%
   * this would sit ΔE 8.3 from Sky Fighter's dusk, below the floor.
   */
  mahjongSolitaire: {
    light: '#3b3196',
    onLight: '#ffffff',
    softLight: '#e4e2f4',
    dark: '#7e77c0',
    onDark: '#161225',
    softDark: '#2c2946',
  },
  /**
   * Bubble Pop — oxblood. The trajectory guide is drawn in the accent, laid
   * directly over the bubbles it aims — which runs the constraint the
   * opposite way from every other title here: the accent was picked first,
   * and the ball palette (docs/BUBBLE_POP_RULES.md §12) is chosen to leave
   * this hue family clear, rather than the accent dodging a palette the
   * board already owned.
   *
   * Chosen in the three-title selection of docs/plans/2026-08-08-mahjong-
   * bubble-ludo.md Phase 1 (with Mahjong Solitaire's blue-violet and Ludo's
   * magenta, since the three ship together and mutual distance is part of
   * the floor): candidates were clamped to the shipped palette's median band
   * (|S−44| ≤ 10, |L−37| ≤ 7) and the weakest margin over every floor
   * maximized, rather than maximizing raw distance — the unconstrained
   * winners were primaries that read as another product. Re-measured at
   * registration against everything in main (28 accents + --warn + the
   * reserved Ludo colour), per BRAND.md step 5: closest light is Memory
   * Match at ΔE 20.5, closest dark Connect Four at 15.0, against floors of
   * 10.9 / 7.9 with the 1.15 margin required; home neighbours (Brick Breaker
   * right, Sky Fighter below the arcade section head) are 39.8 light / 43.9
   * dark against their 15 / 11 floor. White ink 9.91; the dark value clears
   * the dark paper at 5.03.
   */
  bubblePop: {
    light: '#712d2f',
    onLight: '#ffffff',
    softLight: '#f0dbdb',
    dark: '#cd6a6d',
    onDark: '#1c0d0d',
    softDark: '#3b1c1d',
  },
  /**
   * Ludo — magenta violet. Four seats sit on this board in red, green, yellow
   * and blue, and those four are game content (games/ludo/ui/ludo.css), so all
   * four bands were struck out before anything was measured: chrome in any of
   * them reads as a fifth seat. That is the same move Hearts made with red and
   * FreeCell with the card-table green, run four times over.
   *
   * Chosen in the three-title selection of docs/plans/2026-08-08-mahjong-
   * bubble-ludo.md Phase 1 (with Mahjong Solitaire's blue-violet and Bubble
   * Pop's oxblood, since the three ship together and mutual distance is part
   * of the floor): candidates were clamped to the shipped palette's median
   * band (|S−44| ≤ 10, |L−37| ≤ 7) and the weakest margin over every floor
   * maximized, rather than maximizing raw distance — the unconstrained winners
   * were primaries that read as another product.
   *
   * Re-measured at registration against all 29 shipped accents + `--warn`, per
   * BRAND.md step 5, and the floor had not moved: the closest shipped pair is
   * still Sudoku × Schulte Table at ΔE 10.88 in light and Nonogram × Sky
   * Fighter at 7.91 in dark. Closest to this colour is Gin Rummy, 17.74 light
   * and 16.61 dark, well past the 1.15 margin those floors require (12.5 /
   * 9.1). Home neighbours — it heads the board shelf, so Checkers is to its
   * right and Reversi below it, Reversi being the nearer — are 24.53 light and
   * 18.04 dark against their 15 / 11 floor, and `--warn` is 77.74 / 67.88
   * away. White ink 5.49; the dark value clears the dark paper at 5.55.
   */
  ludo: {
    light: '#ad34a7',
    onLight: '#ffffff',
    softLight: '#f0dbef',
    dark: '#cd6ac8',
    onDark: '#1a0e19',
    softDark: '#3d243c',
  },
  /**
   * Crown Grid — brass. The board carries its own nine region tints (game
   * content, games/crown-grid/ui/crown-grid.css), so the accent lives in the
   * chrome, the hint and the selection ring; a muted old gold reads as the
   * crown without being a fourth yellow. Chosen with the two below in one
   * pass (docs/plans/2026-09-26-crown-grid-number-path-shape-regions.md
   * Phase 1) against all 30 shipped accents + `--warn`: nearest is Brick
   * Breaker at ΔE 13.0 light / 9.5 dark, over the 12.5 / 9.1 floors. White
   * ink 5.39, and 4.74 on the paper itself.
   */
  crownGrid: {
    light: '#7e673e',
    onLight: '#ffffff',
    softLight: '#eee8dd',
    dark: '#cdb87e',
    onDark: '#1d190b',
    softDark: '#3c3520',
  },
  /**
   * Number Path — petrol. The path is drawn in the accent, so it takes the
   * largest area of the three and wants the deepest, least saturated value:
   * a dark teal that stays a line and never a highlight. Nearest shipped is
   * Water Sort at 12.9 light and Sudoku / Schulte Table at 10.0 dark. White
   * ink 7.06, paper 6.20.
   */
  numberPath: {
    light: '#29606a',
    onLight: '#ffffff',
    softLight: '#dbedf0',
    dark: '#7ecdc3',
    onDark: '#0b1d1b',
    softDark: '#203c39',
  },
  /**
   * Shape Regions — deep violet. Like Crown Grid the board has its own region
   * tints, so the accent is chrome and hint only. Nearest shipped is Reversi
   * at 13.0 light / 10.1 dark; the three beta accents are 42.5–71.7 apart in
   * light and 43.5–77.5 in dark. White ink 9.81, paper 8.62.
   */
  shapeRegions: {
    light: '#57317d',
    onLight: '#ffffff',
    softLight: '#e6dbf0',
    dark: '#a37bcc',
    onDark: '#140b1d',
    softDark: '#2e1f3c',
  },
  /**
   * Yacht — azure. Dice and cup are neutral (game content), so the accent is
   * chrome plus the player's own score line. The tightest margin of the five
   * of issue #197 (docs/plans/2026-09-27-yacht-mancala-dominoes-hit-and-blow-
   * dots-and-boxes.md Phase 1, chosen together against all 33 shipped accents
   * + `--warn`): nearest shipped is Number Match at ΔE 13.9 light /
   * Minesweeper at 11.5 dark, over the 12.5 / 9.1 floors. White ink 4.65 clears
   * 4.5:1 narrowly; on the paper it is 4.09 — under the 4.5:1 target but over
   * the 3:1 floor, the trade Bunny Hop / Solitaire / 2048 / Brick Breaker carry.
   */
  yacht: {
    light: '#3879ae',
    onLight: '#ffffff',
    softLight: '#d9e7f2',
    dark: '#aebfcd',
    onDark: '#101519',
    softDark: '#262f36',
  },
  /**
   * Mancala — moss. Board and seeds are neutral wood and ivory (game content),
   * so the accent stays in the chrome and the player's own store. Nearest
   * shipped is Crown Grid at ΔE 15.2 light / Solitaire at 13.1 dark, over the
   * 12.5 / 9.1 floors; its shelf neighbour Checkers is 17.4 / 16.1 away.
   * White ink 7.35, paper 6.46.
   */
  mancala: {
    light: '#55592f',
    onLight: '#ffffff',
    softLight: '#ecedde',
    dark: '#a6ac77',
    onDark: '#18190f',
    softDark: '#343626',
  },
  /**
   * Dominoes — mauve. Tiles are ivory with dark pips (game content), so the
   * accent is chrome plus the player's own tiles. Deliberately the muted half
   * of a magenta pair shared with Hit & Blow (hue 3° apart — at 33 titles no
   * five hue-distinct families clear ΔE 30 from each other, so two families
   * doubled up, as the shipped blues and violets already do): it clears
   * Reversi at ΔE 33.3 light / 30.5 dark and Gomoku at 38.3 / 35.9, where the
   * vivid candidate at the same hue sat only 16.7 / 11.9 from Reversi. Nearest
   * shipped overall is Block Puzzle at 21.3 light / Gin Rummy at 12.4 dark;
   * Ludo, its shelf neighbour, is 14.0 away in dark. White ink 10.39, paper 9.13.
   */
  dominoes: {
    light: '#533653',
    onLight: '#ffffff',
    softLight: '#ebe0eb',
    dark: '#d55cd5',
    onDark: '#200820',
    softDark: '#411b41',
  },
  /**
   * Hit & Blow — fuchsia. The board's own symbol palette carries up to eight
   * colours (game content, games/hit-and-blow/ui/hit-and-blow.css), so the
   * accent stays under the series' most saturated shipped colours (S 58% light
   * against Hearts / Schulte Table's 67%) and lives in the chrome only, as
   * Shape Regions' does. Nearest shipped is Gin Rummy at ΔE 16.0 light /
   * Reversi at 11.9 dark; its logic-shelf neighbour Shape Regions is
   * 18.0 / 20.9 away. White ink 8.97, paper 7.88.
   */
  hitAndBlow: {
    light: '#7c2177',
    onLight: '#ffffff',
    softLight: '#f4d7f2',
    dark: '#dd9eda',
    onDark: '#1e0b1d',
    softDark: '#3e1e3c',
  },
  /**
   * Dots and Boxes — ultramarine. The accent draws the player's own lines and
   * boxes, so it reads as ink on paper rather than as chrome; the CPU plays in
   * its own second colour (game content). Nearest shipped is Hearts at ΔE 15.6
   * light / Mahjong Solitaire at 10.6 dark, over the 12.5 / 9.1 floors. The
   * five of this batch are 34.9–95.7 apart in light and 34.4–100.3 in dark.
   * White ink 6.32, paper 5.56.
   */
  dotsAndBoxes: {
    light: '#3855ca',
    onLight: '#ffffff',
    softLight: '#d7ddf4',
    dark: '#6f84da',
    onDark: '#080d20',
    softDark: '#1b2241',
  },
  /**
   * Binary Balance — spring green. The board is neutral (two grey grounds
   * under ink marks, like Takuzu's), so the accent is chrome, hint and
   * selection only. Chosen with the two below in one pass against all 38
   * shipped accents + `--warn` (docs/plans/2026-09-29-linkedin-practice-set.md
   * Phase 1, CIE76): nearest shipped is Spider Solitaire at ΔE 14.1 light /
   * 20.2 dark, over the 12.5 / 9.1 floors; its shelf neighbour Shape Regions
   * is 102.3 / 111.5 away. White ink 4.56; on the paper itself 4.01 — under
   * the 4.5:1 target but over the 3:1 floor, the trade Yacht and Bunny Hop
   * carry. Dark on the dark paper 9.74.
   */
  binaryBalance: {
    light: '#5a8128',
    onLight: '#ffffff',
    softLight: '#e7f3d8',
    dark: '#9cce5a',
    onDark: '#161f09',
    softDark: '#30401c',
  },
  /**
   * Sudoku 6×6 — deep navy. A cool colour beside its full-size sibling's
   * teal without borrowing it: Sudoku is 53.8 light / 52.1 dark away. Nearest
   * shipped is Number Match at ΔE 14.2 light / 12.5 dark, over the floors;
   * its shelf neighbour Hit & Blow is 38.6 / 34.7 away. White ink 10.61,
   * paper 9.32, dark on the dark paper 4.86.
   */
  sudoku6x6: {
    light: '#233c76',
    onLight: '#ffffff',
    softLight: '#d8e0f3',
    dark: '#6784c5',
    onDark: '#0b111e',
    softDark: '#1f283c',
  },
  /**
   * Box Regions — deep rose. Like Shape Regions the board carries its own
   * region tints, so the accent is chrome and hint only. Nearest shipped is
   * Gomoku at ΔE 14.8 light / Takuzu at 18.0 dark; the three practice-set
   * accents are 56.5–91.3 apart in light and 55.1–103.7 in dark. White ink
   * 6.09, paper 5.35, dark on the dark paper 4.66.
   */
  boxRegions: {
    light: '#ac3564',
    onLight: '#ffffff',
    softLight: '#f3d8e3',
    dark: '#ce5a88',
    onDark: '#1f0912',
    softDark: '#401c2a',
  },
  /**
   * Unblock Puzzle — crimson (web-beta). Picked for the smallest accent area
   * of the five — the chrome, the target block that has to leave and the exit
   * mark (UNBLOCK_PUZZLE_RULES.md §14; every other block is neutral) — so it
   * can carry the most saturated value of the batch (S 58%, under the series'
   * 67% outliers). The shipped placement matches the Phase 1 estimate, so the
   * mapping still holds. Chosen with the four below
   * in one pass against all 41 shipped accents + `--warn`
   * (docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md Phase 1, CIE76):
   * nearest shipped is Box Regions at ΔE 15.4 light / Bubble Pop at 11.0
   * dark, over the 12.5 / 9.1 floors. White ink 6.01, paper 5.28, dark on
   * the dark paper 5.18.
   */
  unblockPuzzle: {
    light: '#b5304d',
    onLight: '#ffffff',
    softLight: '#f4d7dd',
    dark: '#d6667e',
    onDark: '#20090e',
    softDark: '#411b23',
  },
  /**
   * Snake — azuki (web-beta). A snake grows until it can fill its board; if
   * it is drawn in the accent, that is the largest accent area of the five,
   * so it takes the least saturated mid-tone (S 30%): a muted red-brown that shares the red family with Unblock Puzzle's crimson
   * and parts from it by depth and saturation (ΔE 30.3 / 30.1: the closest
   * pair of the five in light, and in dark second only to Peg Solitaire ×
   * Bridges at 24.7 — the two sit on different shelves). Nearest shipped is
   * Bubble Pop at ΔE 15.0 light / Kakuro at 11.2 dark; its shelf neighbour Sky
   * Fighter is 56.1 / 48.8 away. White ink 5.98, paper 5.25, dark paper 6.72.
   */
  snake: {
    light: '#8f534d',
    onLight: '#ffffff',
    softLight: '#eddfde',
    dark: '#c69286',
    onDark: '#1c100d',
    softDark: '#3a2722',
  },
  /**
   * Loop Puzzle — bellflower violet (web-beta). Draws the loop itself, a
   * line on paper, as Dots and Boxes' ultramarine draws its lines. The light
   * value was calmed in the plan's Phase 4 review: the first pick, #6035b1,
   * was the most chromatic light accent of all 46 (C* 75.5) on the primary
   * buttons and the share card; this one is C* 63.5 (fifth), the least
   * chromatic value whose nearest shipped neighbour still sits at the five's
   * Phase 1 margin, 1.19 times the floor once rounded (1.187 exactly, just
   * under Bridges' light 1.192, the five's weakest until then) — Mahjong
   * Solitaire at ΔE 14.85 light (floor 12.5) / FreeCell at 10.9 dark (floor
   * 9.1). Below C* 60 the violets crowd it toward the floor (1.02 times it
   * at C* 58). Shelf neighbours Sudoku 6×6 (above) and Box Regions (beside)
   * are 34.1 / 30.6 and 52.7 / 49.3 away. White ink 6.07, paper 5.33, dark
   * paper 4.77.
   */
  loopPuzzle: {
    light: '#704eb7',
    onLight: '#ffffff',
    softLight: '#e2dbf0',
    dark: '#9171da',
    onDark: '#100820',
    softDark: '#261b41',
  },
  /**
   * Bridges — iron navy (web-beta). Bridges are lines between islands; in
   * this colour they read as ink, the deepest value of the five. Nearest
   * shipped is Minesweeper at ΔE 14.9 light / Number Match at 11.3 dark; Box
   * Regions above it on the logic shelf is 52.9 / 47.6 away, and Sudoku 6×6,
   * above it only at three columns, 15.5 / 12.6. White ink 10.94, paper
   * 9.61, dark paper 4.91.
   */
  bridges: {
    light: '#323b5d',
    onLight: '#ffffff',
    softLight: '#dee1ed',
    dark: '#7d83b0',
    onDark: '#0f1119',
    softDark: '#262836',
  },
  /**
   * Peg Solitaire — grape (web-beta). Up to 32 pegs on one board, all in
   * the accent from the first move: a deep value, so a full board stays
   * quiet. The dark value was calmed in the plan's Phase 4 review — the
   * first pick, #d477c0, was C* 51.4 (7th of 46); this one is C* 37.7, the
   * dark median (24th). Nearest shipped is Takuzu at ΔE 15.6 light / Block
   * Puzzle at 12.4 dark (floors 12.5 / 9.1); Sliding Puzzle above it on the
   * puzzle shelf is 53.5 / 49.7 away and Unblock Puzzle beside it 41.6 /
   * 31.0. Bridges is the one pair of the five under 30 (dark 24.7): a muted
   * dark grape cannot sit 30 from Bridges' grey-violet, and the two live on
   * different shelves. White ink 10.27, paper 9.03, dark paper 5.55.
   */
  pegSolitaire: {
    light: '#68275f',
    onLight: '#ffffff',
    softLight: '#f1daee',
    dark: '#b77bb2',
    onDark: '#1a0e19',
    softDark: '#372436',
  },
  /**
   * Chess — madder red (web-beta). The pieces wear their physical light and
   * dark colours, like Reversi's and Gomoku's and unlike Checkers' and Connect
   * Four's, whose accent is the player's pieces (CHESS_RULES), so the accent
   * is chrome alone: the selected piece, the legal-move dots and the buttons —
   * the smallest accent area of the five, which takes the most chromatic
   * value of the batch (C* 62.4, 6th of 51). Chosen in the same pass as the
   * four below (see gemSwap): nearest shipped is Connect Four at ΔE 14.3
   * light (same board shelf, never above, below or beside it — diagonal at
   * five columns) / Bubble Pop at 10.9 dark; `--warn` is 20.0 / 20.0 away.
   * Dominoes above it on the shelf is 58.7 / 66.1. White ink 6.08, paper
   * 5.34, dark paper 4.75.
   */
  chess: {
    light: '#b63030',
    onLight: '#ffffff',
    softLight: '#f4d7d7',
    dark: '#d55d5d',
    onDark: '#200808',
    softDark: '#411b1b',
  },
  /**
   * Gem Swap — enji, a deep lacquer red (web-beta). All five accents of
   * docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md
   * (Chess's included, which comes in a commit of its own) were chosen in one
   * pass against the 46 shipped accents + `--warn` (Phase 1, CIE76), each
   * over the 12.5 / 9.1 floors and 30 apart from one another. The gems carry
   * their own shape-and-colour set (game content), so the accent is chrome
   * alone; it takes the deepest, least chromatic value of the five (C* 30.8
   * light / 16.9 dark) so a selection never reads as one more gem. Nearest
   * shipped is Takuzu at ΔE 14.3 light / Memory Match at 10.4 dark; Unblock
   * Puzzle above it on the puzzle shelf is 32.5 / 32.0, Peg Solitaire beside
   * it at three and five columns 20.1 / 25.5. White ink 10.76, paper 9.45,
   * dark paper 6.99.
   */
  gemSwap: {
    light: '#67283f',
    onLight: '#ffffff',
    softLight: '#f0dbe3',
    dark: '#bf97a3',
    onDark: '#191012',
    softDark: '#36262b',
  },
  /**
   * Pipe Link — amber (web-beta). The accent lights every pipe joined to the
   * source; a solved board is lit end to end, the largest accent area of the
   * five, so it takes a mid chroma (C* 46.7 / 35.7) and sits far from the
   * unlit pipes' soft ink (ΔE 54.6 / 45.3). Nearest shipped is Sliding Puzzle
   * at ΔE 14.3 light / 10.5 dark; Loop Puzzle above it is 95.3 / 87.5 and
   * Bridges beside it 69.4 / 60.1. White ink 4.59, paper 4.03 — under 4.5 for
   * text on the paper (4.51 on the card surface), like Binary Balance and
   * Yacht — dark paper 8.38.
   */
  pipeLink: {
    light: '#a5672c',
    onLight: '#ffffff',
    softLight: '#f4e5d7',
    dark: '#dba775',
    onDark: '#201408',
    softDark: '#412e1b',
  },
  /**
   * Bounce Up — iris (web-beta). Draws the climber and the platform
   * highlight; a family apart from both shelf neighbours, Bunny Hop's meadow
   * green above (ΔE 86.3 / 84.8) and Snake's azuki beside it (44.4 / 43.8).
   * Nearest shipped is Hit & Blow at ΔE 14.1 light / Gomoku at 10.4 dark; Sky
   * Fighter, above it only at three columns, is 29.4 / 28.6. White ink 5.53,
   * paper 4.86, dark paper 6.30.
   */
  bounceUp: {
    light: '#9e4892',
    onLight: '#ffffff',
    softLight: '#efdcec',
    dark: '#cf7dc2',
    onDark: '#1e0b1b',
    softDark: '#3d1f38',
  },
  /**
   * Echo Pads — lapis blue (web-beta). Fills the lit pad. Pads are told apart
   * by shape and place first, and a wrong tap gets no red flash, so the
   * accent stays out of the red family; the lit state reads by lightness
   * rather than chroma (dark C* 23.2, 5.04 on the dark surface). Nearest
   * shipped is Number Match at ΔE 14.4 light / 10.3 dark — the five's weakest
   * margin, 1.127 times the floor. Number Recall above it on the drills shelf
   * is 81.8 / 55.8. White ink 5.32, paper 4.68, dark paper 6.03.
   */
  echoPads: {
    light: '#306cb6',
    onLight: '#ffffff',
    softLight: '#d7e4f4',
    dark: '#709abd',
    onDark: '#0d151c',
    softDark: '#222f3a',
  },
  /**
   * Overtake — suō, a sappanwood crimson (web-beta). All five accents of
   * docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-
   * tangram.md were chosen in one pass against the 46 shipped accents, the
   * five of 47–51 (PR #239, treated as shipped) and `--warn` (Phase 1,
   * CIE76), each over the 12.5 / 9.1 floors and 30 apart from one another.
   * The band is full at 51: the weakest of the five is 1.005 times its floor,
   * next to no slack — re-measure all ten before any merge (BRAND.md step
   * 5). Traffic and the three rivals wear the accent, the player's car the
   * ink (the plan's §13): a large area like Snake's, so a mid chroma (C*
   * 47.6, 20th of 56). Nearest shipped is Unblock Puzzle at ΔE 12.8 light /
   * 10.1 dark; Snake beside it on the arcade shelf is 24.4 / 22.9, Bubble
   * Pop above it at five columns 17.9 / 13.3 — the batch's closest shelf
   * neighbour. `--warn` is 34.4 / 30.0 away. White ink 8.14, paper 7.15,
   * dark paper 5.53.
   */
  overtake: {
    light: '#922643',
    onLight: '#ffffff',
    softLight: '#f4d7df',
    dark: '#cd748a',
    onDark: '#1e0b10',
    softDark: '#3d1f26',
  },
  /**
   * Make the Target — kon-kikyō, an indigo bellflower (web-beta). Marks the
   * number tiles the player has picked and the target (projected from the
   * plan; the rules document is still a stub). Nearest shipped is Sky Fighter at
   * ΔE 12.8 light / Bridges at 9.2 dark (1.015 times the floor); Mahjong
   * Solitaire on the same puzzle shelf is 12.8 / 9.4 but never above, below
   * or beside it at any width. Unblock Puzzle above it at two columns is
   * 70.3 / 50.2, Number Match above it at five 25.3 / 13.8, Peg Solitaire
   * beside it at three and five 30.6 / 21.1. White ink 9.11, paper 8.00,
   * dark paper 5.27.
   */
  makeTheTarget: {
    light: '#393f93',
    onLight: '#ffffff',
    softLight: '#dbdcf0',
    dark: '#8785c1',
    onDark: '#0e0e1b',
    softDark: '#242339',
  },
  /**
   * Nested Tic-Tac-Toe — ebicha, a dark shrimp brown (web-beta). The
   * player's marks and the faint "play here" small-board highlight take the
   * accent, the CPU's marks the ink — the Connect Four / Checkers side of
   * the board shelf, not Reversi's and Gomoku's physical stones (projected;
   * the rules document is still a stub). The deepest, least chromatic value of
   * the five (C* 20.0 light / 12.7 dark, 53rd / 55th of 56), ΔE 27.8 / 23.8
   * from the ink. Nearest shipped is Checkers at ΔE 12.6 light — the same
   * board shelf, never above, below or beside it — / Snake at 11.3 dark;
   * Dominoes above it at two columns is 23.1 / 73.2, Mancala above it at
   * three 29.8 / 27.6. White ink 9.50, paper 8.35, dark paper 7.86.
   */
  nestedTicTacToe: {
    light: '#633b36',
    onLight: '#ffffff',
    softLight: '#ede0de',
    dark: '#c3a59d',
    onDark: '#19120f',
    softDark: '#362926',
  },
  /**
   * Scopa — kōshi, a red-violet (web-beta). The capture highlights and the
   * chrome alone — the smallest accent area of the five, which takes the
   * most chromatic value of the batch (C* 66.1, 4th of 56; the Chess
   * reasoning), a hue apart from the card red and any felt. Nearest shipped
   * is Ludo at ΔE 12.6 light / 9.3 dark (Bounce Up 9.3 too); Gin Rummy's
   * violet beside it on the cards shelf is 25.8 / 25.9, Hearts above it at
   * two columns 55.6 / 56.4. White ink 5.50, paper 4.83, dark paper 6.08.
   */
  scopa: {
    light: '#b53192',
    onLight: '#ffffff',
    softLight: '#f4d7ec',
    dark: '#da71c0',
    onDark: '#20081a',
    softDark: '#411b38',
  },
  /**
   * Tangram — pine-needle green (web-beta). The seven pieces may be filled
   * with the accent over the silhouette — the largest accent area of the
   * five, so a mid chroma (C* 43.1 / 43.9). Nearest shipped is Binary
   * Balance at ΔE 12.6 light — the five's weakest margin, 1.005 times the
   * floor — / Bunny Hop at 10.5 dark; Peg Solitaire above it on the puzzle
   * shelf is 84.0 / 82.3 and Make the Target beside it 96.2 / 80.4. White
   * ink 6.33, paper 5.56, dark paper 9.99.
   */
  tangram: {
    light: '#426a25',
    onLight: '#ffffff',
    softLight: '#e4f1da',
    dark: '#a7cd7e',
    onDark: '#151d0b',
    softDark: '#2e3c20',
  },
  // Nos. 57–61, measured against all 56 existing accents. See BRAND.md.
  lightGrid: {
    light: '#784f5f',
    onLight: '#ffffff',
    softLight: '#e3dbd7',
    dark: '#bd659a',
    onDark: '#14171c',
    softDark: '#3d3243',
  },
  colorFlood: {
    light: '#184e72',
    onLight: '#ffffff',
    softLight: '#d7dbda',
    dark: '#77a4ac',
    onDark: '#14171c',
    softDark: '#303e46',
  },
  threePeaks: {
    light: '#7a321a',
    onLight: '#ffffff',
    softLight: '#e3d7ce',
    dark: '#b07373',
    onDark: '#14171c',
    softDark: '#3b353c',
  },
  nim: {
    light: '#36533f',
    onLight: '#ffffff',
    softLight: '#dadcd3',
    dark: '#aacbab',
    onDark: '#14171c',
    softDark: '#3a4546',
  },
  knightTour: {
    light: '#452b5e',
    onLight: '#ffffff',
    softLight: '#dcd6d7',
    dark: '#a69dc3',
    onDark: '#14171c',
    softDark: '#393c4a',
  },
  // Nos. 62–66: measured CIE76 separation and WCAG contrast (BRAND.md).
  invaders: {
    light: '#283b3f',
    onLight: '#ffffff',
    softLight: '#d9d9d4',
    dark: '#4ea7d0',
    onDark: '#14171c',
    softDark: '#203440',
  },
  fallingBlocks: {
    light: '#5b4a12',
    onLight: '#ffffff',
    softLight: '#e0dbce',
    dark: '#dbdb99',
    onDark: '#14171c',
    softDark: '#3c3e35',
  },
  paddleRally: {
    light: '#552613',
    onLight: '#ffffff',
    softLight: '#dfd7ce',
    dark: '#c87255',
    onDark: '#14171c',
    softDark: '#382927',
  },
  hanoiTowers: {
    light: '#4f1940',
    onLight: '#ffffff',
    softLight: '#dfd5d4',
    dark: '#cbaac9',
    onDark: '#14171c',
    softDark: '#39343f',
  },
  mazeEscape: {
    light: '#2a4620',
    onLight: '#ffffff',
    softLight: '#dadbd0',
    dark: '#8bbd64',
    onDark: '#14171c',
    softDark: '#2c382a',
  },
  /**
   * Backgammon — dusty leather (No. 67, 2026-11-02). The warm band is the
   * most crowded one in the collection, so the value sits at its low-chroma,
   * mid-lightness corner: CIE76 ΔE 15.3 (light) / 15.5 (dark) from the
   * nearest of the other 66 accents, 4.58:1 / 6.64:1 on paper
   * (docs/BRAND.md「No. 67 のアクセント」).
   */
  backgammon: {
    light: '#81675a',
    onLight: '#ffffff',
    softLight: '#e8dcd9',
    dark: '#d28f4b',
    onDark: '#14171c',
    softDark: '#41362a',
  },

  // No. 68–70: measured against all existing accents (docs/BRAND.md).
  ridgeCannons: {
    light: '#821c1c',
    onLight: '#ffffff',
    softLight: '#e2d0ca',
    dark: '#d5d56c',
    onDark: '#14171c',
    softDark: '#313428',
  },

  // No. 68–70: measured against all existing accents (docs/BRAND.md).
  fleetSearch: {
    light: '#564875',
    onLight: '#ffffff',
    softLight: '#dbd7d8',
    dark: '#96d2de',
    onDark: '#14171c',
    softDark: '#283339',
  },

  // No. 68–70: measured against all existing accents (docs/BRAND.md).
  frostRoute: {
    light: '#425e2c',
    onLight: '#ffffff',
    softLight: '#d8dacd',
    dark: '#54cfb6',
    onDark: '#14171c',
    softDark: '#1e3333',
  },

  // No. 71-73: individually measured; see docs/BRAND.md.
  chainTerritory: {
    light: '#6a6325',
    onLight: '#ffffff',
    softLight: '#ddd9ca',
    dark: '#cdc9ad',
    onDark: '#14171c',
    softDark: '#323333',
  },
  marbleWeave: {
    light: '#5b31af',
    onLight: '#ffffff',
    softLight: '#dbd1e0',
    dark: '#d15c9e',
    onDark: '#14171c',
    softDark: '#322231',
  },
  riverCargo: {
    light: '#5c6460',
    onLight: '#ffffff',
    softLight: '#dbdad3',
    dark: '#5cd15c',
    onDark: '#14171c',
    softDark: '#203526',
  },
  daifugo: {
    light: '#2525d0',
    onLight: '#ffffff',
    softLight: '#d4d0e4',
    dark: '#dcb038',
    onDark: '#14171c',
    softDark: '#3b3729',
  },
  sevens: {
    light: '#a225d0',
    onLight: '#ffffff',
    softLight: '#e8d0e4',
    dark: '#d1dc38',
    onDark: '#14171c',
    softDark: '#393e29',
  },
  oldMaid: {
    light: '#a94c1e',
    onLight: '#ffffff',
    softLight: '#e9d7c8',
    dark: '#38dc38',
    onDark: '#14171c',
    softDark: '#203e29',
  },
  crazyEights: {
    light: '#26694f',
    onLight: '#ffffff',
    softLight: '#d6e9df',
    dark: '#9edcbf',
    onDark: '#14171c',
    softDark: '#243c32',
  },
  durak: {
    light: '#755136',
    onLight: '#ffffff',
    softLight: '#eadfd2',
    dark: '#e1bd94',
    onDark: '#14171c',
    softDark: '#3e3328',
  },
  spades: {
    light: '#315b85',
    onLight: '#ffffff',
    softLight: '#d7e4ef',
    dark: '#a0c7ed',
    onDark: '#14171c',
    softDark: '#263747',
  },
  texasHoldem: {
    light: '#6b4682',
    onLight: '#ffffff',
    softLight: '#e4daec',
    dark: '#ceb1e1',
    onDark: '#14171c',
    softDark: '#382c43',
  },
  blackjack: {
    light: '#9a3350',
    onLight: '#ffffff',
    softLight: '#eed9df',
    dark: '#f0afc1',
    onDark: '#14171c',
    softDark: '#452b35',
  },
  indianRummy: {
    light: '#376b38',
    onLight: '#ffffff',
    softLight: '#dce9d7',
    dark: '#b3dca2',
    onDark: '#14171c',
    softDark: '#2c3c29',
  },
  miniGolf: {
    light: '#146448',
    onLight: '#ffffff',
    softLight: '#d6eee1',
    dark: '#84deba',
    onDark: '#14171c',
    softDark: '#193d34',
  },
  shisenSho: {
    light: '#21647a',
    onLight: '#ffffff',
    softLight: '#d7eaf1',
    dark: '#91d8ed',
    onDark: '#14171c',
    softDark: '#193744',
  },
  go9x9: {
    light: '#385788',
    onLight: '#ffffff',
    softLight: '#dee7f6',
    dark: '#a5cbff',
    onDark: '#14171c',
    softDark: '#223451',
  },
  shogi: {
    light: '#805023',
    onLight: '#ffffff',
    softLight: '#f3e5ce',
    dark: '#f5c78d',
    onDark: '#14171c',
    softDark: '#473320',
  },
  koiKoi: {
    light: '#94374a',
    onLight: '#ffffff',
    softLight: '#f8dde0',
    dark: '#ffb0bb',
    onDark: '#14171c',
    softDark: '#482735',
  },
} as const;

export type SeriesColors = typeof seriesColors;
export type TitleAccent = (typeof titleAccents)[keyof typeof titleAccents];
