/**
 * Where the purchase plugin may be called from.
 *
 * Every call into @capgo/native-purchases has to wait in the one serial
 * queue in `monetization/storeQueue.ts`: on Android the plugin rebuilds its
 * billing client on every call, so a call made around the queue could cut
 * off one waiting in it. The queue holds that line only if nothing else can
 * reach the plugin, so this gate checks that no non-test file under src/
 * other than `storeQueue.ts` reaches it, and pins the exact list of names
 * `storeQueue.ts` exports.
 *
 * A file reaches the plugin when it has:
 * - a value import of the package or of any path inside it
 *   (`@capgo/native-purchases/...`): named, default, namespace, side-effect
 *   and mixed `{ type A, B }` imports, `export … from`, `import x = require()`,
 *   dynamic `import()` and `require()`. Type-only imports (`import type`,
 *   `export type`, an inline `import('…').T`) are erased at build time and
 *   call nothing, so they stay allowed;
 * - the plugin's registered name, `NativePurchases`, as a whole string
 *   literal (`registerPlugin('NativePurchases')`,
 *   `Capacitor.Plugins['NativePurchases']`);
 * - a property access named `NativePurchases`
 *   (`Capacitor.Plugins.NativePurchases`);
 * - a destructuring that takes `NativePurchases` by name
 *   (`const { NativePurchases } = Capacitor.Plugins`,
 *   `const { NativePurchases: store } = …`).
 *
 * The list of exports is pinned rather than judged, because a check by name
 * cannot see a getter or an alias that returns the plugin object. Adding an
 * export to `storeQueue.ts` therefore means editing this file, which is the
 * point: a new export is where the plugin object could leave the queue. What
 * the listed functions do with the plugin is for the reader of
 * `storeQueue.ts`, not for this gate.
 *
 * The scan reads each file with the TypeScript parser (as
 * importBoundaries.test.ts does), so every form is judged by the grammar
 * rather than by a pattern, and comments never count. The detector is
 * unit-tested below on each form, so the gate is shown able to fail.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = '@capgo/native-purchases';
const PLUGIN_NAME = 'NativePurchases';
const ALLOWED = ['monetization', 'storeQueue.ts'].join('/');

/**
 * Test files are outside the rule: tests mock the plugin. Only `*.test.ts(x)`
 * and files under a `__fixtures__/` directory are skipped; every other file,
 * test helpers included, is scanned (none of them needs the plugin).
 */
function isSkipped(path: string): boolean {
  const rel = relative(SRC, path).split(sep).join('/');
  return (
    rel.endsWith('.test.ts') || rel.endsWith('.test.tsx') || rel.split('/').includes('__fixtures__')
  );
}

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSourceFiles(path));
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

/**
 * A plain-text first pass, so only the few files that could match are
 * parsed. It uses fixed literals only. A name assembled at run time (for
 * example by concatenating 'Native' and 'Purchases') is not detected here,
 * and would not be detected by the syntax check either. A literal written
 * with escapes (a `\u` escape for one of its letters) is also missed here,
 * although the syntax check would decode and flag it.
 */
function mayMentionPlugin(source: string): boolean {
  return source.includes('native-purchases') || source.includes(PLUGIN_NAME);
}

function isPluginSpecifier(node: ts.Node | undefined): boolean {
  return (
    node !== undefined &&
    ts.isStringLiteralLike(node) &&
    (node.text === PLUGIN || node.text.startsWith(`${PLUGIN}/`))
  );
}

