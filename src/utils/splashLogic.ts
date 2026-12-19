export const APP_LOGO_SRC = '/assets/app-logo.jpg';
export const SPLASH_IMAGE_SRC = '/assets/splash-screen.jpg';

export const SPLASH_HOLD_MS = 2150;
export const SPLASH_FADE_MS = 350;
export const SPLASH_TOTAL_MS = SPLASH_HOLD_MS + SPLASH_FADE_MS;

export type SplashPhase = 'visible' | 'fading' | 'done';

export function shouldShowLaunchSplash(search?: string): boolean {
  if (!search) {
    return true;
  }
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  return params.get('autostart') !== '1';
}

export function getSplashTimings(): {
  holdMs: number;
  fadeMs: number;
  totalMs: number;
} {
  return {
    holdMs: SPLASH_HOLD_MS,
    fadeMs: SPLASH_FADE_MS,
    totalMs: SPLASH_TOTAL_MS,
  };
}
