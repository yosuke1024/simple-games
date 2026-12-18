// Entry point of `npm run deploy:beta` and `npm run deploy:check`: wires the real wrangler,
// /health and console into scripts/deployGuard.ts, which compares wrangler.toml [vars] with
// the running version before any deployment. It never prints secrets or wrangler's raw output
// of the version reads; all logic lives in deployGuard.ts.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEALTH_FIELDS, run, type Deps, type Health } from './deployGuard.ts';

const serviceDir = fileURLToPath(new URL('..', import.meta.url));
const wrangler = join(serviceDir, 'node_modules', '.bin', 'wrangler');
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' };
const HEALTH_URL = 'https://simple-games-remote-beta.snapmeal.workers.dev/health';

interface WranglerModule {
  unstable_readConfig(args: { config: string }): unknown;
}

const deps: Deps = {
  readConfig: () =>
    (createRequire(import.meta.url)('wrangler') as WranglerModule).unstable_readConfig({
      config: join(serviceDir, 'wrangler.toml'),
    }),
  wranglerJson(args) {
    const what = `wrangler ${args.slice(0, 2).join(' ')}`;
    const result = spawnSync(wrangler, args, {
      cwd: serviceDir,
      env,
      encoding: 'utf8',
      stdio: ['inherit', 'pipe', 'inherit'],
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120_000,
    });
    if (result.error) throw new Error(`${what} could not run (${result.error.message})`);
    if (result.signal) throw new Error(`${what} was stopped by ${result.signal}`);
    if (result.status !== 0) throw new Error(`${what} exited with status ${result.status}`);
    try {
      return JSON.parse(result.stdout) as unknown;
    } catch {
      throw new Error(`${what} did not print JSON`);
    }
  },
  deploy: () =>
    spawnSync(wrangler, ['deploy'], { cwd: serviceDir, env, stdio: 'inherit' }).status ?? 1,
  async health() {
    try {
      const response = await fetch(HEALTH_URL, {
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      });
      if (response.status !== 200) return null;
      const body = (await response.json()) as Record<string, unknown>;
      if (!HEALTH_FIELDS.every((field) => typeof body[field] === 'boolean')) return null;
      return Object.fromEntries(HEALTH_FIELDS.map((field) => [field, body[field]])) as Health;
    } catch {
      return null;
    }
  },
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  out: (line) => console.log(line),
};

if (!existsSync(wrangler)) {
  console.log('wrangler is not installed here: run npm ci first. Nothing was deployed.');
  process.exitCode = 1;
} else {
  process.exitCode = await run(process.argv.slice(2), deps);
}