function parse(source: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ false,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

/** The forms of `pluginAccesses` that are value imports of the package. */
const VALUE_IMPORT_FORMS = new Set([
  'side-effect import',
  'default import',
  'namespace import',
  'empty named import',
  'named value import',
  're-export',
  'import = require()',
  'dynamic import()',
  'require()',
]);

/**
 * Every way one source text reaches the plugin, as short descriptions of the
 * form found (empty when the file only imports types or nothing).
 */
function pluginAccesses(source: string, fileName = 'sample.ts'): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && isPluginSpecifier(node.moduleSpecifier)) {
      const clause = node.importClause;
      if (!clause) found.push('side-effect import');
      else if (!clause.isTypeOnly) {
        const bindings = clause.namedBindings;
        if (clause.name) found.push('default import');
        if (bindings && ts.isNamespaceImport(bindings)) found.push('namespace import');
        if (bindings && ts.isNamedImports(bindings)) {
          if (bindings.elements.length === 0 && !clause.name) found.push('empty named import');
          if (bindings.elements.some((element) => !element.isTypeOnly))
            found.push('named value import');
        }
      }
    }
    if (ts.isExportDeclaration(node) && isPluginSpecifier(node.moduleSpecifier)) {
      const clause = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (!!clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((element) => element.isTypeOnly));
      if (!typeOnly) found.push('re-export');
    }
    if (
      ts.isImportEqualsDeclaration(node) &&
      !node.isTypeOnly &&
      ts.isExternalModuleReference(node.moduleReference) &&
      isPluginSpecifier(node.moduleReference.expression)
    ) {
      found.push('import = require()');
    }
    if (ts.isCallExpression(node) && isPluginSpecifier(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) found.push('dynamic import()');
      else if (ts.isIdentifier(node.expression) && node.expression.text === 'require')
        found.push('require()');
    }
    if (ts.isStringLiteralLike(node) && node.text === PLUGIN_NAME) {
      found.push('the plugin name as a string');
    }
    if (ts.isPropertyAccessExpression(node) && node.name.text === PLUGIN_NAME) {
      found.push('the plugin name as a property');
    }
    if (ts.isBindingElement(node)) {
      const key = node.propertyName ?? node.name;
      if ((ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && key.text === PLUGIN_NAME)
        found.push('the plugin name in a destructuring');
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(source, fileName));
  return found;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return (
    ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((mod) => mod.kind === kind)
  );
}

/**
 * Ways a module hands the plugin object out: an export named (or exporting
 * the local) `NativePurchases`, `export *` from the plugin, or any default
 * export. Empty when it hands nothing out.
 */
function pluginHandOuts(source: string, fileName = 'sample.ts'): string[] {
  const found: string[] = [];
  for (const statement of parse(source, fileName).statements) {
    if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;
      if (!clause || ts.isNamespaceExport(clause)) {
        if (isPluginSpecifier(statement.moduleSpecifier)) found.push('export * from the plugin');
      } else {
        for (const element of clause.elements) {
          const local = element.propertyName;
          const localName = local && ts.isIdentifier(local) ? local.text : element.name.text;
          if (localName === PLUGIN_NAME || element.name.text === PLUGIN_NAME)
            found.push(`export of ${PLUGIN_NAME}`);
          if (element.name.text === 'default') found.push('default export');
        }
      }
    }
    if (ts.isExportAssignment(statement)) found.push('default export');
    if (hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      if (hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) found.push('default export');
      const declared = ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.map((declaration) => declaration.name)
        : 'name' in statement
          ? [statement.name as ts.Node | undefined]
          : [];
      if (declared.some((name) => name && ts.isIdentifier(name) && name.text === PLUGIN_NAME))
        found.push(`export of ${PLUGIN_NAME}`);
    }
  }
  return found;
}

/** The names storeQueue.ts may export, values and types together. */
const QUEUE_EXPORTS = [
  'PURCHASE_TYPE',
  'STORE_BACKSTOP_MS',
  'StoreCallKind',
  'enqueueStoreCall',
  'resetStoreQueueForTesting',
];

function bindingNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((element) =>
    ts.isOmittedExpression(element) ? [] : bindingNames(element.name),
  );
}

/**
 * Every name a module exports, values and types, re-exports included,
 * sorted. `export *` is listed as `*`, a default export as `default` and
 * `export =` as `export =`.
 */
