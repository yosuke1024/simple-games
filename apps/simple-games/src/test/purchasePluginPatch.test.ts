/**
 * What our patch of the purchase plugin changes, and that the apps build it.
 *
 * `patches/@capgo__native-purchases@8.6.4.patch` does three things to the
 * vendor plugin: it rewrites log lines so no purchase token, order id or
 * transaction reaches the device log; on Android it stops the plugin from
 * acknowledging (or consuming) a purchase of the Club House pass on its own;
 * and on Android getPurchases() says so (`queryFailed: true`) when Play
 * answered one of its queries with a failure or the answer could not be
 * read, instead of resolving as if the list were empty. The pass is
 * acknowledged only when the app calls acknowledgePurchase() after its
 * server has applied the purchase; an automatic acknowledge would keep the
 * money even when the server never saw the purchase. A failed query taken
 * for an empty list would let the app offer a purchase the owner may
 * already have made.
 *
 * No test runs that Java code: the plugin has no unit tests of its own and
 * the web build never loads it. This gate pins the text of the files that
 * decide what ships; whether the patched plugin behaves as written is a
 * device check (patches/README.md). It reads:
 * A. pnpm-workspace.yaml registers the patch, and the patch file hashes to
 *    the hash pnpm-lock.yaml records for it, everywhere it records one;
 * B. the Android and iOS projects point at the installed copy built from
 *    that hash (the directory name carries its first characters), on the
 *    only lines of those files that name the plugin; every other line of the
 *    generated Gradle file is a comment, an include or a projectDir
 *    assignment in the generated form, and neither file holds a backslash,
 *    so a stale native project cannot build the old plugin;
 * C. the patch changes code only in the lines listed here, so a reviewer
 *    reads every behavioural change in this file, and the product id in it
 *    is the pass the canon sells and the app buys (the constant in
 *    src/club/pass/native/storeCalls.ts, read with fs), not the ad removal;
 * D. the installed Java has those lines as unbroken blocks, from the
 *    decision through every branch that acts on it, and the names that
 *    acknowledge or consume occur a known number of times, in the plugin
 *    file only;
 * E. getPurchases() sets its failed-query flag in the failure branch and
 *    the catch of both of its queries, the result carries `queryFailed` only
 *    under that flag, and no other file of the plugin names it.
 *
 * Files are read with node:fs only, and patterns are fixed: nothing read
 * from a file is turned into a pattern. The helpers are unit-tested at the
 * bottom on small samples, so the gate is shown able to fail.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(SRC, '..', '..', '..');
const PATCH = join(REPO, 'patches', '@capgo__native-purchases@8.6.4.patch');
const LOCK = join(REPO, 'pnpm-lock.yaml');
const WORKSPACE = join(REPO, 'pnpm-workspace.yaml');
const GRADLE = join(REPO, 'apps', 'simple-games', 'android', 'capacitor.settings.gradle');
const SWIFT = join(REPO, 'apps', 'simple-games', 'ios', 'App', 'CapApp-SPM', 'Package.swift');
const CANON = join(REPO, 'docs', 'architecture', 'managed-clubs.md');
const AD_REMOVAL = join(SRC, 'monetization', 'adRemoval.ts');

const PACKAGE = '@capgo/native-purchases@8.6.4';
// The app's constant for the pass's product id. The gate reads it from that
// file with fs (see CLUB_PASS_PRODUCT_ID below) rather than repeating the
// literal or importing the module, and holds it to the canon's sentence that
// names the product, apart from the one product the app already sells
// (section C).
const STORE_CALLS = join(SRC, 'club', 'pass', 'native', 'storeCalls.ts');

const SEGMENT_PREFIX = '@capgo+native-purchases@8.6.4_patch_hash=';
// The plugin's Android sources, relative to its android/ directory.
const ANDROID_SRC = 'src';
const PLUGIN_JAVA = 'main/java/ee/forgr/nativepurchases/NativePurchasesPlugin.java';
const JAVA_FILE = `android/${ANDROID_SRC}/${PLUGIN_JAVA}`;
const SWIFT_FILE = 'ios/Sources/NativePurchasesPlugin/NativePurchasesPlugin.swift';

// The lines `cap sync` writes for the plugin. Each native file names it on
// exactly these two lines; a third line that names it (in any letter case)
// could point the build somewhere else (Gradle uses the last assignment). A
// line that re-points it without naming it, or that spells the name with an
// escape, is what the form checks in nativePathsOf are for. Only these two
// generated files are read: the hand-written android/settings.gradle that
// applies the first is not.
const GRADLE_PROJECT = 'capgo-native-purchases';
const GRADLE_INCLUDE = "include ':capgo-native-purchases'";
const GRADLE_DIR_PREFIX = "project(':capgo-native-purchases').projectDir = new File('";
const SWIFT_PACKAGE = 'CapgoNativePurchases';
const SWIFT_NPM_NAME = 'native-purchases';
const SWIFT_PATH_PREFIX = '.package(name: "CapgoNativePurchases", path: "';
const SWIFT_PRODUCT = '.product(name: "CapgoNativePurchases", package: "CapgoNativePurchases")';

const HASH_MISMATCH =
  'the patch file and pnpm-lock.yaml disagree — regenerate with "pnpm patch" / ' +
  '"pnpm patch-commit" (see patches/README.md); do not edit either by hand. If pnpm was ' +
  'upgraded and the lockfile is freshly written, its layout may have changed instead: ' +
  'update what this gate reads, not the files';
const NATIVE_STALE =
  'run "pnpm install --frozen-lockfile"; if it still fails, the patch changed without ' +
  'regenerating the native files — run "pnpm exec cap sync" in apps/simple-games and ' +
  'commit capacitor.settings.gradle and Package.swift with the patch. If pnpm or ' +
  'Capacitor was upgraded and the files are freshly generated, the form they are written ' +
  'in may have changed instead: update what this gate reads, not the files';
const CANON_PHRASE =
  'docs/architecture/managed-clubs.md no longer has the sentence that names the Club ' +
  'House product by id. If the sentence was reworded, hold the id to the new wording ' +
  'here; do not drop the check';

// ---- helpers ----------------------------------------------------------------

interface Section {
  path: string;
  removed: string[];
  added: string[];
}

/** Splits a unified diff into file sections and collects each one's changed lines. */
function parsePatch(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section | null = null;
  let inHunk = false;
  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      const b = line.indexOf(' b/');
      const path = b < 0 ? '' : line.slice(b + 3);
      // Only "a/<path> b/<path>" is an edit of one file. A rename names two
      // paths; it is kept as a section whose path matches no expected file.
      const plain = line === `diff --git a/${path} b/${path}`;
      current = { path: plain ? path : `not a plain edit: ${line}`, removed: [], added: [] };
      sections.push(current);
      inHunk = false;
    } else if (current && line.startsWith('@@')) {
      inHunk = true;
    } else if (current && inHunk && line.startsWith('-')) {
      current.removed.push(line.slice(1));
    } else if (current && inHunk && line.startsWith('+')) {
      current.added.push(line.slice(1));
    }
    // Before the first "@@" of a section ("index", "--- ", "+++ ") and context
    // lines inside a hunk are not changes.
  }
  return sections;
}

type LineClass = 'blank' | 'comment' | 'log' | 'code';

// An added log line carries a fixed message and nothing else. No backslash, so
// no Java unicode escape can hide code inside the string.
const ADDED_LOG =
  /^Log\.[diwe]\((?:TAG|NativePurchasesPlugin\.TAG), "[^"\\]*"(?: \+ billingResult\.getResponseCode\(\))?\);$/;

