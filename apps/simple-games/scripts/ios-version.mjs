#!/usr/bin/env node
/**
 * iOS の版をタグに合わせるための道具(docs/RELEASE_CHECKLIST.md §4.7 / §7)。
 *
 *   node scripts/ios-version.mjs check              内部の整合だけを見る(CI で毎回)
 *   node scripts/ios-version.mjs check --tag v1.2.0 タグと一致するかまで見る(リリース時)
 *   node scripts/ios-version.mjs set 1.2.0          pbxproj の 2 つの値を書き直す
 *   node scripts/ios-version.mjs set-internal 1.8.6 10807  同じ版の内部テストを再採番
 *   node scripts/ios-version.mjs resolve --tag v1.8.6-internal.10807  Android CI 用
 *
 * Android の版は git タグから導出されるのでソースに版が無い
 * (.github/workflows/android-release.yml)。iOS はそうできない —— Archive は
 * Mac の上で人間が回すので、`MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` は
 * Xcode プロジェクトに書かれた値がそのまま出荷される(ios/ExportOptions.plist の
 * `manageAppVersionAndBuildNumber` = false)。手で持つ値は必ず腐る:
 * 実際 v1.0.1 から v1.1.2 までの 4 つのタグの間、pbxproj は 1.0 / 1 のままだった。
 *
 * だからここで機械が見る。守るのは 3 つ:
 *
 *   1. `MARKETING_VERSION` が正規形の MAJOR.MINOR.PATCH(先頭ゼロなし・
 *      minor / patch は 100 未満)であること —— Android の versionCode と
 *      同じ制約。両ストアの版を同じ数から作るため。
 *   2. 通常は major * 10000 + minor * 100 + patch で導く。内部テストを
 *      同じ表示版で再配布する場合だけ internal-release.json の採番を使う。
 *      タグ・manifest・iOS・Android の全てを一致させ、通常タグへの混入を防ぐ。
 *   3. Debug / Release の両方が同じ値を持つこと。片方だけ上げると、
 *      手元で確かめた版と出荷した版が違うものになる。
 *
 * `--tag` を渡すと 4 つ目 —— そのタグの版であること —— まで見る。タグを打つ
 * ワークフローが唯一「このリリースは何番か」を知っている場所なので、
 * iOS の版がそこからずれていたらリリースを止める。
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PBXPROJ = join(HERE, '..', 'ios/App/App.xcodeproj/project.pbxproj');
const INTERNAL_RELEASE = join(HERE, '..', 'internal-release.json');

/** Android の versionCode と同じ式(android-release.yml「Resolve version from tag」)。 */
export function buildNumberFor(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  const base = major * 10000 + minor * 100 + patch;
  // 10900/10901 were shipped internally before public 1.9.0. Keep all future builds increasing.
  return base >= 10900 ? base + 2 : base;
}

/** 先頭ゼロを認めないのは Android と同じ理由: 1.01.0 と 1.1.0 が同じ番号になる。 */
const CANONICAL = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

export function validateVersion(version) {
  if (typeof version !== 'string' || !CANONICAL.test(version)) {
    return `版は MAJOR.MINOR.PATCH の形にしてください(先頭ゼロなし。受け取った値: ${version})`;
  }
  const [, , minor, patch] = CANONICAL.exec(version);
  if (Number(minor) >= 100 || Number(patch) >= 100) {
    return `minor / patch は 100 未満にしてください(${version} はビルド番号が別の版と衝突します)`;
  }
  const build = buildNumberFor(version);
  if (!Number.isSafeInteger(build) || build < 1 || build > 2100000000) {
    return `版から導くビルド番号が Android の範囲外です: ${version}`;
  }
  return null;
}

/** 原則は次のminor未満。越える場合も、明示した次minor内の公開下限未満に限定する。 */
export function internalReleaseErrors(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return ['内部テスト manifest はオブジェクトで指定してください。'];
  }
  const errors = [];
  if (manifest.channel !== 'internal') errors.push('内部テストの channel は internal が必要です。');
  const invalid = validateVersion(manifest.version);
  if (invalid) errors.push(invalid);
  const base = invalid ? 0 : buildNumberFor(manifest.version);
  const [major, minor] = invalid ? [0, 0] : manifest.version.split('.').map(Number);
  const nextMinor = buildNumberFor(minor === 99 ? `${major + 1}.0.0` : `${major}.${minor + 1}.0`);
  let ceiling = nextMinor;
  if (Object.hasOwn(manifest, 'nextPublicVersionFloor')) {
    const invalidFloor = validateVersion(manifest.nextPublicVersionFloor);
    const floor = invalidFloor ? 0 : buildNumberFor(manifest.nextPublicVersionFloor);
    if (invalidFloor || floor < nextMinor || floor >= nextMinor + 100) {
      errors.push('nextPublicVersionFloor は直後の minor 内の正規の公開版を指定してください。');
    } else ceiling = floor;
  }
  if (
    !Number.isSafeInteger(manifest.build) ||
    manifest.build <= base ||
    manifest.build >= ceiling ||
    manifest.build > 2100000000
  ) {
    errors.push(
      '内部テストの build は通常の番号より大きく、次の minor 版または明示した公開下限の番号より小さくしてください。',
    );
  }
  return errors;
}

