import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nativeAdEnvironment } from './build-native.mjs';

const source = {
  ADMOB_ANDROID_APP_ID: 'android-app',
  ADMOB_ANDROID_BANNER_ID: 'android-banner',
  ADMOB_ANDROID_REWARDED_ID: 'android-reward',
  ADMOB_IOS_APP_ID: 'ios-app',
  ADMOB_IOS_BANNER_ID: 'ios-banner',
  ADMOB_IOS_REWARDED_ID: 'ios-reward',
  VITE_ADMOB_ANDROID_REWARDED_ID: 'stale-inherited-android-unit',
  VITE_ADMOB_IOS_REWARDED_ID: 'stale-inherited-ios-unit',
  VITE_ADMOB_USE_TEST_ADS: 'true',
};

for (const platform of ['ios', 'android']) {
  test(`${platform} production selects only its explicit units and existing app ID`, () => {
    const result = nativeAdEnvironment(platform, 'production', source);
    const own = platform.toUpperCase();
    const other = platform === 'ios' ? 'ANDROID' : 'IOS';
    assert.equal(result[`ADMOB_${own}_APP_ID`], source[`ADMOB_${own}_APP_ID`]);
    assert.equal(result[`VITE_ADMOB_${own}_BANNER_ID`], source[`ADMOB_${own}_BANNER_ID`]);
    assert.equal(result[`VITE_ADMOB_${own}_REWARDED_ID`], source[`ADMOB_${own}_REWARDED_ID`]);
    assert.equal(result[`VITE_ADMOB_${other}_BANNER_ID`], '');
    assert.equal(result[`VITE_ADMOB_${other}_REWARDED_ID`], '');
    assert.equal(result[`ADMOB_${other}_APP_ID`], '');
    assert.equal(result.VITE_ADMOB_USE_TEST_ADS, '');
  });

  for (const mode of ['test', 'disabled']) {
    test(`${platform} ${mode} never carries production identifiers`, () => {
      const result = nativeAdEnvironment(platform, mode, source);
      for (const [key, value] of Object.entries(result)) {
        assert.equal(value, key === 'VITE_ADMOB_USE_TEST_ADS' && mode === 'test' ? 'true' : '');
      }
    });
  }
}

test('production cannot use an app ID from the other OS or a stale VITE unit', () => {
  assert.throws(() =>
    nativeAdEnvironment('ios', 'production', { ...source, ADMOB_IOS_APP_ID: '' }),
  );
  assert.throws(() =>
    nativeAdEnvironment('ios', 'production', {
      ...source,
      ADMOB_IOS_BANNER_ID: '',
      ADMOB_IOS_REWARDED_ID: '',
    }),
  );
});

test('a missing reward unit disables only the reward surface', () => {
  const result = nativeAdEnvironment('ios', 'production', {
    ...source,
    ADMOB_IOS_REWARDED_ID: '',
  });
  assert.equal(result.VITE_ADMOB_IOS_BANNER_ID, 'ios-banner');
  assert.equal(result.VITE_ADMOB_IOS_REWARDED_ID, '');
});

test('rejects misspelled platform and mode instead of silently selecting an OS', () => {
  assert.throws(() => nativeAdEnvironment('web', 'test', source));
  assert.throws(() => nativeAdEnvironment('ios', 'prod', source));
});
