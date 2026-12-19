import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_LOGO_SRC,
  SPLASH_FADE_MS,
  SPLASH_HOLD_MS,
  SPLASH_IMAGE_SRC,
  SPLASH_TOTAL_MS,
  getSplashTimings,
  shouldShowLaunchSplash,
} from './splashLogic';

test('splash assets point to exact local public/assets files for offline use', () => {
  assert.equal(APP_LOGO_SRC, '/assets/app-logo.jpg');
  assert.equal(SPLASH_IMAGE_SRC, '/assets/splash-screen.jpg');
});

test('splash screen timing holds and fades smoothly around 2.5 seconds total', () => {
  const timings = getSplashTimings();
  assert.equal(timings.holdMs, SPLASH_HOLD_MS);
  assert.equal(timings.fadeMs, SPLASH_FADE_MS);
  assert.equal(timings.totalMs, SPLASH_TOTAL_MS);
  assert.equal(timings.totalMs, 2500);
});

test('shouldShowLaunchSplash shows by default and skips only on ?autostart=1', () => {
  assert.equal(shouldShowLaunchSplash(''), true);
  assert.equal(shouldShowLaunchSplash('?tab=home'), true);
  assert.equal(shouldShowLaunchSplash('?autostart=0'), true);
  assert.equal(shouldShowLaunchSplash('?autostart=1'), false);
  assert.equal(shouldShowLaunchSplash('foo=bar&autostart=1'), false);
});
