#!/usr/bin/env node
/** Build native web assets with explicit, OS-specific ad unit injection. */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { parseArgs } from 'node:util';

const APP_ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Pure selection: tests pass fixtures and never open a real local secret file. */
export function nativeAdEnvironment(platform, adsMode, source = {}) {
  if (!['ios', 'android'].includes(platform)) throw new Error('Choose ios or android.');
  if (!['production', 'test', 'disabled'].includes(adsMode)) {
    throw new Error('Choose --ads=production, --ads=test, or --ads=disabled.');
  }
  // Explicit empty environment values beat .env.local and inherited VITE_ IDs.
  const selected = {
    VITE_ADMOB_ANDROID_BANNER_ID: '',
    VITE_ADMOB_ANDROID_REWARDED_ID: '',
    VITE_ADMOB_IOS_BANNER_ID: '',
    VITE_ADMOB_IOS_REWARDED_ID: '',
    VITE_ADMOB_USE_TEST_ADS: adsMode === 'test' ? 'true' : '',
    ADMOB_ANDROID_APP_ID: '',
    ADMOB_IOS_APP_ID: '',
  };
  if (adsMode !== 'production') return selected;

  const prefix = `ADMOB_${platform.toUpperCase()}`;
  const appId = (source[`${prefix}_APP_ID`] ?? '').trim();
  const bannerId = (source[`${prefix}_BANNER_ID`] ?? '').trim();
  const rewardId = (source[`${prefix}_REWARDED_ID`] ?? '').trim();
  if (!appId || (!bannerId && !rewardId)) {
    throw new Error(`${prefix}_APP_ID and at least one unit ID must be configured.`);
  }
  selected[`${prefix}_APP_ID`] = appId;
  selected[`VITE_${prefix}_BANNER_ID`] = bannerId;
  selected[`VITE_${prefix}_REWARDED_ID`] = rewardId;
  return selected;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ads: { type: 'string', default: 'test' } },
  });
  if (positionals.length !== 1) {
    throw new Error('Usage: pnpm build:native ios|android [--ads=test|production|disabled]');
  }
  const platform = positionals[0];
  const { loadEnv } = await import('vite');
  // Read only non-VITE names. Shell variables take precedence, as in Vite.
  // Nothing prints or persists the resulting values; only Vite's child sees them.
  const source = loadEnv('production', APP_ROOT, 'ADMOB_');
  const selected = nativeAdEnvironment(platform, values.ads, source);
  process.stdout.write(`Building ${platform} web assets (ads: ${values.ads}).\n`);
  const result = spawnSync('pnpm', ['exec', 'vite', 'build'], {
    cwd: APP_ROOT,
    env: { ...process.env, ...selected },
    stdio: 'inherit',
  });
  if (result.error) throw new Error('Could not start the native web asset build.');
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
