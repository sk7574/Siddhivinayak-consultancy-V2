import type {StoredAccount} from './authLogic';
import type {ContactRecord} from './contactLogic';
import type {HistoryRecord} from './historyLogic';
import type {ProductRecord} from './productLogic';
import type {TemplateRecord} from './templateLogic';

export const BACKUP_SCHEMA_ID = 'siddhivinayak-agri-backup-v1' as const;
export const BACKUP_REMINDER_DAYS = 7;
export const BACKUP_REMINDER_MS = BACKUP_REMINDER_DAYS * 24 * 60 * 60 * 1000;
export const BACKUP_REMINDER_SNOOZE_HOURS = 24;
export const BACKUP_REMINDER_SNOOZE_MS = BACKUP_REMINDER_SNOOZE_HOURS * 60 * 60 * 1000;

export const FIXED_BACKUP_FOLDER = 'Siddhivinayak' as const;
export const FIXED_BACKUP_FILENAME = 'Siddhivinayak-Backup.json' as const;
export const FIXED_BACKUP_PREVIOUS_FILENAME = 'Siddhivinayak-Backup-Previous.json' as const;
export const FIXED_BACKUP_ANDROID_PATH = `${FIXED_BACKUP_FOLDER}/${FIXED_BACKUP_FILENAME}` as const;
export const FIXED_BACKUP_PREVIOUS_ANDROID_PATH =
  `${FIXED_BACKUP_FOLDER}/${FIXED_BACKUP_PREVIOUS_FILENAME}` as const;
export const FIXED_BACKUP_DISPLAY_LOCATION =
  `Documents/${FIXED_BACKUP_FOLDER}/${FIXED_BACKUP_FILENAME}` as const;
export const BACKUP_SAVED_ANDROID_MESSAGE =
  `Backup saved to ${FIXED_BACKUP_DISPLAY_LOCATION}` as const;

export interface AppBackupPayload {
  schema: typeof BACKUP_SCHEMA_ID;
  version: 1;
  exportedAt: number;
  lastBackupAt: number;
  authAccount: StoredAccount | null;
  products: ProductRecord[];
  basalDoses: ProductRecord[];
  template: TemplateRecord | null;
  history: HistoryRecord[];
  contacts?: ContactRecord[];
  scheduleFontPercent?: number;
  scheduleFontLocked?: boolean;
  scheduleStartPositionPercent?: number;
  scheduleStartPositionLocked?: boolean;
}

export function buildBackupFilename(_now: number = Date.now()): string {
  return FIXED_BACKUP_FILENAME;
}

export function serializeBackupPayload(payload: AppBackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseAndValidateBackupJson(
  rawText: string
): {ok: true; payload: AppBackupPayload} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {ok: false, error: 'Selected file is not a valid JSON backup file.'};
  }

  if (!isObjectRecord(parsed)) {
    return {ok: false, error: 'Invalid backup file structure.'};
  }

  if (parsed.schema !== BACKUP_SCHEMA_ID || parsed.version !== 1) {
    return {
      ok: false,
      error: 'Unsupported backup file. Please choose a Siddhivinayak Agri Consultancy backup file.',
    };
  }

  if (
    !Array.isArray(parsed.products) ||
    !Array.isArray(parsed.basalDoses) ||
    !Array.isArray(parsed.history)
  ) {
    return {ok: false, error: 'Backup file is missing required data lists.'};
  }

  if (parsed.authAccount !== null && parsed.authAccount !== undefined) {
    if (
      !isObjectRecord(parsed.authAccount) ||
      typeof parsed.authAccount.username !== 'string' ||
      typeof parsed.authAccount.passwordHash !== 'string'
    ) {
      return {ok: false, error: 'Backup file contains invalid account information.'};
    }
  }

  if (parsed.template !== null && parsed.template !== undefined) {
    if (
      !isObjectRecord(parsed.template) ||
      typeof parsed.template.dataUrl !== 'string' ||
      typeof parsed.template.fileName !== 'string'
    ) {
      return {ok: false, error: 'Backup file contains an invalid template entry.'};
    }
  }

  const exportedAt =
    typeof parsed.exportedAt === 'number' && Number.isFinite(parsed.exportedAt)
      ? parsed.exportedAt
      : Date.now();
  const lastBackupAt =
    typeof parsed.lastBackupAt === 'number' && Number.isFinite(parsed.lastBackupAt)
      ? parsed.lastBackupAt
      : exportedAt;

  const scheduleFontPercent =
    typeof parsed.scheduleFontPercent === 'number' && Number.isFinite(parsed.scheduleFontPercent)
      ? parsed.scheduleFontPercent
      : undefined;
  const scheduleFontLocked =
    typeof parsed.scheduleFontLocked === 'boolean' ? parsed.scheduleFontLocked : undefined;
  const scheduleStartPositionPercent =
    typeof parsed.scheduleStartPositionPercent === 'number' &&
    Number.isFinite(parsed.scheduleStartPositionPercent)
      ? parsed.scheduleStartPositionPercent
      : undefined;
  const scheduleStartPositionLocked =
    typeof parsed.scheduleStartPositionLocked === 'boolean'
      ? parsed.scheduleStartPositionLocked
      : undefined;

  let validatedContacts: ContactRecord[] | undefined;
  if (parsed.contacts !== undefined) {
    if (!Array.isArray(parsed.contacts)) {
      return {ok: false, error: 'Backup file contains an invalid contacts list.'};
    }
    const cleanList: ContactRecord[] = [];
    for (const item of parsed.contacts) {
      if (
        !isObjectRecord(item) ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        typeof item.mobile !== 'string'
      ) {
        return {ok: false, error: 'Backup file contains an invalid contact entry.'};
      }
      cleanList.push({
        id: item.id,
        name: item.name,
        mobile: item.mobile,
        createdAt:
          typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
            ? item.createdAt
            : exportedAt,
        updatedAt:
          typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
            ? item.updatedAt
            : exportedAt,
      });
    }
    validatedContacts = cleanList;
  }

  return {
    ok: true,
    payload: {
      schema: BACKUP_SCHEMA_ID,
      version: 1,
      exportedAt,
      lastBackupAt,
      authAccount: (parsed.authAccount as StoredAccount | null | undefined) ?? null,
      products: parsed.products as ProductRecord[],
      basalDoses: parsed.basalDoses as ProductRecord[],
      template: (parsed.template as TemplateRecord | null | undefined) ?? null,
      history: parsed.history as HistoryRecord[],
      ...(validatedContacts !== undefined ? {contacts: validatedContacts} : {}),
      ...(scheduleFontPercent !== undefined ? {scheduleFontPercent} : {}),
      ...(scheduleFontLocked !== undefined ? {scheduleFontLocked} : {}),
      ...(scheduleStartPositionPercent !== undefined ? {scheduleStartPositionPercent} : {}),
      ...(scheduleStartPositionLocked !== undefined ? {scheduleStartPositionLocked} : {}),
    },
  };
}