function exportedNames(source: string, fileName = 'sample.ts'): string[] {
  const names: string[] = [];
  for (const statement of parse(source, fileName).statements) {
    if (ts.isExportDeclaration(statement)) {
      const clause = statement.exportClause;
      if (!clause) names.push('*');
      else if (ts.isNamespaceExport(clause)) names.push(clause.name.text);
      else for (const element of clause.elements) names.push(element.name.text);
    } else if (ts.isExportAssignment(statement)) {
      names.push(statement.isExportEquals ? 'export =' : 'default');
    } else if (hasModifier(statement, ts.SyntaxKind.ExportKeyword)) {
      if (hasModifier(statement, ts.SyntaxKind.DefaultKeyword)) names.push('default');
      else if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations)
          names.push(...bindingNames(declaration.name));
      } else if ('name' in statement) {
        const name = statement.name as ts.Node | undefined;
        if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name))) names.push(name.text);
        else names.push('an export without a plain name');
      } else names.push('an export without a plain name');
    }
  }
  return names.sort();
}

describe('the purchase plugin is reached only through the store queue', () => {
  it('finds no file outside monetization/storeQueue.ts that reaches the plugin', () => {
    const offenders: string[] = [];
    let allowedSource: string | undefined;
    for (const path of listSourceFiles(SRC)) {
      if (isSkipped(path)) continue;
      const rel = relative(SRC, path).split(sep).join('/');
      const source = readFileSync(path, 'utf8');
      if (rel === ALLOWED) {
        allowedSource = source;
        continue;
      }
      if (!mayMentionPlugin(source)) continue;
      const forms = pluginAccesses(source, path);
      if (forms.length > 0) offenders.push(`${rel}: ${forms.join(', ')}`);
    }
    expect(
      offenders,
      `Only src/${ALLOWED} may reach ${PLUGIN}; use \`import type\` and enqueueStoreCall. ` +
        `A check such as Capacitor.isPluginAvailable('${PLUGIN_NAME}') belongs in src/${ALLOWED} too:\n` +
        offenders.join('\n'),
    ).toEqual([]);

    // The rule is about something real: the queue itself does import it…
    expect(allowedSource, `src/${ALLOWED} is missing`).toBeDefined();
    const queueForms = pluginAccesses(allowedSource ?? '', ALLOWED);
    expect(
      queueForms.some((form) => VALUE_IMPORT_FORMS.has(form)),
      `src/${ALLOWED} no longer imports ${PLUGIN} as a value`,
    ).toBe(true);
    // …and does not hand the plugin object out by name…
    const handOuts = pluginHandOuts(allowedSource ?? '', ALLOWED);
    expect(handOuts, `src/${ALLOWED} hands the plugin out: ${handOuts.join(', ')}`).toEqual([]);
    // …nor under any other name: its exports are exactly this list. A new
    // export is where the plugin object could leave the queue, so adding one
    // means editing this list on purpose.
    const exported = exportedNames(allowedSource ?? '', ALLOWED);
    expect(
      exported,
      `src/${ALLOWED} exports ${exported.join(', ')}; the gate allows exactly ${[...QUEUE_EXPORTS].sort().join(', ')}`,
    ).toEqual([...QUEUE_EXPORTS].sort());
  });

  it('skips only *.test.ts(x) and __fixtures__/, and scans everything else', () => {
    const scanned = [
      'club/pass/native/testFlightReceipt.ts',
      'club/pass/fixtures.ts',
      'test/setup.ts',
      'games/x/game/test-helpers.ts',
      'monetization/nativeStore.ts',
      'monetization/storeQueue.ts',
    ];
    const skipped = ['a/b.test.ts', 'a/b.test.tsx', 'a/__fixtures__/c.ts'];
    for (const rel of scanned) expect(isSkipped(join(SRC, ...rel.split('/'))), rel).toBe(false);
    for (const rel of skipped) expect(isSkipped(join(SRC, ...rel.split('/'))), rel).toBe(true);
  });

  it('parses every file that the plain-text first pass lets through', () => {
    expect(mayMentionPlugin(`import { x } from '${PLUGIN}';`)).toBe(true);
    expect(mayMentionPlugin(`registerPlugin('${PLUGIN_NAME}');`)).toBe(true);
    expect(mayMentionPlugin(`import { registerPlugin } from '@capacitor/core';`)).toBe(false);
  });
});

