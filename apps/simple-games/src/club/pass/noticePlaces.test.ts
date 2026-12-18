/**
 * The owner's expiry notice lives in the Club House only (managed-clubs.md
 * chapter 9 「期限のお知らせ」: "Core の画面(ホーム・ゲーム画面・設定)には出さない").
 * Nothing renders it outside `src/club/`, so no source file outside that folder
 * names its strings or its parts. The one exception is the high-risk key list,
 * which names the keys to gate their translations.
 *
 * Only `*.ts` / `*.tsx` sources are read, and tests are skipped: the translation
 * gate's approval record (`src/i18n/gateRecord.json`, filled when the pass
 * strings are approved) is keyed by key name and must not trip this.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const NAMES = ['clubPassEndsSoon', 'clubPassEnded', 'OwnerExpiryLine', 'expiryNotice'] as const;
const ALLOWED = new Set(['i18n/highRiskKeys.ts']);

interface Source {
  /** Relative to src/, with forward slashes. */
  path: string;
  text: string;
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

/** Each file outside src/club that names the notice, with the names it uses. */
function offenders(sources: readonly Source[]): string[] {
  const found: string[] = [];
  for (const { path, text } of sources) {
    if (path.startsWith('club/') || ALLOWED.has(path)) continue;
    const named = NAMES.filter((name) => text.includes(name));
    if (named.length > 0) found.push(`${path}: ${named.join(', ')}`);
  }
  return found;
}

const sources: Source[] = sourceFiles(SRC).map((file) => ({
  path: relative(SRC, file).split(sep).join('/'),
  text: readFileSync(file, 'utf8'),
}));

describe('the expiry notice stays in the Club House', () => {
  it('reads the app sources, the Club House among them', () => {
    expect(sources.some((s) => s.path === 'club/pass/notice.ts')).toBe(true);
    expect(sources.some((s) => s.path === 'app/registry.ts')).toBe(true);
    expect(sources.some((s) => s.path.endsWith('.test.ts'))).toBe(false);
  });

  it('is named by no source outside src/club except the high-risk key list', () => {
    expect(offenders(sources)).toEqual([]);
  });

  it('catches a planted mention outside src/club, and only there', () => {
    expect(
      offenders([
        { path: 'ui/screens/HomeScreen.tsx', text: "t('clubPassEnded')" },
        { path: 'ui/screens/SettingsScreen.tsx', text: '<OwnerExpiryLine text="x" />' },
        { path: 'club/ui/ClubRoot.tsx', text: "t('clubPassEndsSoon')" },
        { path: 'i18n/highRiskKeys.ts', text: "'clubPassEndsSoon'" },
      ]),
    ).toEqual([
      'ui/screens/HomeScreen.tsx: clubPassEnded',
      'ui/screens/SettingsScreen.tsx: OwnerExpiryLine',
    ]);
  });
});

/**
 * notice.ts is pure, and the notice is the same in both builds
 * (chapter 9 「期限のお知らせ」: the Web Club House shows the same row): the date
 * logic imports only the copy's type, and neither it nor the row reads the build or
 * the platform, sets a timer or makes a request.
 */
const IMPORT = /^\s*import\s[^;]*?from\s*'([^']+)'/gm;
const FORBIDDEN: readonly [string, RegExp][] = [
  ['import.meta.env', /import\.meta\.env/],
  ['Capacitor', /\bCapacitor\b/],
  ['fetch', /\bfetch\b/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['setTimeout', /\bsetTimeout\b/],
  ['setInterval', /\bsetInterval\b/],
  ['localStorage', /\blocalStorage\b/],
];

function importsOf(text: string): string[] {
  return [...text.matchAll(IMPORT)].map((m) => m[0].replace(/\s+/g, ' ').trim());
}
function forbiddenIn(text: string): string[] {
  return FORBIDDEN.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}
const source = (path: string) => sources.find((s) => s.path === path)!.text;

describe('the notice logic is pure and the same in both builds', () => {
  it('notice.ts imports nothing but the type of the device copy', () => {
    expect(importsOf(source('club/pass/notice.ts'))).toEqual([
      "import type { ManagedClubOwner } from '@/storage/schemas'",
    ]);
  });

  it('the row imports nothing but its icon', () => {
    expect(importsOf(source('club/ui/OwnerExpiryLine.tsx'))).toEqual([
      "import { IconChevronRight } from '@/ui/components/icons'",
    ]);
  });

  it.each(['club/pass/notice.ts', 'club/ui/OwnerExpiryLine.tsx'])(
    '%s reads no build flag or platform, sets no timer and makes no request',
    (path) => {
      expect(forbiddenIn(source(path))).toEqual([]);
    },
  );

  it('catches a planted import and a planted build check', () => {
    expect(
      importsOf(
        "import type { ManagedClubOwner } from '@/storage/schemas';\nimport { loadManagedOwner } from '../storage/connections';",
      ),
    ).toHaveLength(2);
    expect(forbiddenIn("if (import.meta.env.MODE === 'web') return null;")).toEqual([
      'import.meta.env',
    ]);
  });
});