/** Classifies one changed Java line (without its leading "-" or "+"). */
function classify(line: string, side: 'removed' | 'added'): LineClass {
  const t = line.trim();
  if (t === '') return 'blank';
  // Java decodes \u escapes before it sees comments, so an added comment with
  // a backslash could end itself and carry code: count it as code.
  if (t.startsWith('//') && (side === 'removed' || !t.includes('\\'))) return 'comment';
  if (side === 'removed') {
    // One statement: a vendor line that logs and then does something else is code.
    return t.startsWith('Log.') && t.endsWith(');') && countOf(t, ';') === 1 ? 'log' : 'code';
  }
  return ADDED_LOG.test(t) ? 'log' : 'code';
}

/** The trimmed code lines of one side of a section. */
function codeLines(lines: string[], side: 'removed' | 'added'): string[] {
  return lines.filter((l) => classify(l, side) === 'code').map((l) => l.trim());
}

function countOf(text: string, needle: string): number {
  let n = 0;
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) n++;
  return n;
}

/** True when every needle is found, each after the end of the previous one. */
function inOrder(text: string, needles: string[]): boolean {
  let from = 0;
  for (const needle of needles) {
    const at = text.indexOf(needle, from);
    if (at < 0) return false;
    from = at + needle.length;
  }
  return true;
}

/**
 * True when `run` appears as consecutive lines of `text`, comparing trimmed
 * lines and skipping blank ones. Order alone is not enough for a block: a
 * closing brace moved a few lines down keeps the order and changes what the
 * block guards.
 */
function hasRun(text: string, run: string[]): boolean {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '');
  for (let i = 0; i + run.length <= lines.length; i++) {
    if (run.every((line, k) => lines[i + k] === line)) return true;
  }
  return false;
}

/** The text between two markers that must each occur exactly once, in that order. */
function sliceBetween(text: string, start: string, end: string): string {
  const message = `the plugin's structure changed: expected "${start}" and "${end}" once each, in order`;
  expect(countOf(text, start), message).toBe(1);
  expect(countOf(text, end), message).toBe(1);
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  expect(b > a, message).toBe(true);
  return text.slice(a, b);
}

/** The trimmed lines of `text` that mention `word`, whatever its letter case. */
function linesMentioning(text: string, word: string): string[] {
  const wanted = word.toLowerCase();
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.toLowerCase().includes(wanted));
}

/**
 * What stands between `prefix` and `suffix` when `line` is exactly
 * prefix + value + suffix and the value holds no quote; null otherwise.
 */
function between(line: string, prefix: string, suffix: string): string | null {
  if (!line.startsWith(prefix) || !line.endsWith(suffix)) return null;
  if (line.length < prefix.length + suffix.length) return null;
  const value = line.slice(prefix.length, line.length - suffix.length);
  return value.includes("'") || value.includes('"') ? null : value;
}

/** `line` without the comma that follows it in a list. */
function withoutComma(line: string): string {
  return line.endsWith(',') ? line.slice(0, -1) : line;
}

/** The run of lowercase hex digits at the start of `s`. */
function hexRun(s: string): string {
  let i = 0;
  while (i < s.length && '0123456789abcdef'.includes(s.charAt(i))) i++;
  return s.slice(0, i);
}

/**
 * Checks that two paths name the same patched install directory and that its
 * hash prefix belongs to `hash`. Returns the problem, or null when they agree.
 */
function segmentProblem(gradlePath: string, swiftPath: string, hash: string): string | null {
  const segmentOf = (path: string) => path.split('/').filter((s) => s.startsWith(SEGMENT_PREFIX));
  const g = segmentOf(gradlePath);
  const s = segmentOf(swiftPath);
  const [first] = g;
  if (first === undefined || g.length !== 1 || s.length !== 1) {
    return 'each path needs exactly one patched segment';
  }
  if (first !== s[0]) return 'the two paths name different install directories';
  const prefix = hexRun(first.slice(SEGMENT_PREFIX.length));
  if (prefix.length < 32) return 'the hash in the directory name is too short';
  if (!hash.startsWith(prefix)) return 'the directory name carries another hash';
  return null;
}

/** The hash pnpm-lock.yaml records for PACKAGE under "patchedDependencies:". */
function lockedHash(lock: string): string {
  const lines = lock.split('\n');
  const top = lines.indexOf('patchedDependencies:');
  expect(top, HASH_MISMATCH).toBeGreaterThanOrEqual(0);
  for (let i = top + 1; lines[i]?.startsWith(' '); i++) {
    if (lines[i]?.trim() === `'${PACKAGE}':`) {
      const next = (lines[i + 1] ?? '').trim();
      expect(
        next.startsWith('hash: '),
        `the line after ${PACKAGE} under patchedDependencies is not "hash: …" — ` +
          'the lockfile layout changed: update lockedHash in this gate',
      ).toBe(true);
      return next.slice('hash: '.length);
    }
  }
  throw new Error(`${PACKAGE} is not under patchedDependencies: ${HASH_MISMATCH}`);
}

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

// ---- getPurchases() and its failed-query flag --------------------------------

// The field the app reads to tell a list that could not be read from an empty
// one. The variable that holds the flag in Java has the same name, so every
// mention of the word is one of the patch's own lines.
const QUERY_FAILED = 'queryFailed';
const GET_PURCHASES = 'public void getPurchases(PluginCall call) {';
const AFTER_GET_PURCHASES = 'public void manageSubscriptions(PluginCall call) {';

// The flag, and the one place the result is built: the field is added only
// when the flag is set, right after the purchases and before the call resolves.
const QUERY_FAILED_RESULT = [
  'AtomicBoolean queryFailed = new AtomicBoolean(false);',
  'Runnable maybeFinish = () -> {',
  'int remaining = pendingQueries.decrementAndGet();',
  'Log.d(TAG, "Pending purchase queries remaining: " + remaining);',
  'if (remaining <= 0 && finished.compareAndSet(false, true)) {',
  'JSObject result = new JSObject();',
  'result.put("purchases", allPurchases);',
  'if (queryFailed.get()) {',
  'result.put("queryFailed", true);',
  '}',
  'Log.d(TAG, "Returning " + allPurchases.length() + " purchases");',
  'closeBillingClient();',
  'call.resolve(result);',
  '}',
  '};',
];

/**
 * The end of one query's callback, from the last purchase it gathers: the
 * branch for an answer that is not OK (or has no list) and the catch both set
 * the flag, and the finally still finishes the call.
 */
function queryFailedBranches(kind: 'In-app' | 'Subscription'): string[] {
  const label = kind === 'In-app' ? 'in-app' : 'subscription';
  return [
    'synchronized (allPurchases) {',
    'allPurchases.put(purchaseData);',
    '}',
    '}',
    '} else {',
    `Log.d(TAG, "${kind} purchase query failed: " + billingResult.getDebugMessage());`,
    'queryFailed.set(true);',
    '}',
    '} catch (Exception ex) {',
    `Log.d(TAG, "Error processing ${label} purchase query: " + ex.getMessage());`,
    'queryFailed.set(true);',
    '} finally {',
    'maybeFinish.run();',
    '}',
  ];
}

/**
 * What is wrong with getPurchases()'s failed-query flag in the plugin's Java
 * text; empty when it is as the patch writes it. Seven mentions: the
 * declaration, the read, the field, and the four places that set it.
 */
