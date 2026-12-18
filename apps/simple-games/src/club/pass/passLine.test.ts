import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OwnerSpace } from '../api/managed';
import { passLineKey, passPurchaseInThisBuild } from './passLine';
import type { PassesView } from './passesApi';

const platform = vi.hoisted(() => ({ native: false }));
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => 'android', isNativePlatform: () => platform.native },
}));

const owner: OwnerSpace['owner'] = {
  id: 'o_one',
  plan: 'trial',
  validUntil: null,
  status: 'active',
};
const enabled = (sales: 'open' | 'ended', purchasable: boolean): PassesView => ({
  kind: 'enabled',
  sales,
  purchasable,
  products: { ios: 'product_one', android: 'product_one' },
  binding: '0F8D2C34-5A6B-4C7D-8E9F-0A1B2C3D4E5F',
  owner,
});

afterEach(() => {
  platform.native = false;
  vi.unstubAllEnvs();
});

describe('passLineKey (managed-clubs.md chapter 9 「売るもの」 and 「販売を終えるとき」)', () => {
  // [answer, view, Web build (cannot buy here), native build (can buy here)]
  it.each<[string, PassesView | null, string | null, string | null]>([
    ['not yet answered, or the read failed', null, null, null],
    ['a service without passes', { kind: 'unavailable' }, null, null],
    ['sales ended', enabled('ended', false), 'clubPassSalesEnded', 'clubPassSalesEnded'],
    // The validator never lets this through; the order keeps the lines exclusive anyway.
    [
      'sales ended, said purchasable',
      enabled('ended', true),
      'clubPassSalesEnded',
      'clubPassSalesEnded',
    ],
    ['sales open, purchasable', enabled('open', true), 'clubPassWebNote', null],
    ['sales open, not purchasable now', enabled('open', false), null, null],
  ])('%s', (_case, view, web, native) => {
    expect(passLineKey(view, false)).toBe(web);
    expect(passLineKey(view, true)).toBe(native);
  });
});

describe('passPurchaseInThisBuild', () => {
  it('is false in the Web build even on a native platform', () => {
    vi.stubEnv('MODE', 'web');
    platform.native = true;
    expect(passPurchaseInThisBuild()).toBe(false);
  });
  it('is false in a browser running the app build', () => {
    vi.stubEnv('MODE', 'production');
    platform.native = false;
    expect(passPurchaseInThisBuild()).toBe(false);
  });
  it('is true in the app build on a native platform', () => {
    vi.stubEnv('MODE', 'production');
    platform.native = true;
    expect(passPurchaseInThisBuild()).toBe(true);
  });
});

/**
 * Every import of a source, static, side-effect or dynamic, each with whether it
 * is type-only. Comments are taken out first so a mention in prose is not read.
 */
function imports(text: string): { from: string; typeOnly: boolean }[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const found: { from: string; typeOnly: boolean }[] = [];
  for (const match of code.matchAll(/\bimport\s+(type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g))
    found.push({ from: match[2]!, typeOnly: match[1] !== undefined });
  for (const match of code.matchAll(/\bimport\s*['"]([^'"]+)['"]/g))
    found.push({ from: match[1]!, typeOnly: false });
  for (const match of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]/g))
    found.push({ from: match[1]!, typeOnly: false });
  for (const match of code.matchAll(/\bexport\s+[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g))
    found.push({ from: match[1]!, typeOnly: false });
  return found;
}
/** The native purchase code: the store plugin and the pass's native folder. */
const native = (from: string) =>
  /(^|\/)pass\/native(\/|$)|^\.\/native(\/|$)|native-purchases/.test(from);

