/**
 * What our patch of the purchase plugin changes, and that the apps build it.
 *
 * `patches/@capgo__native-purchases@8.6.4.patch` does two things to the
 * vendor plugin: it rewrites log lines so no purchase token, order id or
 * transaction reaches the device log, and on Android it stops the plugin
 * from acknowledging (or consuming) a purchase of the Club House pass on its
 * own. The pass is acknowledged only when the app calls acknowledgePurchase()
 * after its server has applied the purchase; an automatic acknowledge would
 * keep the money even when the server never saw the purchase.
 *
 * No test runs that Java code: the plugin has no unit tests of its own and
 * the web build never loads it. This gate pins the text of the files that
 * decide what ships; whether the patched plugin behaves as written is a
 * device check (patches/README.md). It reads:
 * A. pnpm-workspace.yaml registers the patch, and the patch file hashes to
 *    the hash pnpm-lock.yaml records for it, everywhere it records one;
 * B. the Android and iOS projects point at the installed copy built from
 *    that hash (the directory name carries it), on the only lines of those
 *    files that mention the plugin, so a stale native project cannot build
 *    the old plugin;
 * C. the patch changes code only in the lines listed here, so a reviewer
 *    reads every behavioural change in this file, and the product id in it
 *    is the pass the canon sells, not the ad removal;
 * D. the installed Java has those lines as unbroken blocks, from the
 *    decision through every branch that acts on it, and the names that
 *    acknowledge or consume occur a known number of times.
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
// The pass's product id. The app-side constant does not exist yet; when it
// does (src/club/pass/native/storeCalls.ts), this gate reads it from that
// file with fs and compares, instead of repeating the literal. Until then the
// literal is held to the canon's sentence that names the product, and kept
// apart from the one product the app already sells (section C).
const CLUB_PASS_PRODUCT_ID = 'club_pass_12m';

const SEGMENT_PREFIX = '@capgo+native-purchases@8.6.4_patch_hash=';
const JAVA_ROOT = 'src/main/java';
const PLUGIN_JAVA = 'ee/forgr/nativepurchases/NativePurchasesPlugin.java';
const JAVA_FILE = `android/${JAVA_ROOT}/${PLUGIN_JAVA}`;
const SWIFT_FILE = 'ios/Sources/NativePurchasesPlugin/NativePurchasesPlugin.swift';

// The lines `cap sync` writes for the plugin. Each native file mentions it on
// exactly these two lines; a third line, however it is spelled, could point
// the build somewhere else (Gradle uses the last assignment).
const GRADLE_PROJECT = 'capgo-native-purchases';
const GRADLE_INCLUDE = "include ':capgo-native-purchases'";
const GRADLE_DIR_PREFIX = "project(':capgo-native-purchases').projectDir = new File('";
const SWIFT_PACKAGE = 'CapgoNativePurchases';
const SWIFT_PATH_PREFIX = '.package(name: "CapgoNativePurchases", path: "';
const SWIFT_PRODUCT = '.product(name: "CapgoNativePurchases", package: "CapgoNativePurchases")';

const HASH_MISMATCH =
  'the patch file and pnpm-lock.yaml disagree — regenerate with "pnpm patch" / ' +
  '"pnpm patch-commit" (see patches/README.md); do not edit either by hand';
const NATIVE_STALE =
  'run "pnpm install --frozen-lockfile"; if it still fails, the patch changed without ' +
  'regenerating the native files — run "pnpm exec cap sync" in apps/simple-games and ' +
  'commit capacitor.settings.gradle and Package.swift with the patch';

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
      expect(next.startsWith('hash: '), HASH_MISMATCH).toBe(true);
      return next.slice('hash: '.length);
    }
  }
  throw new Error(`${PACKAGE} is not under patchedDependencies: ${HASH_MISMATCH}`);
}

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

function patchHash(): string {
  return createHash('sha256').update(readFileSync(PATCH)).digest('hex');
}

/** The plugin's directory as each native project names it. */
function nativePaths(): { gradle: string; swift: string } {
  const gradleLines = linesMentioning(read(GRADLE), GRADLE_PROJECT);
  const swiftLines = linesMentioning(read(SWIFT), SWIFT_PACKAGE);
  const [include = '', projectDir = ''] = gradleLines;
  const [packageLine = '', productLine = ''] = swiftLines;
  expect(gradleLines, `${NATIVE_STALE} (lines naming the plugin in Gradle)`).toHaveLength(2);
  expect(swiftLines, `${NATIVE_STALE} (lines naming the plugin in Package.swift)`).toHaveLength(2);
  expect(include, NATIVE_STALE).toBe(GRADLE_INCLUDE);
  expect(withoutComma(productLine), NATIVE_STALE).toBe(SWIFT_PRODUCT);
  const gradle = between(projectDir, GRADLE_DIR_PREFIX, "')");
  const swift = between(withoutComma(packageLine), SWIFT_PATH_PREFIX, '")');
  if (gradle === null || swift === null) {
    throw new Error(`${NATIVE_STALE} (the plugin's path line is not the generated one)`);
  }
  return { gradle, swift };
}

/** The root of the installed plugin's Java sources. */
function installedJavaRoot(): string {
  return join(resolve(dirname(GRADLE), nativePaths().gradle), JAVA_ROOT);
}

