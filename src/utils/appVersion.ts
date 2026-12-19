import {App as CapacitorApp} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';

declare const __APP_VERSION__: string | undefined;

export const DEFAULT_FALLBACK_APP_VERSION = '1.0';
export const BASE_VERSION_TENTHS = 10; // Represents 1.0
export const DEFAULT_BUILD_NUMBER_OFFSET = 0;
export const DEFAULT_VERSION_CODE_OFFSET = 10;

export interface ComputedBuildVersion {
  versionName: string;
  versionCode: number;
}

export function formatOneDecimalVersion(rawVersion?: string | null): string {
  const trimmed = rawVersion?.trim() ?? '';
  if (!trimmed) {
    return DEFAULT_FALLBACK_APP_VERSION;
  }
  const match = trimmed.match(/^(\d+)\.(\d+)/);
  if (match) {
    return `${match[1]}.${match[2]}`;
  }
  return trimmed;
}

export function calculateBuildVersion(
  buildNumberInput: number | string | undefined,
  options?: {
    baseTenths?: number;
    buildNumberOffset?: number;
    versionCodeOffset?: number;
  }
): ComputedBuildVersion {
  const parsed =
    typeof buildNumberInput === 'number'
      ? buildNumberInput
      : Number.parseInt(String(buildNumberInput ?? '1'), 10);
  const buildNum = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;

  const baseTenths = options?.baseTenths ?? BASE_VERSION_TENTHS;
  const buildOffset = options?.buildNumberOffset ?? DEFAULT_BUILD_NUMBER_OFFSET;
  const codeOffset = options?.versionCodeOffset ?? DEFAULT_VERSION_CODE_OFFSET;

  const step = Math.max(1, buildNum + buildOffset);
  const totalTenths = baseTenths + step;
  const versionName = `${Math.floor(totalTenths / 10)}.${totalTenths % 10}`;
  const versionCode = codeOffset + step;

  return {versionName, versionCode};
}

export function getFallbackAppVersion(): string {
  const injected = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : undefined;
  return formatOneDecimalVersion(injected ?? DEFAULT_FALLBACK_APP_VERSION);
}

export interface NativeAppInfoReader {
  isNative: () => boolean;
  getInfo: () => Promise<{version?: string}>;
}

const defaultNativeReader: NativeAppInfoReader = {
  isNative: () => Capacitor.isNativePlatform(),
  getInfo: () => CapacitorApp.getInfo(),
};

export async function resolveAppVersion(
  reader: NativeAppInfoReader = defaultNativeReader
): Promise<string> {
  const fallback = getFallbackAppVersion();
  if (!reader.isNative()) {
    return fallback;
  }
  try {
    const info = await reader.getInfo();
    const clean = info.version?.trim();
    return clean ? formatOneDecimalVersion(clean) : fallback;
  } catch {
    return fallback;
  }
}