function queryFailedProblems(java: string): string[] {
  const a = java.indexOf(GET_PURCHASES);
  const b = java.indexOf(AFTER_GET_PURCHASES);
  if (countOf(java, GET_PURCHASES) !== 1 || countOf(java, AFTER_GET_PURCHASES) !== 1 || b < a) {
    return ["the plugin's structure changed: getPurchases() is not where this gate looks"];
  }
  const body = java.slice(a, b);
  const problems: string[] = [];
  if (!hasRun(body, QUERY_FAILED_RESULT)) {
    problems.push('the result does not carry queryFailed exactly when the flag is set');
  }
  for (const kind of ['In-app', 'Subscription'] as const) {
    if (!hasRun(body, queryFailedBranches(kind))) {
      problems.push(`the ${kind} query does not set the flag in its failure branch and its catch`);
    }
  }
  if (countOf(body, 'queryFailed.set(') !== 4) problems.push('the flag is set somewhere else');
  if (countOf(body, `"${QUERY_FAILED}"`) !== 1) problems.push('the field is written elsewhere');
  if (countOf(java, QUERY_FAILED) !== 7 || countOf(body, QUERY_FAILED) !== 7) {
    problems.push('queryFailed is named outside these lines');
  }
  if (countOf(java.toLowerCase(), QUERY_FAILED.toLowerCase()) !== countOf(java, QUERY_FAILED)) {
    problems.push('queryFailed is spelled in another letter case');
  }
  return problems;
}

/** The files among `files` (path to text) that name `word` in any letter case. */
function filesNaming(files: Record<string, string>, word: string): string[] {
  return Object.keys(files)
    .filter((path) => linesMentioning(files[path] ?? '', word).length > 0)
    .sort();
}

// The pass's product id as the app declares it. The patch must name this
// same id, so the id the app buys is the one the plugin leaves unacknowledged.
const CLUB_PASS_PRODUCT_ID = clubPassIdOf(read(STORE_CALLS));
const SHORT_PASS_PRODUCT_ID = clubPassIdOf(read(STORE_CALLS), 'SHORT_PASS_PRODUCT_ID');
const WEEK_PASS_PRODUCT_ID = clubPassIdOf(read(STORE_CALLS), 'WEEK_PASS_PRODUCT_ID');
const ACK_RULE = `return purchase.getProducts().contains(EXPLICIT_ACK_PRODUCT_ID) || purchase.getProducts().contains("${SHORT_PASS_PRODUCT_ID}") || purchase.getProducts().contains("${WEEK_PASS_PRODUCT_ID}");`;

function patchHash(): string {
  return createHash('sha256').update(readFileSync(PATCH)).digest('hex');
}

/** True for the two statements `cap sync` writes per plugin in capacitor.settings.gradle. */
function isGeneratedGradleLine(line: string): boolean {
  if (between(line, "include ':", "'") !== null) return true;
  const assign = "').projectDir = new File('";
  const at = line.indexOf(assign);
  if (at < 0) return false;
  // "project(':name')" and ".projectDir = new File('path')", each a plain value.
  return (
    between(line.slice(0, at + 2), "project(':", "')") !== null &&
    between(line.slice(at + 2), ".projectDir = new File('", "')") !== null
  );
}

/**
 * The plugin's directory as each native project names it, from the text of
 * capacitor.settings.gradle and Package.swift. Throws when either is not what
 * `cap sync` writes:
 * - Gradle: besides blank lines and comments, every line is an include or a
 *   projectDir assignment in the generated form, so no other statement can
 *   re-point a project; and the plugin is named on its two lines only.
 * - Swift: the plugin's package is named on its two lines only, and its
 *   npm name appears in no other path (a second, unnamed package).
 * - Neither holds a backslash. `cap sync` writes every path with forward
 *   slashes, so a backslash could only be an escape, and an escape can spell
 *   a name so that the checks above do not see it.
 */
function nativePathsOf(gradleText: string, swiftText: string): { gradle: string; swift: string } {
  const stale = (why: string) => new Error(`${NATIVE_STALE} (${why})`);
  if (gradleText.includes('\\') || swiftText.includes('\\')) {
    throw stale('a backslash in a generated native file');
  }

  for (const line of gradleText.split('\n').map((l) => l.trim())) {
    if (line === '' || line.startsWith('//')) continue;
    if (!isGeneratedGradleLine(line)) throw stale(`not a generated Gradle line: ${line}`);
  }
  const gradleLines = linesMentioning(gradleText, GRADLE_PROJECT);
  const [include = '', projectDir = ''] = gradleLines;
  if (gradleLines.length !== 2)
    throw stale(`Gradle names the plugin on ${gradleLines.length} lines`);
  if (include !== GRADLE_INCLUDE) throw stale(`unexpected Gradle line: ${include}`);
  const gradle = between(projectDir, GRADLE_DIR_PREFIX, "')");
  if (gradle === null || gradle === '') throw stale(`unexpected Gradle line: ${projectDir}`);

  const swiftLines = linesMentioning(swiftText, SWIFT_PACKAGE);
  const [packageLine = '', productLine = ''] = swiftLines;
  if (swiftLines.length !== 2)
    throw stale(`Package.swift names the plugin on ${swiftLines.length} lines`);
  if (withoutComma(productLine) !== SWIFT_PRODUCT)
    throw stale(`unexpected Swift line: ${productLine}`);
  const swift = between(withoutComma(packageLine), SWIFT_PATH_PREFIX, '")');
  if (swift === null || swift === '') throw stale(`unexpected Swift line: ${packageLine}`);
  const npmNamed = linesMentioning(swiftText, SWIFT_NPM_NAME);
  if (npmNamed.length !== 1)
    throw stale(`Package.swift has ${npmNamed.length} paths to the plugin`);

  return { gradle, swift };
}

function nativePaths(): { gradle: string; swift: string } {
  return nativePathsOf(read(GRADLE), read(SWIFT));
}

/** The root of the installed plugin's Android sources (every source set). */
function installedSrcRoot(): string {
  return join(resolve(dirname(GRADLE), nativePaths().gradle), ANDROID_SRC);
}

function installedJava(): string {
  return read(join(installedSrcRoot(), PLUGIN_JAVA));
}

interface Entry {
  name: string;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
}

type Lister = (path: string) => Entry[];

const listDir: Lister = (path) => readdirSync(path, { withFileTypes: true });

/**
 * Every file under `dir` that `keep` accepts, as sorted paths relative to it.
 * A symbolic link is refused: what it points at would go unread.
 */
function filesUnder(
  dir: string,
  keep: (path: string) => boolean,
  list: Lister = listDir,
  prefix = '',
): string[] {
  const found: string[] = [];
  for (const entry of list(prefix === '' ? dir : join(dir, prefix))) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isSymbolicLink())
      throw new Error(`a symbolic link among the plugin sources: ${path}`);
    if (entry.isDirectory()) found.push(...filesUnder(dir, keep, list, path));
    else if (keep(path)) found.push(path);
  }
  return found.sort();
}

/**
 * Every Java or Kotlin source under `dir`, as sorted paths relative to it.
 * Other files (a .DS_Store left by a file browser) are not sources.
 */
function sourceFiles(dir: string, list: Lister = listDir): string[] {
  return filesUnder(dir, (path) => path.endsWith('.java') || path.endsWith('.kt'), list);
}

/** The root of the installed plugin package (android/, ios/, dist/ and the rest). */
function installedPackageRoot(): string {
  return resolve(dirname(SWIFT), nativePaths().swift);
}