/** 公開版へ移る時は、表示版とは別に実際の内部配布番号を必ず超える。 */
export function publicReleaseErrors(version, manifest) {
  if (!manifest) return [];
  const errors = internalReleaseErrors(manifest);
  const invalid = validateVersion(version);
  if (invalid) errors.push(invalid);
  if (errors.length) return errors;
  return buildNumberFor(version) <= manifest.build
    ? [`公開版のビルド番号は配布済みの ${manifest.build} を超える必要があります。`]
    : [];
}

function readInternalRelease() {
  return existsSync(INTERNAL_RELEASE)
    ? JSON.parse(readFileSync(INTERNAL_RELEASE, 'utf8'))
    : undefined;
}

/** 同じ parser を iOS の照合と Android CI の採番の両方で使う。 */
export function releaseForTag(tag, manifest) {
  const internal = /^v(.+)-internal\.([1-9][0-9]*)$/.exec(tag);
  if (internal) {
    const errors = internalReleaseErrors(manifest);
    if (errors.length) throw new Error(errors.join('\n'));
    if (manifest.version !== internal[1] || String(manifest.build) !== internal[2]) {
      throw new Error('内部テストのタグと internal-release.json が一致しません。');
    }
    return { version: manifest.version, build: manifest.build, channel: 'internal' };
  }
  const version = tag.startsWith('v') ? tag.slice(1) : tag;
  const invalid = validateVersion(version);
  if (invalid) throw new Error(invalid);
  if (manifest !== undefined) {
    throw new Error('内部テスト manifest がある版を通常のリリースタグで配布できません。');
  }
  return { version, build: buildNumberFor(version), channel: 'release' };
}

function readPbxproj() {
  return readFileSync(PBXPROJ, 'utf8');
}

function valuesOf(source, key) {
  return [...source.matchAll(new RegExp(`^\\s*${key} = (.+);$`, 'gm'))].map((m) => m[1]);
}

/**
 * pbxproj の中身だけを見る純関数。CLI と `src/test/iosVersion.test.ts` の
 * 両方がここを呼ぶ —— CI のステップだけに置くと、手元の `pnpm test` が
 * 緑のままタグを打ててしまう。
 */
export function versionErrors(source, tag, manifest) {
  const marketing = valuesOf(source, 'MARKETING_VERSION');
  const build = valuesOf(source, 'CURRENT_PROJECT_VERSION');
  const errors = [];
  if (manifest !== undefined) {
    const manifestErrors = internalReleaseErrors(manifest);
    if (manifestErrors.length) return manifestErrors;
  }

  // 0 件は「設定が消えた」であって「問題なし」ではない。cap sync や Xcode の
  // 移行でキーごと落ちたときに黙って通らないようにする。
  if (marketing.length === 0) errors.push('MARKETING_VERSION が pbxproj にありません。');
  if (build.length === 0) errors.push('CURRENT_PROJECT_VERSION が pbxproj にありません。');

  const uniqueMarketing = [...new Set(marketing)];
  const uniqueBuild = [...new Set(build)];
  if (uniqueMarketing.length > 1) {
    errors.push(
      `Debug / Release の MARKETING_VERSION が食い違っています: ${uniqueMarketing.join(' / ')}`,
    );
  }
  if (uniqueBuild.length > 1) {
    errors.push(
      `Debug / Release の CURRENT_PROJECT_VERSION が食い違っています: ${uniqueBuild.join(' / ')}`,
    );
  }

  const version = uniqueMarketing[0];
  if (version) {
    const invalid = validateVersion(version);
    if (invalid) {
      errors.push(`MARKETING_VERSION: ${invalid}`);
    } else if (uniqueBuild.length === 1) {
      if (manifest !== undefined && manifest.version !== version) {
        errors.push('MARKETING_VERSION と内部テスト manifest の版が一致しません。');
      }
      const expected = String(manifest === undefined ? buildNumberFor(version) : manifest.build);
      if (uniqueBuild[0] !== expected) {
        errors.push(
          `CURRENT_PROJECT_VERSION は ${expected} のはずです(版の設定から導出。実際の値: ${uniqueBuild[0]})`,
        );
      }
    }
  }

  if (tag !== undefined) {
    try {
      const tagged = releaseForTag(tag, manifest);
      if (version !== tagged.version || uniqueBuild[0] !== String(tagged.build)) {
        errors.push(`タグ ${tag} と iOS の版 ${version} / ${uniqueBuild[0]} が一致しません。`);
      }
    } catch (error) {
      errors.push(error.message);
    }
  }

  return errors;
}

