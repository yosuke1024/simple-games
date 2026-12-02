import { builtinModules } from 'node:module';
import { build, type BuildOptions } from 'esbuild';

/** Match Wrangler's Node-builtin CJS wrappers when bundling Apple's official
 * verifier. Plain esbuild otherwise emits dynamic require() unavailable in ESM.
 */
export function buildWorker(options: BuildOptions) {
  return build({
    ...options,
    plugins: [
      {
        name: 'worker-node-builtins',
        setup(plugin) {
          plugin.onResolve({ filter: /^[a-z]/ }, (args) => {
            if (args.path.startsWith('node:')) return { path: args.path, external: true };
            if (builtinModules.includes(args.path))
              return { path: args.path, namespace: 'node-builtins' };
          });
          plugin.onLoad({ filter: /.*/, namespace: 'node-builtins' }, (args) => ({
            contents: `import value from 'node:${args.path}'; module.exports = value;`,
            loader: 'js',
          }));
        },
      },
    ],
  });
}