/** The product id that `text` (adRemoval.ts) declares as a plain literal, once. */
function adRemovalIdOf(text: string): string {
  const declaration = 'export const AD_REMOVAL_PRODUCT_ID = ';
  const wrong = (what: string) =>
    new Error(
      `src/monetization/adRemoval.ts: AD_REMOVAL_PRODUCT_ID ${what}. This gate expects ` +
        `one line "${declaration}'<id>';" — if the declaration was only reformatted, ` +
        'update adRemovalIdOf in this gate',
    );
  const lines = linesMentioning(text, 'AD_REMOVAL_PRODUCT_ID =');
  if (lines.length !== 1) throw wrong('is not declared exactly once');
  const id = between(lines[0] ?? '', `${declaration}'`, "';");
  if (id === null || id === '') throw wrong('is not a plain literal');
  return id;
}

/** The product id that `text` (storeCalls.ts) declares as a plain literal, once. */
function clubPassIdOf(
  text: string,
  constant:
    | 'CLUB_PASS_PRODUCT_ID'
    | 'SHORT_PASS_PRODUCT_ID'
    | 'WEEK_PASS_PRODUCT_ID' = 'CLUB_PASS_PRODUCT_ID',
): string {
  const declaration = `export const ${constant} = `;
  const wrong = (what: string) =>
    new Error(
      `src/club/pass/native/storeCalls.ts: ${constant} ${what}. This gate expects ` +
        `one line "${declaration}'<id>';" — if the declaration was only reformatted, ` +
        'update clubPassIdOf in this gate',
    );
  const lines = linesMentioning(text, `${constant} =`);
  if (lines.length !== 1) throw wrong('is not declared exactly once');
  const id = between(lines[0] ?? '', `${declaration}'`, "';");
  if (id === null || id === '') throw wrong('is not a plain literal');
  return id;
}

/**
 * How often a source names the two calls that settle a purchase, and how
 * many unicode escapes it holds (Java decodes them before anything else, so
 * one can spell a name the counts would not see).
 */
function mentions(text: string): { acknowledge: number; consume: number; escapes: number } {
  return {
    acknowledge: countOf(text, 'acknowledgePurchase'),
    consume: countOf(text, 'consumeAsync'),
    escapes: countOf(text, '\\u'),
  };
}

/** The id of the one product the app already sells, read from its source. */
function adRemovalProductId(): string {
  expect(
    existsSync(AD_REMOVAL),
    'src/monetization/adRemoval.ts moved: update AD_REMOVAL in this gate',
  ).toBe(true);
  return adRemovalIdOf(read(AD_REMOVAL));
}

// ---- the gate ---------------------------------------------------------------

describe('A. the workspace registers the patch and the lockfile carries its hash', () => {
  it('pnpm-workspace.yaml registers the patch', () => {
    const lines = read(WORKSPACE)
      .split('\n')
      .map((l) => l.trim());
    expect(lines).toContain(`'${PACKAGE}': patches/@capgo__native-purchases@8.6.4.patch`);
  });

  it('the patch file hashes to the hash pnpm-lock.yaml records for it', () => {
    expect(patchHash(), HASH_MISMATCH).toBe(lockedHash(read(LOCK)));
  });

  it('every patch_hash of the package in pnpm-lock.yaml is that hash', () => {
    const lock = read(LOCK);
    const hash = lockedHash(lock);
    let seen = 0;
    for (const marker of [`${PACKAGE}(patch_hash=`, 'version: 8.6.4(patch_hash=']) {
      for (let i = lock.indexOf(marker); i >= 0; i = lock.indexOf(marker, i + 1)) {
        const start = i + marker.length;
        expect(lock.slice(start, lock.indexOf(')', start)), HASH_MISMATCH).toBe(hash);
        seen++;
      }
    }
    expect(seen, HASH_MISMATCH).toBeGreaterThanOrEqual(2);
  });
});

describe('B. the native projects build the patched copy', () => {
  it('Gradle and Package.swift name the plugin on the generated lines and nowhere else', () => {
    const { gradle, swift } = nativePaths();
    expect(gradle, NATIVE_STALE).not.toBe('');
    expect(swift, NATIVE_STALE).not.toBe('');
  });

  it('both name the same install directory, whose name carries the patch hash', () => {
    const { gradle, swift } = nativePaths();
    expect(segmentProblem(gradle, swift, patchHash()), NATIVE_STALE).toBeNull();
  });

  it('both directories exist and are the same package', () => {
    const { gradle, swift } = nativePaths();
    const gradleDir = resolve(dirname(GRADLE), gradle);
    const swiftDir = resolve(dirname(SWIFT), swift);
    expect(existsSync(gradleDir) && statSync(gradleDir).isDirectory(), NATIVE_STALE).toBe(true);
    expect(existsSync(swiftDir) && statSync(swiftDir).isDirectory(), NATIVE_STALE).toBe(true);
    expect(gradleDir, NATIVE_STALE).toBe(join(swiftDir, 'android'));
    expect(existsSync(join(gradleDir, ANDROID_SRC, PLUGIN_JAVA)), NATIVE_STALE).toBe(true);
  });
});

describe('C. the patch changes purchase behaviour only for the Club House pass', () => {
  const sections = parsePatch(read(PATCH));
  const section = (path: string) => {
    const found = sections.find((s) => s.path === path);
    if (!found) throw new Error(`the patch has no section for ${path}`);
    return found;
  };

  it('the patch touches the Android and iOS plugin files and nothing else', () => {
    expect(sections.map((s) => s.path)).toEqual([JAVA_FILE, SWIFT_FILE]);
  });

  // These lines are the whole of what the patch changes besides log text and
  // comments. Any other code line added to or removed from the patch fails
  // here and has to be written into this list, where a reviewer reads it.
  it('in Java, the only code it changes is the explicit-acknowledge rule for the pass and the failed-query flag', () => {
    const java = section(JAVA_FILE);
    expect(codeLines(java.removed, 'removed')).toEqual([
      'if (action == PurchaseAction.ACKNOWLEDGE) {',
    ]);
    expect(codeLines(java.added, 'added')).toEqual([
      // The pass waits for the app's explicit acknowledge (section D).
      `private static final String EXPLICIT_ACK_PRODUCT_ID = "${CLUB_PASS_PRODUCT_ID}";`,
      'private static boolean requiresExplicitAck(Purchase purchase) {',
      ACK_RULE,
      '}',
      'if (requiresExplicitAck(purchase)) {',
      'action = PurchaseAction.NONE;',
      '}',
      'if (requiresExplicitAck(purchase)) {',
      '} else if (action == PurchaseAction.ACKNOWLEDGE) {',
      // getPurchases() reports a failed query (section E).
      'AtomicBoolean queryFailed = new AtomicBoolean(false);',
      'if (queryFailed.get()) {',
      `result.put("${QUERY_FAILED}", true);`,
      '}',
      'queryFailed.set(true);',
      'queryFailed.set(true);',
      'queryFailed.set(true);',
      'queryFailed.set(true);',
    ]);
  });

  // Changing the id here and in the patch together would keep the list above
  // green while the real product went back to being acknowledged on its own.
  // The canon mentions the ad removal's id too, so the id is held to the
  // sentence that names what the Club House sells ("商品 ID" = product id), and
  // kept apart from the ad removal, which must go on being acknowledged.
  it('pins all three distinct pass ids to their documented terms and excludes banner removal', () => {
    const terms = [
      ['7 日パス', WEEK_PASS_PRODUCT_ID],
      ['30 日パス', SHORT_PASS_PRODUCT_ID],
      ['年間パス', CLUB_PASS_PRODUCT_ID],
    ] as const;
    expect(new Set(terms.map(([, id]) => id)).size).toBe(3);
    for (const [term, id] of terms) {
      expect(read(CANON), CANON_PHRASE).toContain('**' + term + '**（`' + id + '`）');
      expect(adRemovalProductId()).not.toBe(id);
    }
  });

  it('in Swift, it only rewrites three print messages', () => {
    const swift = section(SWIFT_FILE);
    for (const line of swift.removed) {
      const t = line.trim();
      expect(t.startsWith('print(') && t.endsWith(')'), t).toBe(true);
    }
    expect(swift.added.map((l) => l.trim())).toEqual([
      'print("purchaseProduct completed; handling verification status")',
      'print("purchaseProduct failed with code \\((error as NSError).code)")',
      'print("Manually finishing transaction")',
    ]);
  });
});