/** リポジトリの pbxproj をそのまま見る(テストもこれを呼んで実物を見る)。 */
export function pbxprojErrors(tag) {
  return versionErrors(readPbxproj(), tag, readInternalRelease());
}

function check(tag) {
  const source = readPbxproj();
  const errors = versionErrors(source, tag, readInternalRelease());

  if (errors.length > 0) {
    console.error('iOS の版が揃っていません:');
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  const [version] = valuesOf(source, 'MARKETING_VERSION');
  const [build] = valuesOf(source, 'CURRENT_PROJECT_VERSION');
  console.log(`ok  iOS: MARKETING_VERSION ${version} / CURRENT_PROJECT_VERSION ${build}`);
}

function set(version, internalBuild, publicFloor) {
  const invalid = validateVersion(version);
  if (invalid) {
    console.error(invalid);
    process.exit(1);
  }
  const source = readPbxproj();
  const previous = readInternalRelease();
  if (internalBuild === undefined) {
    const errors = publicReleaseErrors(version, previous);
    if (errors.length) throw new Error(errors.join('\n'));
  }
  const floor = publicFloor ?? previous?.nextPublicVersionFloor;
  const manifest =
    internalBuild === undefined
      ? undefined
      : {
          channel: 'internal',
          version,
          build: Number(internalBuild),
          ...(floor === undefined ? {} : { nextPublicVersionFloor: floor }),
        };
  if (manifest !== undefined) {
    const errors = internalReleaseErrors(manifest);
    if (errors.length) throw new Error(errors.join('\n'));
  }
  const build = manifest?.build ?? buildNumberFor(version);
  const updated = source
    .replace(/^(\s*)MARKETING_VERSION = .+;$/gm, `$1MARKETING_VERSION = ${version};`)
    .replace(/^(\s*)CURRENT_PROJECT_VERSION = .+;$/gm, `$1CURRENT_PROJECT_VERSION = ${build};`);
  const errors = versionErrors(updated, undefined, manifest);
  if (errors.length) throw new Error(errors.join('\n'));
  if (manifest) {
    writeFileSync(INTERNAL_RELEASE, `${JSON.stringify(manifest, null, 2)}\n`);
  } else {
    rmSync(INTERNAL_RELEASE, { force: true });
  }
  writeFileSync(PBXPROJ, updated);
  console.log(
    `iOS: MARKETING_VERSION ${version} / CURRENT_PROJECT_VERSION ${build} に更新しました。`,
  );
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'check') {
    const tagIndex = rest.indexOf('--tag');
    if (tagIndex !== -1 && !rest[tagIndex + 1]) {
      console.error('--tag にはタグ名が要ります: node scripts/ios-version.mjs check --tag v1.2.0');
      process.exit(1);
    }
    check(tagIndex === -1 ? undefined : rest[tagIndex + 1]);
  } else if (command === 'resolve') {
    const tagIndex = rest.indexOf('--tag');
    if (tagIndex === -1 || !rest[tagIndex + 1]) throw new Error('resolve には --tag が必要です。');
    const release = releaseForTag(rest[tagIndex + 1], readInternalRelease());
    console.log(`name=${release.version}\ncode=${release.build}\nchannel=${release.channel}`);
  } else if (command === 'set' || command === 'set-internal') {
    if (!rest[0]) {
      console.error('版を渡してください: node scripts/ios-version.mjs set 1.2.0');
      process.exit(1);
    }
    if (command === 'set-internal' && !/^[1-9][0-9]*$/.test(rest[1] ?? '')) {
      throw new Error('set-internal には整数のビルド番号が必要です。');
    }
    const floorIndex = rest.indexOf('--public-floor');
    if (floorIndex !== -1 && (command !== 'set-internal' || !rest[floorIndex + 1]))
      throw new Error('--public-floor は set-internal に公開版の下限とともに指定してください。');
    set(
      rest[0],
      command === 'set-internal' ? rest[1] : undefined,
      floorIndex === -1 ? undefined : rest[floorIndex + 1],
    );
  } else {
    console.error(
      '使い方: node scripts/ios-version.mjs check [--tag <tag>] | resolve --tag <tag> | set <version> | set-internal <version> <build> [--public-floor <version>]',
    );
    process.exit(1);
  }
}

/* テストは versionErrors / pbxprojErrors を import するだけなので、
   直接起動されたときにしか CLI は動かない。 */
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
