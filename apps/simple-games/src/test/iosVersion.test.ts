/**
 * iOS の版が pbxproj の中で揃っていること(scripts/ios-version.mjs)。
 *
 * Android の版はタグから導出されるのでソースに版が無いが、iOS は Mac の上で
 * 人間が Archive するので Xcode プロジェクトの値がそのまま出荷される
 * (ios/ExportOptions.plist の `manageAppVersionAndBuildNumber` = false)。
 * 手で持つ値は腐る —— v1.0.1 から v1.1.2 までの 4 つのタグの間、ここは
 * 1.0 / 1 のまま出荷される状態だった。
 *
 * リリース時のタグとの一致は android-release.yml が見る(タグを知っているのは
 * あそこだけ)。ここで見るのは、それ以前に壊れうるもの —— 形式・Debug と
 * Release の一致・ビルド番号の導出 —— で、手元の `pnpm test` にも出るように
 * している。CI のステップだけに置くと、開発中は緑のまま気づけない。
 */
import { describe, expect, it } from 'vitest';
import {
  buildNumberFor,
  internalReleaseErrors,
  pbxprojErrors,
  publicReleaseErrors,
  releaseForTag,
  validateVersion,
  versionErrors,
} from '../../scripts/ios-version.mjs';

/** 実際の pbxproj と同じ形の最小の断片。 */
function pbxproj(marketing: string, build: string): string {
  return [
    '\t\t\tbuildSettings = {',
    `\t\t\t\tCURRENT_PROJECT_VERSION = ${build};`,
    `\t\t\t\tMARKETING_VERSION = ${marketing};`,
    '\t\t\t};',
  ].join('\n');
}