describe('D. the installed plugin has the rule where it decides and acts', () => {
  // The rule: three ids, and a helper that looks for it among the purchase's
  // products and does nothing else.
  it('declares the pass product id and the helper as written', () => {
    const java = installedJava();
    expect(
      hasRun(java, [
        `private static final String EXPLICIT_ACK_PRODUCT_ID = "${CLUB_PASS_PRODUCT_ID}";`,
        'private static boolean requiresExplicitAck(Purchase purchase) {',
        ACK_RULE,
        '}',
        'private void handlePurchase(Purchase purchase, PluginCall purchaseCall) {',
      ]),
    ).toBe(true);
    // The declaration and the helper's one use; the helper and its two callers.
    expect(countOf(java, 'EXPLICIT_ACK_PRODUCT_ID')).toBe(2);
    expect(countOf(java, 'requiresExplicitAck')).toBe(3);
  });

  // One unbroken run from the decision to the end of the switch that acts on
  // it: the override sits right after the decision, nothing reassigns the
  // action before the switch, and each branch does what the vendor wrote.
  it('the purchase listener overrides the decision, then acts on it as before', () => {
    const body = sliceBetween(
      installedJava(),
      'private void handlePurchase(Purchase purchase, PluginCall purchaseCall) {',
      'private void acknowledgePurchase(String purchaseToken) {',
    );
    expect(
      hasRun(body, [
        'PurchaseAction action = PurchaseActionDecider.decide(isConsumable, purchase);',
        'if (requiresExplicitAck(purchase)) {',
        'action = PurchaseAction.NONE;',
        '}',
        'AccountIdentifiers accountIdentifiers = purchase.getAccountIdentifiers();',
        'String purchaseAccountId = accountIdentifiers != null ? accountIdentifiers.getObfuscatedAccountId() : null;',
        'Log.d(TAG, "Purchase account identifier present: " + (purchaseAccountId != null ? "[REDACTED]" : "none"));',
        'switch (action) {',
        'case CONSUME:',
        'Log.d(TAG, "Purchase flagged as consumable, consuming...");',
        'ConsumeParams consumeParams = ConsumeParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build();',
        'billingClient.consumeAsync(consumeParams, this::onConsumeResponse);',
        'break;',
        'case ACKNOWLEDGE:',
        'if (autoAcknowledge) {',
        'Log.d(TAG, "Purchase not acknowledged, auto-acknowledging...");',
        'acknowledgePurchase(purchase.getPurchaseToken());',
        '} else {',
        'Log.d(TAG, "Purchase not acknowledged, but auto-acknowledge is disabled. Developer must manually acknowledge.");',
        '}',
        'break;',
        'case NONE:',
        'default:',
        'Log.d(TAG, "No additional purchase handling required");',
        'break;',
        '}',
      ]),
    ).toBe(true);
    expect(countOf(body, 'acknowledgePurchase')).toBe(1);
    expect(countOf(body, 'consumeAsync')).toBe(1);
  });

  it('restorePurchases skips the pass before its one acknowledge', () => {
    const body = sliceBetween(
      installedJava(),
      'private void handlePurchases(BillingResult billingResult, List<Purchase> purchases) {',
      'private void onConsumeResponse(',
    );
    expect(
      hasRun(body, [
        'for (Purchase purchase : purchases) {',
        'Log.d(TAG, "Processing purchase");',
        'Log.d(TAG, "Purchase state: " + purchase.getPurchaseState());',
        'if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {',
        'PurchaseAction action = PurchaseActionDecider.decide(false, purchase);',
        'if (requiresExplicitAck(purchase)) {',
        'Log.d(TAG, "Purchase needs an explicit acknowledge, skipping");',
        '} else if (action == PurchaseAction.ACKNOWLEDGE) {',
        'Log.d(TAG, "Purchase not acknowledged, acknowledging");',
        'acknowledgePurchase(purchase.getPurchaseToken());',
        '} else {',
        'Log.d(TAG, "Purchase already acknowledged, skipping consume");',
        '}',
        '}',
        '}',
      ]),
    ).toBe(true);
    expect(countOf(body, 'acknowledgePurchase')).toBe(1);
    expect(countOf(body, 'consumeAsync')).toBe(0);
  });

  // Bare names, so the spelling of a call does not matter (a method reference,
  // a space before the bracket, another argument), and no unicode escape, so a
  // name cannot be written in a way the count does not see. A harmless escape
  // in a vendor comment or string trips this too: read it, do not work around
  // it. A call built by reflection would still pass here; in the patch it is a
  // code line, which section C refuses. A new mention in a later plugin
  // version would be a place that could acknowledge the pass without being
  // asked; a new version also means a new patch file name, so this is re-read
  // then.
  it('names acknowledge and consume a known number of times, in the plugin file only', () => {
    const java = installedJava();
    // 13 = the patch's own comment (1), the two automatic calls pinned above
    // (2), the private method they call (5: its name, its log line, the
    // parameter object twice, the library call) and the plugin method the app
    // calls (5, the same five). 2 = the automatic consume pinned above and
    // the plugin method the app calls.
    expect(mentions(java)).toEqual({ acknowledge: 13, consume: 2, escapes: 0 });
    expect(countOf(java, 'acknowledgePurchase(purchase.getPurchaseToken())')).toBe(2);
    expect(countOf(java, 'billingClient.acknowledgePurchase(')).toBe(2);
    expect(countOf(java, 'billingClient.consumeAsync(')).toBe(2);

    // The plugin's other Android sources, in any source set: these two files,
    // which name neither.
    const others = sourceFiles(installedSrcRoot()).filter((file) => file !== PLUGIN_JAVA);
    expect(others).toEqual([
      'main/java/ee/forgr/nativepurchases/ProductPayloadMapper.java',
      'main/java/ee/forgr/nativepurchases/PurchaseActionDecider.java',
    ]);
    for (const file of others) {
      expect(mentions(read(join(installedSrcRoot(), file))), file).toEqual({
        acknowledge: 0,
        consume: 0,
        escapes: 0,
      });
    }
  });
});

