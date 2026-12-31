// An unpatched iOS plugin reports zero for every error. A stale generated
// project could pass web tests while dropping the native inventory signal.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const repo = resolve(app, '../..');
const plugin = join(app, 'node_modules/@capacitor-community/admob');
const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const patchPath = 'patches/@capacitor-community__admob@8.0.0.patch';
const patch = read(join(repo, patchPath));
const hash = createHash('sha256').update(patch).digest('hex');

describe('the installed mobile banner plugin', () => {
  it('ships the same patch through the frozen lock, Gradle and Swift Package Manager', () => {
    const lock = read(join(repo, 'pnpm-lock.yaml'));
    expect(lock).toContain(
      `'@capacitor-community/admob@8.0.0':\n    hash: ${hash}\n    path: ${patchPath}`,
    );
    expect(lock).toContain(`'@capacitor-community/admob@8.0.0(patch_hash=${hash})'`);
    const directory = `@capacitor-community+admob@8.0.0_patch_hash=${hash}/node_modules/@capacitor-community/admob`;
    const gradle = read(join(app, 'android/capacitor.settings.gradle'));
    const swift = read(join(app, 'ios/App/CapApp-SPM/Package.swift'));
    expect(gradle).toContain(`/node_modules/.pnpm/${directory}/android'`);
    expect(swift).toContain(`/node_modules/.pnpm/${directory}"`);
    expect(realpathSync(plugin)).toBe(realpathSync(join(repo, 'node_modules/.pnpm', directory)));
  });

  it('limits changes to the two banner implementations and requires native type checks', () => {
    const android =
      'android/src/main/java/com/getcapacitor/community/admob/banner/BannerExecutor.java';
    const ios = 'ios/Sources/AdMobPlugin/Banner/BannerExecutor.swift';
    expect(patch.split('\n').filter((line) => line.startsWith('+++ '))).toEqual([
      '+++ b/' + android,
      '+++ b/' + ios,
    ]);
    const java = read(join(plugin, android));
    const swift = read(join(plugin, ios));
    expect(java).toContain('requestedView != mAdView');
    expect(java).toContain('MobileAds.ERROR_DOMAIN.equals(adError.getDomain())');
    expect(java).toContain('adError.getCode() == AdRequest.ERROR_CODE_NO_FILL');
    expect(swift).toContain('bannerView === self.bannerView');
    expect(swift).toContain('(error as? GoogleMobileAds.RequestError)?.code == .noFill');
    for (const source of [java, swift]) {
      expect(source).toContain('"requestId"');
      expect(source).toContain('"noFill"');
    }
  });
});
