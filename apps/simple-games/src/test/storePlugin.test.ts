/**
 * Where the purchase plugin may be called from.
 *
 * Every call into @capgo/native-purchases has to wait in the one serial
 * queue in `monetization/storeQueue.ts`: on Android the plugin rebuilds its
 * billing client on every call, so a call made around the queue could cut
 * off one waiting in it. The queue holds that line only if nothing else can
 * reach the plugin, so this gate checks that no non-test file under src/
 * other than `storeQueue.ts` reaches it, and that `storeQueue.ts` does not
 * hand the plugin object out.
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
 *   (`Capacitor.Plugins.NativePurchases`).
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
 * and would not be detected by the syntax check either.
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
      `Only src/${ALLOWED} may reach ${PLUGIN}; use \`import type\` and enqueueStoreCall:\n${offenders.join('\n')}`,
    ).toEqual([]);

    // The rule is about something real: the queue itself does import it…
    expect(allowedSource, `src/${ALLOWED} is missing`).toBeDefined();
    const queueForms = pluginAccesses(allowedSource ?? '', ALLOWED);
    expect(
      queueForms.some((form) => VALUE_IMPORT_FORMS.has(form)),
      `src/${ALLOWED} no longer imports ${PLUGIN} as a value`,
    ).toBe(true);
    // …and does not hand the plugin object out to anyone else.
    const handOuts = pluginHandOuts(allowedSource ?? '', ALLOWED);
    expect(handOuts, `src/${ALLOWED} hands the plugin out: ${handOuts.join(', ')}`).toEqual([]);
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