describe('E. getPurchases() says when a query failed', () => {
  // Unpatched, a query Play answers with a failure (or whose answer throws
  // while it is read) only logs, and the call resolves as if the list were
  // empty. The patch adds the flag; the call still resolves with what was
  // gathered, and callers that do not read the field see no change.
  it('sets the flag in both failure branches and both catches, and adds the field only under it', () => {
    expect(queryFailedProblems(installedJava())).toEqual([]);
  });

  // Every file of the installed package, Java, Swift, the web build and the
  // type definitions alike: only the Android plugin file names the field, so
  // iOS and the web never answer it and the app cannot be reading a field
  // some other code writes.
  // android/build is left out: Gradle writes the compiled plugin there, from
  // the sources read here, and only once the app has been built.
  it('no other file of the plugin names the field', () => {
    const root = installedPackageRoot();
    const gradleOutput = join(root, 'android');
    const list: Lister = (path) =>
      listDir(path).filter((entry) => !(path === gradleOutput && entry.name === 'build'));
    const files: Record<string, string> = {};
    for (const path of filesUnder(root, () => true, list)) files[path] = read(join(root, path));
    expect(filesNaming(files, QUERY_FAILED)).toEqual([JAVA_FILE]);
  });
});

// ---- F. the helpers can fail ----------------------------------------------

describe('queryFailedProblems', () => {
  // Each change below is one way the installed text could drift; each must
  // be reported. The installed text itself is the starting point, so the
  // samples are what the gate really reads.
  const java = installedJava();
  const once = (text: string, from: string, to: string) => {
    expect(countOf(text, from), from).toBe(1);
    return text.replace(from, to);
  };
  const IN_APP_FAILED = '"In-app purchase query failed: " + billingResult.getDebugMessage());';
  const SUBS_CATCH = '"Error processing subscription purchase query: " + ex.getMessage());';
  const FLAG_SET = '\n                            queryFailed.set(true);';
  const CATCH_SET = '\n                        queryFailed.set(true);';

  it('accepts the installed text', () => {
    expect(queryFailedProblems(java)).toEqual([]);
  });

  it('reports a failure branch or a catch that does not set the flag', () => {
    expect(queryFailedProblems(once(java, `${IN_APP_FAILED}${FLAG_SET}`, IN_APP_FAILED))).toContain(
      'the In-app query does not set the flag in its failure branch and its catch',
    );
    expect(queryFailedProblems(once(java, `${SUBS_CATCH}${CATCH_SET}`, SUBS_CATCH))).toContain(
      'the Subscription query does not set the flag in its failure branch and its catch',
    );
  });

  it('reports a field added whatever the flag says, or one never added', () => {
    const always = once(
      java,
      'if (queryFailed.get()) {\n                        result.put("queryFailed", true);\n                    }',
      'result.put("queryFailed", queryFailed.get());',
    );
    expect(queryFailedProblems(always)).toContain(
      'the result does not carry queryFailed exactly when the flag is set',
    );
    const never = once(java, 'result.put("queryFailed", true);', '');
    expect(queryFailedProblems(never)).toContain(
      'the result does not carry queryFailed exactly when the flag is set',
    );
  });

  it('reports the flag cleared, or the name used outside getPurchases()', () => {
    const cleared = once(
      java,
      'maybeFinish.run();\n                    }\n                });\n            }\n\n            if (querySubs) {',
      'maybeFinish.run();\n                    }\n                });\n            }\n            queryFailed.set(false);\n\n            if (querySubs) {',
    );
    expect(queryFailedProblems(cleared)).toContain('the flag is set somewhere else');
    const outside = once(
      java,
      AFTER_GET_PURCHASES,
      `${AFTER_GET_PURCHASES}\n        Log.d(TAG, "queryFailed");`,
    );
    expect(queryFailedProblems(outside)).toContain('queryFailed is named outside these lines');
    expect(queryFailedProblems(`${java}\n// QUERYFAILED`)).toContain(
      'queryFailed is spelled in another letter case',
    );
    expect(queryFailedProblems(once(java, GET_PURCHASES, 'void getPurchases() {'))).toEqual([
      "the plugin's structure changed: getPurchases() is not where this gate looks",
    ]);
  });
});

describe('filesNaming', () => {
  it('finds every file that names a word, in any letter case', () => {
    const files = {
      'android/A.java': 'result.put("queryFailed", true);',
      'dist/plugin.js': 'const x = r.QUERYFAILED;',
      'ios/B.swift': 'print("nothing")',
    };
    expect(filesNaming(files, 'queryFailed')).toEqual(['android/A.java', 'dist/plugin.js']);
    expect(filesNaming({ 'ios/B.swift': 'print("x")' }, 'queryFailed')).toEqual([]);
  });
});

describe('parsePatch', () => {
  const sample = [
    'diff --git a/x/A.java b/x/A.java',
    'index 1..2 100644',
    '--- a/x/A.java',
    '+++ b/x/A.java',
    '@@ -1,3 +1,3 @@',
    ' context();',
    '-old();',
    '+new();',
    '--- not a header inside a hunk',
    'diff --git a/y/B.swift b/y/B.swift',
    '--- a/y/B.swift',
    '+++ b/y/B.swift',
    '@@ -1 +1 @@',
    '+added()',
  ].join('\n');

  it('splits sections and ignores headers and context', () => {
    expect(parsePatch(sample)).toEqual([
      { path: 'x/A.java', removed: ['old();', '-- not a header inside a hunk'], added: ['new();'] },
      { path: 'y/B.swift', removed: [], added: ['added()'] },
    ]);
  });

  it('does not take a rename for an edit of the new path', () => {
    const [renamed] = parsePatch('diff --git a/x/Old.java b/x/A.java\nrename from x/Old.java');
    expect(renamed?.path).not.toBe('x/A.java');
  });
});

describe('classify', () => {
  it('knows blanks and comments', () => {
    expect(classify('   ', 'added')).toBe('blank');
    expect(classify('    // a note', 'added')).toBe('comment');
    expect(classify('    // \\u000a evil();', 'added')).toBe('code');
  });

  it('accepts only fixed-message added log lines', () => {
    expect(classify('        Log.d(TAG, "Consuming purchase");', 'added')).toBe('log');
    expect(
      classify(
        'Log.i(NativePurchasesPlugin.TAG, "OK, code: " + billingResult.getResponseCode());',
        'added',
      ),
    ).toBe('log');
    expect(classify('Log.d(TAG, "x" + purchase.getPurchaseToken());', 'added')).toBe('code');
    expect(classify('Log.d(TAG, "x"); acknowledgePurchase(t);', 'added')).toBe('code');
    expect(classify('Log.d(TAG, "a\\"b");', 'added')).toBe('code');
    expect(classify('closeBillingClient();', 'added')).toBe('code');
  });

  it('treats any removed vendor log line as log', () => {
    expect(classify('Log.d(TAG, "Token: " + purchase.getPurchaseToken());', 'removed')).toBe('log');
    expect(classify('Log.d(TAG, "x"); doWork();', 'removed')).toBe('code');
    expect(classify('if (x) {', 'removed')).toBe('code');
  });
});

describe('inOrder, hasRun and countOf', () => {
  it('finds needles only in order', () => {
    expect(inOrder('a b c', ['a', 'b', 'c'])).toBe(true);
    expect(inOrder('a c b', ['a', 'b', 'c'])).toBe(false);
    expect(inOrder('a b', ['a', 'z'])).toBe(false);
  });

  it('wants a block as consecutive lines, whatever the indentation and blank lines', () => {
    const block = ['decide();', 'if (pass) {', 'action = NONE;', '}'];
    expect(hasRun('  decide();\n\n    if (pass) {\n  action = NONE;\n}\nswitch (a) {', block)).toBe(
      true,
    );
    // The closing brace moved below the switch: same lines, same order, another meaning.
    expect(hasRun('decide();\nif (pass) {\naction = NONE;\nswitch (a) {\n}\n}', block)).toBe(false);
    expect(hasRun('decide();\nother();\nif (pass) {\naction = NONE;\n}', block)).toBe(false);
    expect(hasRun('decide();\nif (pass) {\naction = NONE;', block)).toBe(false);
  });

  it('counts non-overlapping occurrences', () => {
    expect(countOf('f( f( g(', 'f(')).toBe(2);
    expect(countOf('nothing', 'f(')).toBe(0);
    expect(countOf('aaa', 'aa')).toBe(1);
  });
});

