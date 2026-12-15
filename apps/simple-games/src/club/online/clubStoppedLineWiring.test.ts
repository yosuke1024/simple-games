/**
 * A stopped Club's sentence is an explanation of a refused action, not a status
 * (club-online-play.md section 1; managed-clubs.md chapter 9
 * 「止まった操作をしたときの説明だけ」). It is shown only in the alert of the
 * screen where the server's club-stopped refusal arrived, never as a standing
 * line on the Play tab, the shell or anywhere else.
 *
 * Club supplies the sentence through clubStoppedText on the launch context, so
 * Nearby never names a Club key. This gate keeps the key, its text, the reader
 * calls and the server's code in the few files that carry that one route.
 * Only non-test `*.ts` / `*.tsx` sources are read.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalogs as onlineCatalogs } from './i18n';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const KEY = 'clubMatchPaused';
const READER = 'clubStoppedText';

/** A call of the reader, plain or optional; the type and the producer are `name: (` and do not match. */
const READER_CALL = /\bclubStoppedText\s*(?:\?\.)?\(/;
/** The shared translator called with a literal Club key. */
const T_CLUB_KEY = /\bt\(\s*['"`]club[A-Z]/;
/**
 * `translate(locale, 'club…')`: the locale comes first and may itself be a call, with up to two
 * levels of parentheses (`pick(getLocale())`).
 */
const TRANSLATE_CLUB_KEY =
  /\btranslate\(\s*(?:[^,()]|\((?:[^()]|\([^()]*\))*\))+,\s*['"`]club[A-Z]/;
/** The server's code as a string literal; comments name it bare. */
const QUOTED_CODE = /['"`]club-stopped['"`]/;
/** A call of the round's reason reader, plain or optional. */
const REFUSAL_TEXT_CALL = /\brefusalText\s*(?:\?\.)?\(/;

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

const sources: Source[] = sourceFiles(SRC).map((file) => ({
  path: relative(SRC, file).split(sep).join('/'),
  text: readFileSync(file, 'utf8'),
}));

function pathsWhere(test: (text: string) => boolean): string[] {
  return sources
    .filter((s) => test(s.text))
    .map((s) => s.path)
    .sort();
}

function textOf(path: string): string {
  const found = sources.find((s) => s.path === path);
  if (!found) throw new Error(`missing source: ${path}`);
  return found.text;
}

describe('the stopped-Club sentence reaches screens only through clubStoppedText', () => {
  it('reads the app sources', () => {
    expect(sources.some((s) => s.path === 'nearby/onlineRound.ts')).toBe(true);
    expect(sources.some((s) => s.path === 'club/online/api.ts')).toBe(true);
    expect(sources.some((s) => s.path.includes('.test.'))).toBe(false);
  });

  it('the key is named only by its catalog, its one producer and the gate list', () => {
    expect(pathsWhere((text) => text.includes(KEY))).toEqual([
      'club/online/api.ts',
      'club/online/i18n.ts',
      'i18n/highRiskKeys.ts',
    ]);
    expect(textOf('club/online/api.ts').split(KEY).length - 1).toBe(1);
  });

  it('the sentence text lives only in its catalog', () => {
    const texts = Object.values(onlineCatalogs).map((c) => c.clubMatchPaused);
    expect(texts).toHaveLength(14);
    const found = texts.map((sentence) => ({
      sentence,
      files: pathsWhere((text) => text.includes(sentence)),
    }));
    expect(found.filter((f) => f.files.join() !== 'club/online/i18n.ts')).toEqual([]);
  });

  it('only the two Nearby readers call clubStoppedText', () => {
    expect(pathsWhere((text) => READER_CALL.test(text))).toEqual([
      'nearby/onlineRound.ts',
      'nearby/remote/RemotePanel.tsx',
    ]);
    expect(pathsWhere((text) => text.includes(READER))).toEqual([
      'club/online/api.ts',
      'nearby/onlineRound.ts',
      'nearby/remote/RemotePanel.tsx',
      'ui/clubOnlineBridge.ts',
    ]);
  });

  it('Nearby never passes a literal Club key to the shared translator', () => {
    const nearby = sources.filter((s) => s.path.startsWith('nearby/'));
    expect(nearby.length).toBeGreaterThan(0);
    expect(
      nearby
        .filter((s) => T_CLUB_KEY.test(s.text) || TRANSLATE_CLUB_KEY.test(s.text))
        .map((s) => s.path)
        .sort(),
    ).toEqual([]);
  });

  it("the server's code is read only where its answer arrives or is shown", () => {
    expect(pathsWhere((text) => QUOTED_CODE.test(text))).toEqual([
      'nearby/onlineRound.ts',
      'nearby/remote/RemotePanel.tsx',
      'nearby/remote/signaling.ts',
      'ui/clubOnlineBridge.ts',
    ]);
  });

  it('only the screens that show the alert read the reason', () => {
    // The definition in onlineRound.ts has the same shape as a call.
    const found = pathsWhere((text) => REFUSAL_TEXT_CALL.test(text));
    expect(found).toEqual([
      'nearby/GroupRoot.tsx',
      'nearby/NearbyRoot.tsx',
      'nearby/onlineRound.ts',
    ]);
    // Every reader but the definition calls it exactly once.
    const readers = found.filter((path) => path !== 'nearby/onlineRound.ts');
    expect(readers).toEqual(['nearby/GroupRoot.tsx', 'nearby/NearbyRoot.tsx']);
    const everyCall = new RegExp(REFUSAL_TEXT_CALL.source, 'g');
    for (const root of readers) {
      expect(textOf(root).match(everyCall) ?? [], root).toHaveLength(1);
    }
    expect(pathsWhere((text) => text.includes('publicRefusal'))).toEqual([
      'nearby/remote/RemotePanel.tsx',
      'nearby/remote/plugin.ts',
      'nearby/remoteGate.ts',
    ]);
  });

  it('each pattern matches a planted hit and misses a near-miss', () => {
    const cases: [RegExp, string, string][] = [
      [READER_CALL, 'x.clubStoppedText?.(l)', 'clubStoppedText: (l) =>'],
      [READER_CALL, 'context.clubStoppedText(locale)', 'clubStoppedTextual(locale)'],
      [T_CLUB_KEY, "t('clubMatchPaused')", "t('remoteX')"],
      [T_CLUB_KEY, 't(`clubOnlineError`)', "t('clubhouse')"],
      [T_CLUB_KEY, "t(\n    'clubMatchPaused')", "t(\n    'remoteX')"],
      [
        TRANSLATE_CLUB_KEY,
        "translate(locale, 'clubOnlineError')",
        "translate(locale, 'remoteError')",
      ],
      [
        TRANSLATE_CLUB_KEY,
        "translate(locale,\n    'clubOnlineError')",
        "translate(locale,\n    'remoteError')",
      ],
      [
        TRANSLATE_CLUB_KEY,
        "translate(getLocale(), 'clubOnlineNoCredits')",
        "translate(getLocale(), 'remoteError')",
      ],
      [
        TRANSLATE_CLUB_KEY,
        "translate(pick(getLocale()), 'clubOnlineNoCredits')",
        "translate(pick(getLocale()), 'remoteError')",
      ],
      [QUOTED_CODE, "'club-stopped'", 'club-stopped'],
      [QUOTED_CODE, '"club-stopped"', "'club-stopped-soon'"],
      [QUOTED_CODE, '`club-stopped`', '`club-stopped-soon`'],
      [REFUSAL_TEXT_CALL, 'round.refusalText?.(locale)', 'refusalTextual(locale)'],
      [REFUSAL_TEXT_CALL, 'round.refusalText (locale)', 'readonly refusalText: string'],
    ];
    for (const [pattern, hit, miss] of cases) {
      expect(pattern.test(hit), `${String(pattern)} should match ${hit}`).toBe(true);
      expect(pattern.test(miss), `${String(pattern)} should miss ${miss}`).toBe(false);
    }
  });
});