describe('iOS の版', () => {
  it('リポジトリの pbxproj が揃っている', () => {
    expect(pbxprojErrors()).toEqual([]);
  });

  it('ビルド番号は Android の versionCode と同じ式で導く', () => {
    expect(buildNumberFor('1.2.0')).toBe(10200);
    expect(buildNumberFor('1.0.1')).toBe(10001);
    expect(buildNumberFor('2.13.7')).toBe(21309);
  });

  it('1.9.0 uses a fresh build after 10901 and keeps future versions monotonic', () => {
    const versions = ['1.8.99', '1.9.0', '1.9.1', '1.9.98', '1.9.99', '1.10.0'];
    const builds = versions.map(buildNumberFor);
    expect(builds).toEqual([10899, 10902, 10903, 11000, 11001, 11002]);
    expect(
      publicReleaseErrors('1.9.0', {
        channel: 'internal',
        version: '1.8.15',
        build: 10901,
        nextPublicVersionFloor: '1.9.2',
      }),
    ).toEqual([]);
    expect(
      publicReleaseErrors('1.8.99', {
        channel: 'internal',
        version: '1.8.15',
        build: 10901,
        nextPublicVersionFloor: '1.9.2',
      }),
    ).not.toEqual([]);
  });

  it('先頭ゼロと 100 以上の minor / patch を受け付けない', () => {
    expect(validateVersion('1.2.0')).toBeNull();
    // 1.01.0 と 1.1.0 は同じビルド番号になり、片方が永久に出せなくなる。
    expect(validateVersion('1.01.0')).not.toBeNull();
    expect(validateVersion('1.2')).not.toBeNull();
    expect(validateVersion('1.100.0')).not.toBeNull();
    expect(validateVersion('1.0.100')).not.toBeNull();
    expect(validateVersion('0.0.0')).not.toBeNull();
    expect(validateVersion('999999999999999999.0.0')).not.toBeNull();
  });

  it('Debug と Release が食い違っていたら落ちる', () => {
    const source = `${pbxproj('1.2.0', '10200')}\n${pbxproj('1.1.0', '10200')}`;
    expect(versionErrors(source)).toHaveLength(1);
  });

  it('ビルド番号が版から導けない値なら落ちる', () => {
    expect(versionErrors(pbxproj('1.2.0', '1'))).toHaveLength(1);
  });

  it('設定ごと消えていたら落ちる(0 件は「問題なし」ではない)', () => {
    expect(versionErrors('buildSettings = {};').length).toBeGreaterThan(0);
  });

  it('タグを渡すと、その版であることまで見る', () => {
    const source = pbxproj('1.2.0', '10200');
    expect(versionErrors(source, 'v1.2.0')).toEqual([]);
    expect(versionErrors(source, 'v1.2.1')).toHaveLength(1);
  });

  const internal = { channel: 'internal' as const, version: '1.8.6', build: 10807 };

  it('内部版は同じ表示版と新buildをmanifest・タグ・両OSで一致させる', () => {
    expect(internalReleaseErrors(internal)).toEqual([]);
    expect(releaseForTag('v1.8.6-internal.10807', internal)).toEqual(internal);
    const source = `${pbxproj('1.8.6', '10807')}\n${pbxproj('1.8.6', '10807')}`;
    expect(versionErrors(source, 'v1.8.6-internal.10807', internal)).toEqual([]);
    expect(versionErrors(source, undefined, internal)).toEqual([]);
    expect(versionErrors(pbxproj('1.8.6', '10806'), undefined, internal)).not.toEqual([]);
    expect(versionErrors(pbxproj('1.8.5', '10807'), undefined, internal)).not.toEqual([]);
  });

  it('内部版を通常タグで作らず、manifestなし・タグ不一致も拒否する', () => {
    expect(() => releaseForTag('v1.8.6', internal)).toThrow();
    expect(() => releaseForTag('v1.8.6-internal.10807')).toThrow();
    expect(() => releaseForTag('v1.8.6-internal.10808', internal)).toThrow();
    expect(() => releaseForTag('v1.8.5-internal.10807', internal)).toThrow();
    expect(() => releaseForTag('v1.8.6-internal.010807', internal)).toThrow();
    expect(() => releaseForTag('v1.8.6-beta.10807', internal)).toThrow();
    expect(versionErrors(pbxproj('1.8.6', '10807'), 'v1.8.6', internal)).not.toEqual([]);
    expect(releaseForTag('v1.9.0')).toEqual({ version: '1.9.0', build: 10902, channel: 'release' });
  });

  it('使用済みの通常番号や将来のminor版へ及ぶ内部採番を拒否する', () => {
    for (const build of [10806, 10805, 10902, 10807.5, '10807', NaN, Infinity]) {
      expect(internalReleaseErrors({ ...internal, build })).not.toEqual([]);
    }
    for (const manifest of [
      null,
      [],
      {},
      { ...internal, channel: 'production' },
      { ...internal, version: '1.08.6' },
    ]) {
      expect(internalReleaseErrors(manifest)).not.toEqual([]);
    }
  });

  it('次minorへ採番するときは公開下限を明示し、その番号を内部版で使わない', () => {
    const next = {
      channel: 'internal' as const,
      version: '1.8.14',
      build: 10900,
      nextPublicVersionFloor: '1.9.1',
    };
    expect(internalReleaseErrors(next)).toEqual([]);
    expect(releaseForTag('v1.8.14-internal.10900', next)).toEqual({
      channel: 'internal',
      version: '1.8.14',
      build: 10900,
    });
    expect(versionErrors(pbxproj('1.8.14', '10900'), 'v1.8.14-internal.10900', next)).toEqual([]);
    expect(internalReleaseErrors({ ...next, build: 10903 })).not.toEqual([]);
    expect(internalReleaseErrors({ ...next, build: 11000 })).not.toEqual([]);
    for (const floor of ['1.8.99', '1.10.1', '2.0.0', '1.09.1', null, undefined]) {
      expect(internalReleaseErrors({ ...next, nextPublicVersionFloor: floor })).not.toEqual([]);
    }
    expect(publicReleaseErrors('1.9.0', next)).toEqual([]);
    expect(publicReleaseErrors('1.8.99', next)).not.toEqual([]);
    expect(publicReleaseErrors('1.9.1', next)).toEqual([]);
    expect(publicReleaseErrors('1.9.2', next)).toEqual([]);
    expect(() => releaseForTag('v1.9.1', next)).toThrow();
  });
});