describe('sliceBetween', () => {
  it('returns the text from the start marker up to the end marker', () => {
    expect(sliceBetween('a START b END c', 'START', 'END')).toBe('START b ');
  });

  it('fails when a marker is missing, repeated or out of order', () => {
    expect(() => sliceBetween('a b END', 'START', 'END')).toThrow();
    expect(() => sliceBetween('START x START y END', 'START', 'END')).toThrow();
    expect(() => sliceBetween('START x END y END', 'START', 'END')).toThrow();
    expect(() => sliceBetween('END x START', 'START', 'END')).toThrow();
  });
});

describe('linesMentioning, between and withoutComma', () => {
  it('finds every line that mentions a word, whatever its case and quotes', () => {
    const text = [
      "include ':my-plugin'",
      "  project(':my-plugin').projectDir = new File('a')",
      'project(":My-Plugin").projectDir = new File("b")',
      'other()',
    ].join('\n');
    expect(linesMentioning(text, 'my-plugin')).toEqual([
      "include ':my-plugin'",
      "project(':my-plugin').projectDir = new File('a')",
      'project(":My-Plugin").projectDir = new File("b")',
    ]);
    expect(linesMentioning(text, 'absent')).toEqual([]);
  });

  it('takes a value only from a line of exactly the expected form', () => {
    const prefix = "dir = new File('";
    expect(between("dir = new File('../a/b')", prefix, "')")).toBe('../a/b');
    expect(between("dir = new File('../a/b') // old", prefix, "')")).toBeNull();
    expect(between("// dir = new File('../a/b')", prefix, "')")).toBeNull();
    expect(between("dir = new File('a') + new File('b')", prefix, "')")).toBeNull();
    expect(between('dir = new File("../a/b")', prefix, "')")).toBeNull();
    // A prefix and a suffix that would have to share a character.
    expect(between("x'", "x'", "'")).toBeNull();
    // An unclosed line.
    expect(between("dir = new File('../a/b", prefix, "')")).toBeNull();
  });

  it('drops the one comma that ends a list entry', () => {
    expect(withoutComma('.package(name: "A", path: "p"),')).toBe('.package(name: "A", path: "p")');
    expect(withoutComma('.package(name: "A", path: "p")')).toBe('.package(name: "A", path: "p")');
  });
});

describe('nativePathsOf', () => {
  const gradle = (extra: string[] = [], own = "new File('../x/@capgo/native-purchases/android')") =>
    [
      '// DO NOT EDIT THIS FILE! IT IS GENERATED',
      "include ':capacitor-android'",
      "project(':capacitor-android').projectDir = new File('../core/android')",
      '',
      "include ':capgo-native-purchases'",
      `project(':capgo-native-purchases').projectDir = ${own}`,
      ...extra,
    ].join('\n');
  const swift = (extra: string[] = [], comma = '') =>
    [
      '    dependencies: [',
      '        .package(name: "CapacitorShare", path: "../share"),',
      `        .package(name: "CapgoNativePurchases", path: "../x/@capgo/native-purchases")${comma}`,
      ...extra,
      '    ],',
      '                .product(name: "CapacitorShare", package: "CapacitorShare"),',
      `                .product(name: "CapgoNativePurchases", package: "CapgoNativePurchases")${comma}`,
    ].join('\n');

  it('reads the two paths from generated files, with or without list commas', () => {
    expect(nativePathsOf(gradle(), swift())).toEqual({
      gradle: '../x/@capgo/native-purchases/android',
      swift: '../x/@capgo/native-purchases',
    });
    expect(nativePathsOf(gradle(), swift([], ','))).toEqual({
      gradle: '../x/@capgo/native-purchases/android',
      swift: '../x/@capgo/native-purchases',
    });
  });

  // Each case names the check that has to catch it, so none passes for
  // another reason.
  const FORM = /not a generated Gradle line/;
  const THREE = /on 3 lines/;

  it('refuses a second Gradle line for the plugin, however it is written', () => {
    const old = '../old/android';
    const cases: [string, RegExp][] = [
      [`project(":capgo-native-purchases").projectDir = new File("${old}")`, FORM],
      [`project(':capgo-native-purchases').setProjectDir(new File('${old}'))`, FORM],
      [`project(':capgo-native-purchases').projectDir = new File('${old}')`, THREE],
      [`// project(':capgo-native-purchases').projectDir = new File('${old}')`, THREE],
    ];
    for (const [line, why] of cases) {
      expect(() => nativePathsOf(gradle([line]), swift()), line).toThrow(why);
    }
  });

  it('refuses a Gradle statement that is not an include or a projectDir assignment', () => {
    for (const line of [
      "def np = ':capgo-' + 'native-purchases'",
      "project(np).projectDir = new File('../old/android')",
      "rootProject.children.each { it.projectDir = new File('../old/android') }",
      "include ':x'; project(':x').projectDir = new File('../old/android')",
    ]) {
      expect(() => nativePathsOf(gradle([line]), swift()), line).toThrow(FORM);
    }
  });

  it("refuses the plugin's own Gradle lines in another form or order", () => {
    const own: [string, RegExp][] = [
      ['new File("../x/@capgo/native-purchases/android")', FORM],
      ["new File('../x/@capgo' + '/native-purchases/android')", FORM],
      ["new File('')", /unexpected Gradle line/],
    ];
    for (const [value, why] of own) {
      expect(() => nativePathsOf(gradle([], value), swift()), value).toThrow(why);
    }
    const swapped = [
      "project(':capgo-native-purchases').projectDir = new File('../x/@capgo/native-purchases/android')",
      "include ':capgo-native-purchases'",
    ].join('\n');
    expect(() => nativePathsOf(swapped, swift())).toThrow(/unexpected Gradle line/);
  });

  it('refuses a backslash in either file', () => {
    // A Groovy or Swift escape would spell the name so that no line "names" it.
    const BACKSLASH = /a backslash in a generated native file/;
    expect(() =>
      nativePathsOf(
        gradle([
          "project(':capgo-native\\u002dpurchases').projectDir = new File('../old/android')",
        ]),
        swift(),
      ),
    ).toThrow(BACKSLASH);
    expect(() =>
      nativePathsOf(
        gradle(),
        swift(['        .package(path: "../old/@capgo/native\\u{2d}purchases"),'], ','),
      ),
    ).toThrow(BACKSLASH);
  });

  it('refuses a second Swift package for the plugin, named or not', () => {
    const cases: [string, RegExp][] = [
      ['        .package(name: "CapgoNativePurchases", path: "../old"),', THREE],
      ['        // .package(name: "CapgoNativePurchases", path: "../old")', THREE],
      ['        .package(path: "../old/@capgo/native-purchases"),', /2 paths to the plugin/],
    ];
    for (const [line, why] of cases) {
      expect(() => nativePathsOf(gradle(), swift([line], ',')), line).toThrow(why);
    }
  });

  it('refuses a Swift line in another form, or a missing product line', () => {
    const lines = swift().split('\n');
    const withLine = (from: string, to: string) =>
      lines.map((l) => (l.includes(from) ? to : l)).join('\n');
    const SWIFT_FORM = /unexpected Swift line/;
    const cases: [string, string, RegExp][] = [
      [
        '.package(name: "Capgo',
        '.package(name: "CapgoNativePurchases", path: "../x/@capgo/native-purchases" + "")',
        SWIFT_FORM,
      ],
      ['.package(name: "Capgo', '.package(name: "CapgoNativePurchases", path: "")', SWIFT_FORM],
      [
        '.product(name: "Capgo',
        '.product(name: "CapgoNativePurchases", package: "CapgoNativePurchases", moduleAliases: [:])',
        SWIFT_FORM,
      ],
      ['.product(name: "Capgo', '', /on 1 lines/],
    ];
    for (const [from, to, why] of cases) {
      expect(() => nativePathsOf(gradle(), withLine(from, to)), to).toThrow(why);
    }
  });
});

