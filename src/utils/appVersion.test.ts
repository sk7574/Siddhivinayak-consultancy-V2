import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBuildVersion,
  formatOneDecimalVersion,
  getFallbackAppVersion,
  resolveAppVersion,
} from './appVersion';

test('calculateBuildVersion keeps major version 1 and increments 1.9 -> 1.10 -> 1.11 without jumping to 2.0', () => {
  assert.deepEqual(calculateBuildVersion(1), {versionName: '1.1', versionCode: 11});
  assert.deepEqual(calculateBuildVersion(8), {versionName: '1.8', versionCode: 18});
  assert.deepEqual(calculateBuildVersion(9), {versionName: '1.9', versionCode: 19});
  assert.deepEqual(calculateBuildVersion(10), {versionName: '1.10', versionCode: 20});
  assert.deepEqual(calculateBuildVersion(11), {versionName: '1.11', versionCode: 21});
  assert.deepEqual(calculateBuildVersion(12), {versionName: '1.12', versionCode: 22});
  assert.deepEqual(calculateBuildVersion(20), {versionName: '1.20', versionCode: 30});
});

test('calculateBuildVersion ensures versionCode strictly exceeds baseline 2 and handles missing/invalid BUILD_NUMBER', () => {
  const first = calculateBuildVersion(undefined);
  assert.equal(first.versionName, '1.1');
  assert.ok(first.versionCode > 2);

  const invalid = calculateBuildVersion('abc');
  assert.deepEqual(invalid, {versionName: '1.1', versionCode: 11});
});

test('formatOneDecimalVersion normalizes semver and multi-digit minor versions cleanly', () => {
  assert.equal(formatOneDecimalVersion('1.0.0'), '1.0');
  assert.equal(formatOneDecimalVersion('1.1.0'), '1.1');
  assert.equal(formatOneDecimalVersion('1.10.0'), '1.10');
  assert.equal(formatOneDecimalVersion('1.11'), '1.11');
  assert.equal(formatOneDecimalVersion(''), '1.0');
  assert.equal(getFallbackAppVersion(), '1.0');
});

test('resolveAppVersion reads native version in APK and falls back to project config in browser', async () => {
  const webVersion = await resolveAppVersion({
    isNative: () => false,
    getInfo: async () => ({version: '9.9'}),
  });
  assert.equal(webVersion, '1.0');

  const apkVersion = await resolveAppVersion({
    isNative: () => true,
    getInfo: async () => ({version: '1.10'}),
  });
  assert.equal(apkVersion, '1.10');

  const apkFallbackOnError = await resolveAppVersion({
    isNative: () => true,
    getInfo: async () => {
      throw new Error('unavailable');
    },
  });
  assert.equal(apkFallbackOnError, '1.0');
});
