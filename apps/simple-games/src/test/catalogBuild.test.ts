// @vitest-environment node
import { runInNewContext } from 'node:vm';
import { build, type Plugin } from 'vite';
import { expect, it } from 'vitest';
import { compactCatalogs } from '../../scripts/compactCatalogs';
import { catalogs } from '../i18n';

/** Exercise the real TS transform and minifier. The ordinary catalog tests
 * run against source, so a misplaced production value could pass them. */
async function bundle(plugins: Plugin[]) {
  const paths = ['i18n/locales', 'club/i18n', 'nearby/i18n'].flatMap((group) =>
    Object.keys(catalogs).map((locale) => `/src/${group}/${locale}.ts`),
  );
  const online = Object.keys(catalogs)
    .map((locale) => `online[${JSON.stringify(locale)}]`)
    .join(',');
  const input =
    "import { catalogs as online } from '/src/club/online/i18n.ts';\n" +
    paths.map((path, i) => `import * as c${i} from '${path}';`).join('\n');
  const output = paths
    .map((_, i) => `Object.values(c${i}).find(entry => typeof entry === 'object')`)
    .join(',');
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [
      ...plugins,
      {
        name: 'catalog-fixture',
        resolveId(id) {
          if (id.endsWith('check-catalogs')) return '\0check-catalogs';
        },
        load(id) {
          if (id === '\0check-catalogs')
            return input + '\nexport default [' + output + ',' + online + '];';
        },
      },
    ],
    build: {
      lib: { entry: 'check-catalogs', name: 'Catalogs', formats: ['iife'] },
      write: false,
    },
  });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!bundle || !('output' in bundle)) throw new Error('Missing catalog output');
  const code = bundle.output[0].code;
  return {
    size: Buffer.byteLength(code),
    messages: runInNewContext(code + ';Catalogs') as Record<string, string>[],
  };
}

it('preserves every translation in each independently packed catalog', async () => {
  const original = await bundle([]);
  const compact = await bundle([compactCatalogs()]);
  expect(compact.messages).toHaveLength(4 * Object.keys(catalogs).length);
  expect(compact.messages.every((set) => Object.keys(set).length > 0)).toBe(true);
  expect(compact.messages).toEqual(original.messages);
  expect(compact.size).toBeLessThan(original.size);
});

it.each([
  ['/src/i18n/locales/ja.ts', 'categoryLogic:'],
  ['/src/club/online/i18n.ts', 'clubOnlineStart:'],
])('rejects a mismatched key in %s before translations can shift', async (path, key) => {
  await expect(
    bundle([
      {
        name: 'simulate-missing-key',
        enforce: 'pre',
        transform(code, id) {
          if (id.endsWith(path)) return code.replace(key, 'otherKey:');
        },
      },
      compactCatalogs(),
    ]),
  ).rejects.toThrow(/mismatched catalog/);
});