function installedJava(): string {
  return read(join(installedJavaRoot(), PLUGIN_JAVA));
}

/**
 * Every Java or Kotlin source under `dir`, as sorted paths relative to it.
 * Other files (a .DS_Store left by a file browser) are not sources.
 */
function sourceFiles(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...sourceFiles(dir, path));
    else if (path.endsWith('.java') || path.endsWith('.kt')) found.push(path);
  }
  return found.sort();
}

/** The id of the one product the app already sells, read from its source. */
function adRemovalProductId(): string {
  const declaration = 'export const AD_REMOVAL_PRODUCT_ID = ';
  const lines = linesMentioning(read(AD_REMOVAL), declaration);
  expect(lines, 'adRemoval.ts declares AD_REMOVAL_PRODUCT_ID once').toHaveLength(1);
  const id = between(lines[0] ?? '', `${declaration}'`, "';");
  if (id === null || id === '') throw new Error('AD_REMOVAL_PRODUCT_ID is not a plain literal');
  return id;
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
    expect(existsSync(join(gradleDir, JAVA_ROOT, PLUGIN_JAVA)), NATIVE_STALE).toBe(true);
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
  it('in Java, the only code it changes is the explicit-acknowledge rule for the pass', () => {
    const java = section(JAVA_FILE);
    expect(codeLines(java.removed, 'removed')).toEqual([
      'if (action == PurchaseAction.ACKNOWLEDGE) {',
    ]);
    expect(codeLines(java.added, 'added')).toEqual([
      `private static final String EXPLICIT_ACK_PRODUCT_ID = "${CLUB_PASS_PRODUCT_ID}";`,
      'private static boolean requiresExplicitAck(Purchase purchase) {',
      'return purchase.getProducts().contains(EXPLICIT_ACK_PRODUCT_ID);',
      '}',
      'if (requiresExplicitAck(purchase)) {',
      'action = PurchaseAction.NONE;',
      '}',
      'if (requiresExplicitAck(purchase)) {',
      '} else if (action == PurchaseAction.ACKNOWLEDGE) {',
    ]);
  });

  // Changing the id here and in the patch together would keep the list above
  // green while the real product went back to being acknowledged on its own.
  // The canon mentions the ad removal's id too, so the id is held to the
  // sentence that names what the Club House sells ("商品 ID" = product id), and
  // kept apart from the ad removal, which must go on being acknowledged.
  it('the product id in the patch is the pass the canon sells, not the ad removal', () => {
    expect(read(CANON)).toContain(`商品 ID \`${CLUB_PASS_PRODUCT_ID}\``);
    expect(adRemovalProductId()).not.toBe(CLUB_PASS_PRODUCT_ID);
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
  // The rule: one id, and a helper that looks for it among the purchase's
  // products and does nothing else.
  it('declares the pass product id and the helper as written', () => {
    const java = installedJava();
    expect(
      hasRun(java, [
        `private static final String EXPLICIT_ACK_PRODUCT_ID = "${CLUB_PASS_PRODUCT_ID}";`,
        'private static boolean requiresExplicitAck(Purchase purchase) {',
        'return purchase.getProducts().contains(EXPLICIT_ACK_PRODUCT_ID);',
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

  // Bare names, so no spelling of a call slips past (an alias, a space before
  // the bracket, another argument). A new mention in a later plugin version
  // would be a place that could acknowledge the pass without being asked; a
  // new version also means a new patch file name, so this is re-read then.
  it('names acknowledge and consume a known number of times, in the plugin file only', () => {
    const java = installedJava();
    // 13 = the patch's own comment (1), the two automatic calls pinned above
    // (2), the private method they call (5: its name, its log line, the
    // parameter object twice, the library call) and the plugin method the app
    // calls (5, the same five).
    expect(countOf(java, 'acknowledgePurchase')).toBe(13);
    expect(countOf(java, 'acknowledgePurchase(purchase.getPurchaseToken())')).toBe(2);
    expect(countOf(java, 'billingClient.acknowledgePurchase(')).toBe(2);
    // The automatic consume pinned above and the plugin method the app calls.
    expect(countOf(java, 'consumeAsync')).toBe(2);
    expect(countOf(java, 'billingClient.consumeAsync(')).toBe(2);

    // The plugin's other Java sources: these two files, which name neither.
    const others = sourceFiles(installedJavaRoot()).filter((file) => file !== PLUGIN_JAVA);
    expect(others).toEqual([
      'ee/forgr/nativepurchases/ProductPayloadMapper.java',
      'ee/forgr/nativepurchases/PurchaseActionDecider.java',
    ]);
    for (const file of others) {
      const text = read(join(installedJavaRoot(), file));
      expect(countOf(text, 'acknowledgePurchase') + countOf(text, 'consumeAsync'), file).toBe(0);
    }
  });
});

// ---- E. the helpers can fail ----------------------------------------------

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
  });

  it('drops the one comma that ends a list entry', () => {
    expect(withoutComma('.package(name: "A", path: "p"),')).toBe('.package(name: "A", path: "p")');
    expect(withoutComma('.package(name: "A", path: "p")')).toBe('.package(name: "A", path: "p")');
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
