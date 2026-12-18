import type { Plugin } from 'vite';

// Only direct catalog data modules. No games, components or barrel imports.
// Each feature keeps its factory inside its own chunk.
const catalogPath = /\/src\/(i18n\/locales|club\/i18n|nearby\/i18n)\/([a-z]{2}(?:-[a-z]+)?)\.ts$/;

/** A production catalog carries all translations offline but needs key
 * names only once. Generate one object literal factory per English catalog.
 * Compare keys before using positions, even on builds without tsc. */
export function compactCatalogs(): Plugin {
  const schemas = new Map<string, string>();
  return {
    name: 'compact-catalogs',
    // A watch rebuild may only see a single changed file. Comparing every
    // language is essential before reusing positions, so use the original
    // object literals there, just as in the development server.
    apply: (config, env) => env.command === 'build' && !config.build?.watch,
    enforce: 'post',
    buildStart() {
      schemas.clear();
    },
    transform(code, id) {
      const path = id.replaceAll('\\', '/');
      const match = catalogPath.exec(path);
      // Online translations, including disclosures, live together in a single
      // module. Keep its exported locale map and all export names intact.
      const online = path.endsWith('/src/club/online/i18n.ts');
      if (!online && !match) return;
      const group = online ? 'club/online' : match![1]!;
      const { body } = this.parse(code);
      if (!online && body.length !== 1) this.error('Expected one catalog export in ' + id);
      const output: string[] = [];
      for (const stmt of body) {
        const exported = stmt.type === 'ExportNamedDeclaration';
        const declaration = exported ? stmt.declaration : stmt;
        if (!declaration || declaration.type !== 'VariableDeclaration' || (!online && !exported))
          this.error('Expected a catalog declaration in ' + id);
        const [decl] = declaration.declarations;
        if (
          declaration.declarations.length !== 1 ||
          !decl ||
          decl.id.type !== 'Identifier' ||
          decl.init?.type !== 'ObjectExpression'
        )
          this.error('Expected a catalog object in ' + id);
        const name = decl.id.name;
        if (online && name === 'catalogs') {
          output.push(code.slice(stmt.start, stmt.end));
          continue;
        }
        const strings = new Map<string, string>();
        for (const item of decl.init.properties) {
          if (
            item.type !== 'Property' ||
            item.computed ||
            item.key.type !== 'Identifier' ||
            item.value.type !== 'Literal' ||
            typeof item.value.value !== 'string'
          )
            this.error('Expected a string literal for every translation in ' + id);
          strings.set(item.key.name, item.value.value);
        }
        // Declaration order varies by language. Compare sorted identifiers,
        // independent of locale and of the order modules reach the bundler.
        const keys = [...strings.keys()].sort();
        const schema = keys.join(' ');
        if (
          strings.size !== decl.init.properties.length ||
          (schemas.has(group) && schemas.get(group) !== schema)
        )
          this.error('Duplicate or mismatched catalog keys in ' + id);
        schemas.set(group, schema);

        if (online ? name === 'en' : match![2] === 'en') {
          output.push(
            `${online ? '' : 'export '}function messages(v){return {${keys.map((k, i) => `${k}:v[${i}]`).join(',')}}}`,
          );
        } else if (!online) output.push("import { messages } from './en';");
        const values = keys.map((key) => strings.get(key));
        output.push(
          `${exported ? 'export ' : ''}const ${name} = messages(${JSON.stringify(values)});`,
        );
      }
      return { code: output.join('\n'), map: null };
    },
  };
}