describe('sourceFiles', () => {
  const entry = (name: string, kind: 'file' | 'dir' | 'link' = 'file') => ({
    name,
    isDirectory: () => kind === 'dir',
    isSymbolicLink: () => kind === 'link',
  });
  const tree: Record<string, ReturnType<typeof entry>[]> = {
    '/src': [entry('main', 'dir'), entry('debug', 'dir'), entry('.DS_Store')],
    '/src/main': [entry('java', 'dir'), entry('kotlin', 'dir'), entry('AndroidManifest.xml')],
    '/src/main/java': [entry('B.java'), entry('A.java'), entry('notes.txt')],
    '/src/main/kotlin': [entry('K.kt')],
    '/src/debug': [entry('D.java')],
  };
  const list = (path: string) => tree[path] ?? [];

  it('lists Java and Kotlin sources in every directory, sorted, and nothing else', () => {
    expect(sourceFiles('/src', list)).toEqual([
      'debug/D.java',
      'main/java/A.java',
      'main/java/B.java',
      'main/kotlin/K.kt',
    ]);
  });

  it('refuses a symbolic link', () => {
    const linked = (path: string) => (path === '/src/debug' ? [entry('L', 'link')] : list(path));
    expect(() => sourceFiles('/src', linked)).toThrow();
    expect(() => filesUnder('/src', () => true, linked)).toThrow();
  });

  it('lists every file when asked for all of them', () => {
    expect(filesUnder('/src', () => true, list)).toEqual([
      '.DS_Store',
      'debug/D.java',
      'main/AndroidManifest.xml',
      'main/java/A.java',
      'main/java/B.java',
      'main/java/notes.txt',
      'main/kotlin/K.kt',
    ]);
  });
});

describe('mentions', () => {
  it('counts the bare names however they are called, and unicode escapes', () => {
    const text = [
      'acknowledgePurchase(token);',
      'client.acknowledgePurchase (params, listener);',
      'billingClient.consumeAsync(params, this::onConsumeResponse);',
      '// \\u0061cknowledgePurchase(token);',
    ].join('\n');
    expect(mentions(text)).toEqual({ acknowledge: 2, consume: 1, escapes: 1 });
    expect(mentions('nothing here')).toEqual({ acknowledge: 0, consume: 0, escapes: 0 });
  });
});

describe('adRemovalIdOf', () => {
  it('reads the id declared as a plain literal', () => {
    expect(adRemovalIdOf("// x\nexport const AD_REMOVAL_PRODUCT_ID = 'remove_ads';\n")).toBe(
      'remove_ads',
    );
  });

  it('refuses a second declaration, a computed value and an empty id', () => {
    const line = "export const AD_REMOVAL_PRODUCT_ID = 'remove_ads';";
    expect(() => adRemovalIdOf(`${line}\n${line}`)).toThrow();
    expect(() => adRemovalIdOf(`${line}\nAD_REMOVAL_PRODUCT_ID = 'other';`)).toThrow();
    expect(() => adRemovalIdOf('export const AD_REMOVAL_PRODUCT_ID = OTHER_ID;')).toThrow();
    expect(() => adRemovalIdOf("export const AD_REMOVAL_PRODUCT_ID = '';")).toThrow();
    expect(() => adRemovalIdOf('const nothing = 1;')).toThrow();
  });
});

describe('clubPassIdOf', () => {
  it('reads the id declared as a plain literal', () => {
    expect(clubPassIdOf("// x\nexport const CLUB_PASS_PRODUCT_ID = 'pass_x';\n")).toBe('pass_x');
  });

  it('refuses a second declaration, a computed value and an empty id', () => {
    const line = "export const CLUB_PASS_PRODUCT_ID = 'pass_x';";
    expect(() => clubPassIdOf(`${line}\n${line}`)).toThrow();
    expect(() => clubPassIdOf(`${line}\nCLUB_PASS_PRODUCT_ID = 'other';`)).toThrow();
    expect(() => clubPassIdOf('export const CLUB_PASS_PRODUCT_ID = OTHER_ID;')).toThrow();
    expect(() => clubPassIdOf("export const CLUB_PASS_PRODUCT_ID = '';")).toThrow();
    expect(() => clubPassIdOf("export const AD_REMOVAL_PRODUCT_ID = 'pass_x';")).toThrow();
  });
});

describe('lockedHash', () => {
  const entry = (name: string, hash: string) => [
    `  '${name}':`,
    `    hash: ${hash}`,
    '    path: patches/x.patch',
  ];

  it('reads the hash recorded for the package under patchedDependencies', () => {
    const lock = [
      'lockfileVersion: 9',
      '',
      'patchedDependencies:',
      ...entry('other@1.0.0', 'aaa'),
      ...entry(PACKAGE, 'bbb'),
      '',
      'importers:',
      ...entry(PACKAGE, 'ccc'),
    ].join('\n');
    expect(lockedHash(lock)).toBe('bbb');
  });

  it('fails when the block, the package or its hash is missing', () => {
    expect(() => lockedHash('importers:\n')).toThrow();
    expect(() =>
      lockedHash(['patchedDependencies:', ...entry('other@1.0.0', 'aaa')].join('\n')),
    ).toThrow();
    expect(() =>
      lockedHash(['patchedDependencies:', `  '${PACKAGE}':`, '    path: x'].join('\n')),
    ).toThrow();
  });
});

describe('segmentProblem', () => {
  const hash = 'ab'.repeat(32);
  const dir = (hex: string) =>
    `../node_modules/.pnpm/${SEGMENT_PREFIX}${hex}_ffff/node_modules/@capgo/native-purchases`;

  it('accepts one matching directory in both paths', () => {
    expect(
      segmentProblem(`${dir(hash.slice(0, 46))}/android`, dir(hash.slice(0, 46)), hash),
    ).toBeNull();
  });

  it('rejects a short prefix, another hash and different directories', () => {
    expect(segmentProblem(dir(hash.slice(0, 20)), dir(hash.slice(0, 20)), hash)).toMatch(
      /too short/,
    );
    const other = 'cd'.repeat(23);
    expect(segmentProblem(dir(other), dir(other), hash)).toMatch(/another hash/);
    expect(segmentProblem(dir(hash.slice(0, 46)), dir(hash.slice(0, 40)), hash)).toMatch(
      /different/,
    );
    expect(segmentProblem('../plain/path', dir(hash.slice(0, 46)), hash)).toMatch(/exactly one/);
  });
});
