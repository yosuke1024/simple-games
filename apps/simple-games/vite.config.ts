import { fileURLToPath } from 'node:url';
import { isAbsolute, relative } from 'node:path';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { configDefaults } from 'vitest/config';

const APP_ROOT = fileURLToPath(new URL('.', import.meta.url));
const nearbyGames = new Set(
  readdirSync(new URL('./src/nearby/games', import.meta.url))
    .filter((name) => name.endsWith('View.tsx'))
    .map((name) => name.slice(0, -'View.tsx'.length)),
);
const gameIdOf = (id: string) => id.match(/[\\/]src[\\/]games[\\/]([^\\/]+)[\\/]/)?.[1];
const registryLeaf = (id: string) =>
  /[\\/](?:storage[\\/]keys|challenge[\\/]contract)\.ts$/.test(id);

/**
 * Which ad surfaces this build carries a 忍者AdMax frame for
 * (docs/ADS_POLICY.md「Web 版」).
 *
 * The shared ad config (services/ads/web/config.ts) needs this answer before
 * first paint — it decides whether to reserve the anchor's bottom space and
 * whether each display slot exists — but that module ALSO ships in the native
 * app bundle, and reading `import.meta.env.VITE_ADMAX_*` there would inline
 * the frame IDs into that bundle whenever the variables happen to be set.
 * AdMax IDs are opaque hex with no recognisable prefix, so
 * check-dist-ads-separation.sh could not catch them the way it catches
 * `ca-pub-`.
 *
 * So the shared side gets plain booleans and never the IDs: only
 * services/ads/web/admax.ts — a module the native build cannot reach — reads
 * the values themselves. Non-web builds get `false` regardless of the
 * environment, which is what makes the app artifact's freedom from ad-network
 * identifiers structural rather than a matter of build hygiene.
 *
 * One flag per surface, not one for the build: a partly-configured set of
 * frames is a supported state (the workflow injects whichever secrets exist),
 * and an aggregate flag would answer "yes" for surfaces that have no frame —
 * reserving bottom space no bar will ever fill, or mounting a slot the lazy
 * unit then has to take away after the first paint.
 */
function adFrameSurfaces(mode: string): { anchor: boolean; home: boolean; result: boolean } {
  const env = mode === 'web' ? loadEnv(mode, APP_ROOT, 'VITE_') : {};
  const has = (...names: string[]) => names.some((name) => (env[name] ?? '').trim() !== '');
  return {
    anchor: has('VITE_ADMAX_ANCHOR_728X90', 'VITE_ADMAX_ANCHOR_320X100'),
    home: has('VITE_ADMAX_SLOT_HOME_728X90', 'VITE_ADMAX_SLOT_HOME_320X100'),
    result: has('VITE_ADMAX_SLOT_RESULT_320X100'),
  };
}

/**
 * Node 25 ships its experimental Web Storage switched on, so every test worker
 * boots with a `globalThis.localStorage` that, without `--localstorage-file`,
 * is a stub with no `getItem` / `clear` on it. Vitest's jsdom environment
 * replaces a global that already exists only when the name is on its own key
 * list, and `localStorage` is not (`Storage` is) — so under such a Node a
 * test's bare `localStorage` stays Node's stub and `localStorage.clear()`
 * throws (`window.localStorage` is the same object: vitest sets
 * `window = globalThis`). CI's Node 22 has no such global, vitest installs
 * jsdom's Storage there, and the identical test passes.
 *
 * Turning Web Storage off in the workers puts every Node on Node 22's footing:
 * the global is absent until jsdom provides it. The flag goes in only when
 * this Node exposes the global, because the option itself does not exist
 * before Node 22.4 and `engines` still admits Node 20; on CI the list is
 * empty, which is vitest's default, so `pnpm test` there is unchanged. It
 * lives in the config rather than the `test` script so that
 * `pnpm exec vitest run <file>` and scripts/verify-changed.mjs get the same
 * runtime as `pnpm test`.
 */