describe('pluginAccesses (the detector the gate relies on)', () => {
  const flagged: Array<[string, string]> = [
    ['named import', `import { NativePurchases } from '${PLUGIN}';`],
    ['default import', `import Plugin from '${PLUGIN}';`],
    ['namespace import', `import * as Plugin from '${PLUGIN}';`],
    ['mixed type and value import', `import { type Transaction, PURCHASE_TYPE } from '${PLUGIN}';`],
    ['default with type names', `import Plugin, { type Transaction } from '${PLUGIN}';`],
    ['side-effect import', `import '${PLUGIN}';`],
    ['empty braces import', `import {} from '${PLUGIN}';`],
    ['re-export of names', `export { NativePurchases } from '${PLUGIN}';`],
    ['re-export of everything', `export * from '${PLUGIN}';`],
    ['re-export as namespace', `export * as plugin from '${PLUGIN}';`],
    ['mixed re-export', `export { type Transaction, PURCHASE_TYPE } from '${PLUGIN}';`],
    ['dynamic import', `const m = await import('${PLUGIN}');`],
    ['dynamic import in a function', `function load() { return import("${PLUGIN}"); }`],
    ['template specifier', 'void import(`' + PLUGIN + '`);'],
    ['require', `const m = require('${PLUGIN}');`],
    ['import equals require', `import Plugin = require('${PLUGIN}');`],
    ['subpath value import', `import { NativePurchases } from '${PLUGIN}/dist/esm/index.js';`],
    ['subpath dynamic import', `const m = await import('${PLUGIN}/dist/esm/index.js');`],
    [
      'registerPlugin by name',
      `import { registerPlugin } from '@capacitor/core';\nconst p = registerPlugin<NativePurchasesPlugin>('NativePurchases');`,
    ],
    ['Plugins by string key', `const p = Capacitor.Plugins['NativePurchases'];`],
    ['Plugins by template key', 'const p = Capacitor.Plugins[`NativePurchases`];'],
    ['Plugins by property', `const p = Capacitor.Plugins.NativePurchases;`],
    ['Plugins by destructuring', `const { NativePurchases } = Capacitor.Plugins;`],
    [
      'Plugins by renaming destructuring',
      `const { NativePurchases: store } = Capacitor.Plugins as any;`,
    ],
  ];
  it.each(flagged)('flags %s', (_label, source) => {
    expect(pluginAccesses(source)).not.toEqual([]);
  });

  const allowed: Array<[string, string]> = [
    ['import type', `import type { Transaction } from '${PLUGIN}';`],
    ['import type default', `import type Plugin from '${PLUGIN}';`],
    ['all-type named import', `import { type Transaction, type Product } from '${PLUGIN}';`],
    ['export type', `export type { Transaction } from '${PLUGIN}';`],
    ['inline type import', `let t: import('${PLUGIN}').Transaction;`],
    [
      'import type from a subpath',
      `import type { Transaction } from '${PLUGIN}/dist/esm/definitions';`,
    ],
    ['a type named NativePurchasesPlugin', `let p: NativePurchasesPlugin | undefined;`],
    ['another module', `import { Capacitor } from '@capacitor/core';`],
    ['a similar name', `import { x } from '${PLUGIN}-extra';`],
    ['the import in a comment', `// import { NativePurchases } from '${PLUGIN}';`],
    [
      'the name in a comment',
      `// Capacitor.Plugins.NativePurchases, registerPlugin('NativePurchases')`,
    ],
    ['the import in a string', `const s = "import { NativePurchases } from '${PLUGIN}'";`],
    ['a longer name in a string', `const s = 'NativePurchasesPlugin';`],
    ['an object literal key', `const o = { NativePurchases: 1 };`],
  ];
  it.each(allowed)('does not flag %s', (_label, source) => {
    expect(pluginAccesses(source)).toEqual([]);
  });

  it('reads .tsx files as TSX', () => {
    const source = `import { NativePurchases } from '${PLUGIN}';\nexport const A = () => <div>{String(NativePurchases)}</div>;`;
    expect(pluginAccesses(source, 'Sample.tsx')).toEqual(['named value import']);
  });
});

