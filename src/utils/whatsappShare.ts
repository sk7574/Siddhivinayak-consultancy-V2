import {Capacitor, registerPlugin} from '@capacitor/core';
import {cleanAndValidateIndianMobile} from './contactLogic';

export type DirectWhatsAppFailureReason =
  | 'whatsapp_not_installed'
  | 'invalid_args'
  | 'launch_failed';

export interface DirectWhatsAppShareResult {
  opened: boolean;
  reason?: DirectWhatsAppFailureReason;
  packageName?: string;
  message?: string;
}

export interface WhatsAppSharePlugin {
  shareImageToWhatsApp(options: {
    fileUri: string;
    jid: string;
  }): Promise<DirectWhatsAppShareResult>;
}

export const WhatsAppShare = registerPlugin<WhatsAppSharePlugin>('WhatsAppShare');

export const WHATSAPP_NOT_INSTALLED_FALLBACK_MESSAGE =
  'WhatsApp is not installed on this device. Opening the standard share sheet instead.';

export const WHATSAPP_DIRECT_OPEN_FAILED_FALLBACK_MESSAGE =
  'Could not open WhatsApp chat directly. Opening the standard share sheet instead.';

/**
 * Formats a saved/entered Indian mobile number as `91` + 10-digit number
 * for WhatsApp direct chat intents (e.g., `919823012345`).
 */
export function formatWhatsAppNumber91(rawMobile?: string | null): string | null {
  if (!rawMobile) return null;
  const cleaned = cleanAndValidateIndianMobile(rawMobile);
  if (!cleaned.ok) {
    return null;
  }
  return `91${cleaned.mobile}`;
}

/**
 * Builds the WhatsApp chat JID (`91XXXXXXXXXX@s.whatsapp.net`) expected by
 * Android WhatsApp's `jid` intent extra.
 */
export function buildWhatsAppJid(rawMobile?: string | null): string | null {
  const num91 = formatWhatsAppNumber91(rawMobile);
  if (!num91) return null;
  return `${num91}@s.whatsapp.net`;
}

/**
 * Attempts direct WhatsApp image share via the native Android plugin.
 * Never throws: any runtime/bridge exception is normalized into `launch_failed`
 * so callers can seamlessly fall back to the standard share sheet.
 */
export async function tryNativeDirectWhatsAppShare(options: {
  fileUri: string;
  jid: string;
}): Promise<DirectWhatsAppShareResult> {
  if (!Capacitor.isNativePlatform()) {
    return {
      opened: false,
      reason: 'launch_failed',
      message: 'Direct WhatsApp share is only supported on Android.',
    };
  }

  try {
    const res = await WhatsAppShare.shareImageToWhatsApp({
      fileUri: options.fileUri,
      jid: options.jid,
    });
    if (res && res.opened) {
      return {
        opened: true,
        packageName: res.packageName,
      };
    }
    return {
      opened: false,
      reason: res?.reason ?? 'launch_failed',
      message: res?.message,
    };
  } catch (err) {
    return {
      opened: false,
      reason: 'launch_failed',
      message: err instanceof Error ? err.message : String(err ?? ''),
    };
  }
}
