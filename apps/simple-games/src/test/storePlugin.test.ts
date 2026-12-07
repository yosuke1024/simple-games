/**
 * Where the purchase plugin may be called from.
 *
 * Every call into @capgo/native-purchases has to wait in the one serial
 * queue in `monetization/storeQueue.ts`: on Android the plugin rebuilds its
 * billing client on every call, so a call made around the queue could cut
 * off one waiting in it. The queue holds that line only if nothing else can
 * reach the plugin, so this gate checks that `storeQueue.ts` is the only
 * non-test file under src/ that imports the plugin as a value. Everything
 * else may import its types (`import type { … }`, or an inline
 * `import('…').T`), which are erased at build time and call nothing.
 *
 * The scan reads each file with the TypeScript parser (as
 * importBoundaries.test.ts does), so every import form is judged by the
 * grammar rather than by a pattern: named, default, namespace, side-effect
 * and mixed `{ type A, B }` imports, `export … from`, `import x = require()`,
 * dynamic `import()` and `require()`. The detector is unit-tested below on
 * each form, so the gate is shown able to fail.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = '@capgo/native-purchases';
const ALLOWED = ['monetization', 'storeQueue.ts'].join('/');

/**
 * Test code is outside the rule: tests mock the plugin, and test helpers
 * only ever run under vitest. Shipped code never imports these files.
 */
function isTestFile(path: string): boolean {
  const rel = relative(SRC, path).split(sep).join('/');
  const name = rel.slice(rel.lastIndexOf('/') + 1);
  return (
    /\.test\.tsx?$/.test(name) ||
    rel.startsWith('test/') ||
    rel.split('/').includes('__fixtures__') ||
    /^test[-A-Z]/.test(name) ||
    /-test-helpers\.ts$/.test(name) ||
    name === 'fixtures.ts'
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

function isPluginSpecifier(node: ts.Node | undefined): boolean {
  return node !== undefined && ts.isStringLiteralLike(node) && node.text === PLUGIN;
}

/**
 * Every value import of the plugin in one source text, as short descriptions
 * of the form found (empty when the file only imports types or nothing).
 */
function pluginValueImports(source: string, fileName = 'sample.ts'): string[] {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ false,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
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
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

describe('the purchase plugin is imported as a value only by the store queue', () => {
  it('finds no value import of the plugin outside monetization/storeQueue.ts', () => {
    const offenders: string[] = [];
    let allowedSeen = false;
    for (const path of listSourceFiles(SRC)) {
      if (isTestFile(path)) continue;
      const rel = relative(SRC, path).split(sep).join('/');
      const forms = pluginValueImports(readFileSync(path, 'utf8'), path);
      if (rel === ALLOWED) {
        allowedSeen = forms.length > 0;
        continue;
      }
      if (forms.length > 0) offenders.push(`${rel}: ${forms.join(', ')}`);
    }
    expect(
      offenders,
      `Only src/${ALLOWED} may import ${PLUGIN} as a value; use \`import type\` and enqueueStoreCall:\n${offenders.join('\n')}`,
    ).toEqual([]);
    // The rule is about something real: the queue itself does import it.
    expect(allowedSeen, `src/${ALLOWED} no longer imports ${PLUGIN}`).toBe(true);
  });

  it('skips test files and helpers, but not shipped files', () => {
    expect(isTestFile(join(SRC, 'monetization', 'nativeStore.test.ts'))).toBe(true);
    expect(isTestFile(join(SRC, 'test', 'setup.ts'))).toBe(true);
    expect(isTestFile(join(SRC, 'games', 'chess', 'game', 'test-helpers.ts'))).toBe(true);
    expect(isTestFile(join(SRC, 'games', 'chess', 'ui', 'testPositions.ts'))).toBe(true);
    expect(isTestFile(join(SRC, 'club', 'pass', '__fixtures__', 'wire.ts'))).toBe(true);
    expect(isTestFile(join(SRC, 'monetization', 'nativeStore.ts'))).toBe(false);
    expect(isTestFile(join(SRC, 'monetization', 'storeQueue.ts'))).toBe(false);
    expect(isTestFile(join(SRC, 'club', 'pass', 'testimony.ts'))).toBe(false);
  });
});

describe('pluginValueImports (the detector the gate relies on)', () => {
  const flagged: Array<[string, string]> = [
    ['named', `import { NativePurchases } from '${PLUGIN}';`],
    ['default', `import Plugin from '${PLUGIN}';`],
    ['namespace', `import * as Plugin from '${PLUGIN}';`],
    ['mixed type and value', `import { type Transaction, PURCHASE_TYPE } from '${PLUGIN}';`],
    ['default with type names', `import Plugin, { type Transaction } from '${PLUGIN}';`],
    ['side effect', `import '${PLUGIN}';`],
    ['empty braces', `import {} from '${PLUGIN}';`],
    ['re-export of names', `export { NativePurchases } from '${PLUGIN}';`],
    ['re-export of everything', `export * from '${PLUGIN}';`],
    ['re-export as namespace', `export * as plugin from '${PLUGIN}';`],
    ['mixed re-export', `export { type Transaction, PURCHASE_TYPE } from '${PLUGIN}';`],
    ['dynamic import', `const m = await import('${PLUGIN}');`],
    ['dynamic import in a function', `function load() { return import("${PLUGIN}"); }`],
    ['template specifier', 'void import(`' + PLUGIN + '`);'],
    ['require', `const m = require('${PLUGIN}');`],
    ['import equals require', `import Plugin = require('${PLUGIN}');`],
  ];
  it.each(flagged)('flags a %s import', (_label, source) => {
    expect(pluginValueImports(source)).not.toEqual([]);
  });

  const allowed: Array<[string, string]> = [
    ['import type', `import type { Transaction } from '${PLUGIN}';`],
    ['import type default', `import type Plugin from '${PLUGIN}';`],
    ['all-type named import', `import { type Transaction, type Product } from '${PLUGIN}';`],
    ['export type', `export type { Transaction } from '${PLUGIN}';`],
    ['inline type import', `let t: import('${PLUGIN}').Transaction;`],
    ['another module', `import { Capacitor } from '@capacitor/core';`],
    ['a similar name', `import { x } from '${PLUGIN}-extra';`],
    ['the name in a comment', `// import { NativePurchases } from '${PLUGIN}';`],
    ['the name in a string', `const s = "import { NativePurchases } from '${PLUGIN}'";`],
  ];
  it.each(allowed)('does not flag %s', (_label, source) => {
    expect(pluginValueImports(source)).toEqual([]);
  });

  it('reads .tsx files as TSX', () => {
    const source = `import { NativePurchases } from '${PLUGIN}';\nexport const A = () => <div>{String(NativePurchases)}</div>;`;
    expect(pluginValueImports(source, 'Sample.tsx')).toEqual(['named value import']);
  });
});