describe('pluginHandOuts (what storeQueue.ts must not export)', () => {
  const flagged: Array<[string, string]> = [
    [
      'an export of the plugin',
      `import { NativePurchases } from '${PLUGIN}';\nexport { NativePurchases };`,
    ],
    [
      'a renamed export of the plugin',
      `import { NativePurchases } from '${PLUGIN}';\nexport { NativePurchases as Store };`,
    ],
    ['a re-export of the plugin', `export { NativePurchases } from '${PLUGIN}';`],
    ['a const named like the plugin', `export const NativePurchases = {};`],
    ['export * from the plugin', `export * from '${PLUGIN}';`],
    ['export * as from the plugin', `export * as plugin from '${PLUGIN}';`],
    [
      'export default',
      `import { NativePurchases } from '${PLUGIN}';\nexport default NativePurchases;`,
    ],
    ['export default function', `export default function store() {}`],
    ['export as default', `const x = 1;\nexport { x as default };`],
  ];
  it.each(flagged)('flags %s', (_label, source) => {
    expect(pluginHandOuts(source)).not.toEqual([]);
  });

  it('allows the queue’s own exports and the PURCHASE_TYPE re-export', () => {
    const source = [
      `import { NativePurchases, type NativePurchasesPlugin } from '${PLUGIN}';`,
      `export { PURCHASE_TYPE } from '${PLUGIN}';`,
      `export type StoreCallKind = 'read' | 'interactive';`,
      `export const STORE_BACKSTOP_MS = { read: 1, interactive: 2 } as const;`,
      `export function enqueueStoreCall() { return NativePurchases as NativePurchasesPlugin; }`,
    ].join('\n');
    expect(pluginHandOuts(source)).toEqual([]);
  });
});

describe('exportedNames (the list the gate pins for storeQueue.ts)', () => {
  const queue = [
    `import { NativePurchases, type NativePurchasesPlugin } from '${PLUGIN}';`,
    `export { PURCHASE_TYPE } from '${PLUGIN}';`,
    `export type StoreCallKind = 'read' | 'interactive';`,
    `export const STORE_BACKSTOP_MS = { read: 1, interactive: 2 } as const;`,
    `export function enqueueStoreCall() { return NativePurchases as NativePurchasesPlugin; }`,
    `export function resetStoreQueueForTesting(): void {}`,
  ].join('\n');

  it('lists the queue’s exports, values and types together', () => {
    expect(exportedNames(queue)).toEqual([...QUEUE_EXPORTS].sort());
  });

  const added: Array<[string, string, string]> = [
    ['a getter', `export function getStorePlugin() { return NativePurchases; }`, 'getStorePlugin'],
    ['an alias const', `export const store = NativePurchases;`, 'store'],
    ['a renamed export', `const plugin = NativePurchases;\nexport { plugin as queue };`, 'queue'],
    ['a type export', `export type Plugin = NativePurchasesPlugin;`, 'Plugin'],
    ['an interface export', `export interface Plugin { x: 1 }`, 'Plugin'],
    ['a destructured export', `export const { a, b: [c] } = { a: 1, b: [2] };`, 'a'],
    ['export *', `export * from './other';`, '*'],
    ['export * as', `export * as other from './other';`, 'other'],
    ['a default export', `export default NativePurchases;`, 'default'],
    ['a default function', `export default function () {}`, 'default'],
  ];
  it.each(added)('changes the list for %s', (_label, statement, name) => {
    const names = exportedNames(`${queue}\n${statement}`);
    expect(names).not.toEqual([...QUEUE_EXPORTS].sort());
    expect(names).toContain(name);
  });
});

