import fs from 'node:fs';

const MAJOR_VERSION = 1; // Fixed major version: increments 1.9 -> 1.10 -> 1.11 (never auto-bumps to 2.0)
const MINOR_OFFSET = 0;
const BUILD_NUMBER_OFFSET = 0;
const VERSION_CODE_OFFSET = 10; // Strictly higher than baseline versionCode 2

export function computeBuildVersion(rawBuildNumber = process.env.BUILD_NUMBER) {
  const parsed = Number.parseInt(String(rawBuildNumber ?? '1'), 10);
  const buildNum = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  const step = Math.max(1, buildNum + BUILD_NUMBER_OFFSET);
  const versionName = `${MAJOR_VERSION}.${MINOR_OFFSET + step}`;
  const versionCode = VERSION_CODE_OFFSET + step;
  return {buildNum, versionName, versionCode};
}

const isDryRun = process.argv.includes('--dry-run');
const {versionName, versionCode} = computeBuildVersion();

if (!isDryRun) {
  const gradlePath = 'android/app/build.gradle';
  const originalGradle = fs.readFileSync(gradlePath, 'utf8');
  if (!/versionCode\s+\d+/.test(originalGradle) || !/versionName\s+"[^"]+"/.test(originalGradle)) {
    throw new Error('Could not locate versionCode/versionName in android/app/build.gradle');
  }
  const updatedGradle = originalGradle
    .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
    .replace(/versionName\s+"[^"]+"/, `versionName "${versionName}"`);
  fs.writeFileSync(gradlePath, updatedGradle, 'utf8');

  const pkgPath = 'package.json';
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = `${versionName}.0`;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  if (process.env.CM_ENV) {
    fs.appendFileSync(process.env.CM_ENV, `VITE_APP_VERSION=${versionName}\n`);
  }
}

console.log(`Building version ${versionName} (code ${versionCode})`);