const TEST_WORKER_EXEC_ARGV = 'localStorage' in globalThis ? ['--no-experimental-webstorage'] : [];

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: 'nearby-chunk-evidence',
      apply: 'build',
      // check-isolation.mjs follows emitted static chunk imports, not just the
      // source graph: manual grouping must not smuggle solo CPU/storage into
      // an otherwise pure shared board. This is build metadata, not app code.
      writeBundle(_options, bundle) {
        const chunks = Object.values(bundle)
          .filter((item) => item.type === 'chunk')
          .map((chunk) => ({
            file: chunk.fileName,
            sha256: createHash('sha256').update(chunk.code).digest('hex'),
            imports: chunk.imports,
            modules: Object.keys(chunk.modules).map((id) =>
              (isAbsolute(id) ? relative(APP_ROOT, id) : id).replaceAll('\\', '/'),
            ),
          }));
        // Capacitor copies dist recursively, including .vite; keep inspection
        // data outside shipped assets and restore it with Turbo's build cache.
        const metadata = new URL('./build-metadata/', import.meta.url);
        mkdirSync(metadata, { recursive: true });
        writeFileSync(
          new URL(`nearby-${mode === 'web' ? 'web' : 'native'}.json`, metadata),
          JSON.stringify({ version: 1, chunks }),
        );
      },
    },
  ],
  define: { __SG_AD_FRAMES__: JSON.stringify(adFrameSurfaces(mode)) },
  resolve: {
    // '@/' is the app root. Games sit three or four folders deep, so shared
    // imports would otherwise be long chains of '../'.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // Relative base so the built app loads correctly inside the Capacitor WebView.
  base: './',
  server: {
    // Capacitor copies dist/ into android/; without this, every `cap sync`
    // triggers a spurious page reload during development.
    watch: { ignored: ['**/android/**'] },
    // Reachable from a phone on the same network for quick manual testing.
    host: true,
    // Honor an externally assigned port (e.g. a preview harness) over 5173.
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
  build: {
    // Low-spec devices are a release requirement, and the WebView is the
    // constraint: es2018 syntax parses on 2018-era engines, so an old WebView
    // degrades gracefully instead of white-screening on a SyntaxError. The
    // fully-supported floor is Chromium 88 (2021) — set by the CSS the build
    // does not transpile (aspect-ratio, flex gap) — and is verified on-device
    // per docs/RELEASE_CHECKLIST.md.
    target: 'es2018',
    // Two builds, two directories — never the same one. `cap sync` copies
    // dist/ into android/, so the web build (`--mode web`, the only build
    // that bundles the AdSense integration — docs/ADS_POLICY.md「Web 版」)
    // writes to dist-web/ where Capacitor cannot pick it up by accident.
    // CI greps both artifacts (.github/scripts/check-dist-ads-separation.sh).
    outDir: mode === 'web' ? 'dist-web' : 'dist',
    // The size gate reads this to prove no game chunk is statically reachable
    // from the home's entry (scripts/bundle-size.mjs, issue #26).
    manifest: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: (id: string) => {
                const match = id.match(/[\\/]src[\\/]nearby[\\/](.*)$/);
                if (!match) return null;
                if (match[1]!.startsWith('remote/')) return 'nearby-remote';
                if (/^(?:GroupRoot|groupController|groupSession)\.[jt]sx?$/.test(match[1]!))
                  return 'nearby-group';
                const game = /^games\/([^/]+?)(?:View)?\.tsx?$/.exec(match[1]!)?.[1];
                return game && nearbyGames.has(game) ? `nearby-game-${game}` : 'nearby-core';
              },
              // A rules module also used by Session's Yacht compatibility
              // default must not pull its view along with it.
              entriesAware: true,
              includeDependenciesRecursively: false,
            },
            {
              name: (id: string) => {
                const game = gameIdOf(id);
                return game && nearbyGames.has(game) && !registryLeaf(id)
                  ? `game-${game}-part`
                  : null;
              },
              // Shared rules/visuals and ordinary solo CPU/Root are different
              // runtime dependency sets, even though they belong to one game.
              // Keep the game-<id>- prefix so size budgets count every part.
              entriesAware: true,
              includeDependenciesRecursively: false,
            },
            {
              // Non-Nearby games keep one chunk per game: src/games/<id>/
              // joins `game-<id>`, so the size gate can budget per title.
              // Two zero-import exceptions return null: the
              // zero-import storage/keys.ts leaf (the registry needs it in
              // the entry, and grouping it here would drag the whole game
              // chunk into the home's initial graph) and everything else,
              // which keeps Rolldown's default splitting.
              name: (id: string) => {
                // The Club House layer is one chunk too (docs/architecture/
                // club.md §3): loaded by src/app/clubGate.ts alone, and never
                // part of the entry's static graph (scripts/bundle-size.mjs).
                if (/[\\/]src[\\/]club[\\/]/.test(id)) return 'club';
                const game = gameIdOf(id);
                if (!game || nearbyGames.has(game)) return null;
                if (registryLeaf(id)) return null;
                // The challenge contract is the second zero-import leaf the
                // registry imports eagerly (club.md §6-2); same exemption.
                return `game-${game}`;
              },
              // Never pull a captured module's dependencies (react, shared
              // ui/storage/services) into the game chunk: the entry needs
              // those, and capturing them would statically chain the entry
              // to every game chunk — the exact thing the gate forbids.
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
  test: {
    css: false,
    execArgv: TEST_WORKER_EXEC_ARGV,
    // Two projects, split by what a test needs from its runtime. A jsdom
    // worker pays a fixed cost per test file — building the DOM, then running
    // setup.ts — and the suite pays it once per file, so it grows with the
    // number of games. `games/*/game/` is pure TypeScript (no React, no
    // Capacitor, no DOM — docs/ARCHITECTURE.md, enforced by
    // src/test/importBoundaries.test.ts), so its tests, close to half of the
    // suite, run in plain Node with no setup file. Everything else keeps
    // jsdom + setup.ts.
    //
    // Both projects inherit this block (`extends: true`). Vitest concatenates
    // inherited arrays such as `setupFiles` instead of replacing them, which
    // is why `environment` and `setupFiles` live in the projects and not
    // here. A test file that no project includes never runs, so both
    // `include` lists are spelled out; a `game/` test that turns out to need a
    // DOM belongs under `ui/`, not in an exception here.
    projects: [
      {
        extends: true,
        test: {
          name: 'game',
          environment: 'node',
          setupFiles: [],
          include: ['src/games/*/game/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: [...configDefaults.exclude, 'src/games/*/game/**'],
        },
      },
    ],
  },
}));