/**
 * The pass's product id (club_pass_12m) and its activation and recover routes
 * (/passes/activate, /passes/recover) are written only under
 * src/club/pass/native/ (docs/architecture/managed-clubs.md §9), the directory
 * that is loaded only in the native app. This checks where those strings are
 * written, as plain text with comments included, so a mention cannot hide in
 * one. It does not check what other code does: the club screens drive the
 * purchase through the native module, and a string built from parts is not
 * seen.
 */
function passNamedOutsideNative(path: string, text: string): boolean {
  return (
    !isSkipped(path) &&
    !relative(SRC, path).split(sep).join('/').startsWith('club/pass/native/') &&
    (text.includes('club_pass_12m') ||
      text.includes('club_pass_30d') ||
      text.includes('club_pass_7d') ||
      text.includes('/passes/activate') ||
      text.includes('/passes/recover'))
  );
}

describe('the pass product id and its routes are written only inside src/club/pass/native/', () => {
  it('no non-test file outside src/club/pass/native/ holds club_pass_12m, /passes/activate or /passes/recover', () => {
    const offenders = listSourceFiles(SRC)
      .filter((path) => passNamedOutsideNative(path, readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path).split(sep).join('/'));
    expect(
      offenders,
      `the pass is named outside src/club/pass/native/:\n${offenders.join('\n')}`,
    ).toEqual([]);

    // Not blind: the names are where the pass code lives.
    const native = (...parts: string[]) =>
      readFileSync(join(SRC, 'club', 'pass', 'native', ...parts), 'utf8');
    expect(native('storeCalls.ts')).toContain('club_pass_12m');
    expect(native('storeCalls.ts')).toContain('club_pass_30d');
    expect(native('storeCalls.ts')).toContain('club_pass_7d');
    expect(native('activateApi.ts')).toContain('/passes/activate');
    expect(native('activateApi.ts')).toContain('/passes/recover');
  });

  it('flags a planted file outside club/pass/native/ and not tests or that directory', () => {
    expect(passNamedOutsideNative(join(SRC, 'monetization', 'x.ts'), "'club_pass_12m'")).toBe(true);
    expect(
      passNamedOutsideNative(join(SRC, 'ui', 'x.tsx'), "const route = '/passes/activate';"),
    ).toBe(true);
    expect(passNamedOutsideNative(join(SRC, 'clubs', 'x.ts'), "'club_pass_12m'")).toBe(true);
    expect(passNamedOutsideNative(join(SRC, 'club', 'ui', 'x.tsx'), "'club_pass_12m'")).toBe(true);
    expect(passNamedOutsideNative(join(SRC, 'club', 'ui', 'x.tsx'), "'/passes/recover'")).toBe(
      true,
    );
    expect(passNamedOutsideNative(join(SRC, 'club', 'pass', 'x.ts'), "'/passes/activate'")).toBe(
      true,
    );
    expect(
      passNamedOutsideNative(join(SRC, 'club', 'pass', 'nativeX', 'x.ts'), "'club_pass_12m'"),
    ).toBe(true);
    expect(
      passNamedOutsideNative(join(SRC, 'club', 'pass', 'native', 'x.ts'), "'club_pass_12m'"),
    ).toBe(false);
    expect(passNamedOutsideNative(join(SRC, 'club', 'ui', 'x.test.tsx'), "'club_pass_12m'")).toBe(
      false,
    );
    expect(passNamedOutsideNative(join(SRC, 'a', '__fixtures__', 'b.ts'), "'club_pass_12m'")).toBe(
      false,
    );
    expect(passNamedOutsideNative(join(SRC, 'club', 'ui', 'x.tsx'), "'remove_ads'")).toBe(false);
  });
});