export function validateSerializedBackupCompleteness(
  rawText: string,
  expectedPayload?: AppBackupPayload
): {ok: true; payload: AppBackupPayload} | {ok: false; error: string} {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return {ok: false, error: 'Backup validation failed: generated backup file is empty.'};
  }

  const parsed = parseAndValidateBackupJson(rawText);
  if (!parsed.ok) {
    return parsed;
  }

  if (expectedPayload) {
    const p = parsed.payload;
    if (
      p.exportedAt !== expectedPayload.exportedAt ||
      p.lastBackupAt !== expectedPayload.lastBackupAt ||
      p.products.length !== expectedPayload.products.length ||
      p.basalDoses.length !== expectedPayload.basalDoses.length ||
      p.history.length !== expectedPayload.history.length ||
      (p.contacts?.length ?? 0) !== (expectedPayload.contacts?.length ?? 0) ||
      (p.template !== null) !== (expectedPayload.template !== null) ||
      (p.authAccount !== null) !== (expectedPayload.authAccount !== null)
    ) {
      return {
        ok: false,
        error: 'Backup validation failed: generated backup data is incomplete.',
      };
    }
  }

  return parsed;
}

export function shouldShowBackupReminder(
  lastBackupAt: number | null,
  accountCreatedAt: number | null,
  now: number = Date.now()
): boolean {
  const reference = lastBackupAt ?? accountCreatedAt;
  if (reference === null || !Number.isFinite(reference)) {
    return false;
  }
  return now - reference >= BACKUP_REMINDER_MS;
}

export function getDaysSinceTimestamp(timestamp: number | null, now: number = Date.now()): number | null {
  if (timestamp === null || !Number.isFinite(timestamp)) return null;
  return Math.max(0, Math.floor((now - timestamp) / (24 * 60 * 60 * 1000)));
}

export interface HomeBackupReminderInput {
  hasData: boolean;
  lastBackupAt: number | null;
  snoozedUntil: number | null;
  nowMs?: number;
}

export interface HomeBackupReminderState {
  shouldShow: boolean;
  title: string;
  message: string;
  daysSinceBackup: number | null;
}

export function evaluateHomeBackupReminder({
  hasData,
  lastBackupAt,
  snoozedUntil,
  nowMs = Date.now(),
}: HomeBackupReminderInput): HomeBackupReminderState {
  if (snoozedUntil !== null && Number.isFinite(snoozedUntil) && nowMs < snoozedUntil) {
    return {
      shouldShow: false,
      title: '',
      message: '',
      daysSinceBackup: getDaysSinceTimestamp(lastBackupAt, nowMs),
    };
  }

  if (lastBackupAt === null || !Number.isFinite(lastBackupAt)) {
    if (!hasData) {
      return {
        shouldShow: false,
        title: '',
        message: '',
        daysSinceBackup: null,
      };
    }

    return {
      shouldShow: true,
      title: 'Backup Pending',
      message: 'You have not taken a backup yet. Take a backup to keep your data safe.',
      daysSinceBackup: null,
    };
  }

  if (nowMs - lastBackupAt >= BACKUP_REMINDER_MS) {
    const daysSinceBackup = getDaysSinceTimestamp(lastBackupAt, nowMs) ?? BACKUP_REMINDER_DAYS;
    return {
      shouldShow: true,
      title: 'Backup Pending',
      message: `Last backup was ${daysSinceBackup} days ago. Take a fresh backup to keep your data safe.`,
      daysSinceBackup,
    };
  }

  return {
    shouldShow: false,
    title: '',
    message: '',
    daysSinceBackup: getDaysSinceTimestamp(lastBackupAt, nowMs),
  };
}