describe('the pass line stays out of the purchase code (both builds load it)', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const read = (path: string) => readFileSync(resolve(here, path), 'utf8');

  it('the line decides from the build and the pass state only: no React, storage, fetch or purchase', () => {
    expect(imports(read('passLine.ts'))).toEqual([
      { from: '@capacitor/core', typeOnly: false },
      { from: './passesApi', typeOnly: true },
    ]);
  });
  it('the owner screen imports nothing of the native purchase code', () => {
    const screen = imports(read('../ui/ManagedScreen.tsx')).map((i) => i.from);
    expect(screen).toContain('./useManagedPass');
    expect(screen.filter(native)).toEqual([]);
    const hook = imports(read('../ui/useManagedPass.ts')).map((i) => i.from);
    expect(hook).toContain('../pass/passLine');
    expect(hook).toContain('../pass/loadNative');
    expect(hook.filter(native)).toEqual([]);
    expect(imports(read('../ui/ManagedPassSection.tsx')).filter((i) => native(i.from))).toEqual([]);
  });
  it('only the pass state machine opens the loader among the screens', () => {
    const ui = resolve(here, '..', 'ui');
    const openers = readdirSync(ui)
      .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
      .filter((name) =>
        imports(readFileSync(join(ui, name), 'utf8')).some((i) =>
          /(^|\/)pass\/loadNative$/.test(i.from),
        ),
      );
    expect(openers).toEqual(['useManagedPass.ts']);
  });
  const club = resolve(here, '..');
  const nativeDir = resolve(here, 'native');
  const loader = resolve(here, 'loadNative.ts');
  const reaches = (file: string, from: string) =>
    from.startsWith('.')
      ? `${resolve(dirname(file), from)}${sep}`.startsWith(`${nativeDir}${sep}`)
      : native(from);
  /**
   * The imports of one Club House source that reach the native purchase code.
   * One edge is exempt, exactly: the loader's own `./native`.
   */
  const offendersOf = (file: string, text: string) =>
    imports(text)
      .filter((i) => reaches(file, i.from))
      .filter((i) => !(file === loader && i.from === './native'))
      .map((i) => `${file.slice(club.length + 1)} -> ${i.from}`);
  it('no Club House source outside the native folder imports the native purchase code', () => {
    const sources: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (path !== nativeDir) walk(path);
        } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          sources.push(path);
        }
      }
    };
    walk(club);
    expect(sources).toContain(resolve(here, '../ui/ManagedScreen.tsx'));
    expect(sources).toContain(loader);
    const offenders = sources.flatMap((file) => offendersOf(file, readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
  it('the loader is the only door, and asks the same question as the line', () => {
    const text = read('loadNative.ts');
    // The return type's `typeof import('./native')` and the call both count.
    expect(imports(text)).toEqual([
      { from: '@capacitor/core', typeOnly: false },
      { from: './native', typeOnly: false },
      { from: './native', typeOnly: false },
    ]);
    expect(text).toMatch(
      /if \(import\.meta\.env\.MODE !== 'web' && Capacitor\.isNativePlatform\(\)\) return import\('\.\/native'\);/,
    );
    expect(read('passLine.ts')).toContain(
      "import.meta.env.MODE !== 'web' && Capacitor.isNativePlatform()",
    );
  });
  it('the checks see what they look for (planted sources)', () => {
    const planted = [
      "import { Capacitor } from '@capacitor/core';",
      "import type { PassesView } from './passesApi';",
      "import { activate } from './native/activateApi';",
      "import { useState } from 'react';",
      "const plugin = await import('@capgo/native-purchases');",
      '// import { x } from "./not-read";',
    ].join('\n');
    expect(imports(planted)).toEqual([
      { from: '@capacitor/core', typeOnly: false },
      { from: './passesApi', typeOnly: true },
      { from: './native/activateApi', typeOnly: false },
      { from: 'react', typeOnly: false },
      { from: '@capgo/native-purchases', typeOnly: false },
    ]);
    expect(
      [
        '../pass/native/storeQueue',
        './native/load',
        '@capgo/native-purchases',
        '../pass/passLine',
      ].map(native),
    ).toEqual([true, true, true, false]);
    // A dynamic import from the screens is flagged; the loader's exemption is
    // that one edge only, not the folder behind it.
    expect(
      offendersOf(resolve(club, 'ui', 'x.ts'), "const m = await import('../pass/native');"),
    ).toEqual([`ui${sep}x.ts -> ../pass/native`]);
    expect(offendersOf(loader, "import { syncOnOpen } from './native/flow';")).toEqual([
      `pass${sep}loadNative.ts -> ./native/flow`,
    ]);
    expect(offendersOf(loader, "const m = await import('./native');")).toEqual([]);
    expect(offendersOf(resolve(here, 'other.ts'), "const m = await import('./native');")).toEqual([
      `pass${sep}other.ts -> ./native`,
    ]);
  });
});
