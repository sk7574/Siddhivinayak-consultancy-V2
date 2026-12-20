import {
  hashPassword,
  validateAccountCreation,
  validateLoginInput,
  verifyCredentials,
  type AuthSession,
  type StoredAccount,
} from '../utils/authLogic';
import {
  BACKUP_REMINDER_SNOOZE_MS,
  BACKUP_SCHEMA_ID,
  getDaysSinceTimestamp,
  shouldShowBackupReminder,
  type AppBackupPayload,
} from '../utils/backupLogic';
import type {ContactRecord} from '../utils/contactLogic';
import type {HistoryRecord} from '../utils/historyLogic';
import type {FormulationType, ProductCategory, ProductRecord} from '../utils/productLogic';
import type {ScheduleDraft} from '../utils/scheduleLogic';
import {
  clampHeaderTopPercent,
  clampScheduleFontPercent,
  DEFAULT_SCHEDULE_FONT_PERCENT,
  normalizeSliderLockSettings,
  TEMPLATE_KEY,
  type SliderLockSettings,
  type TemplateRecord,
} from '../utils/templateLogic';

const DB_NAME = 'siddhivinayak_agri_db';
const DB_VERSION = 3;
const STORE_AUTH = 'auth';
const STORE_PRODUCTS = 'products';
const STORE_BASAL_DOSES = 'basalDoses';
const STORE_TEMPLATE = 'template';
const STORE_HISTORY = 'history';
const STORE_CONTACTS = 'contacts';
const STORE_META = 'meta';
const META_LAST_BACKUP_KEY = 'lastBackupAt';
const META_SCHEDULE_FONT_KEY = 'scheduleFontPercent';
const META_SCHEDULE_FONT_LOCKED_KEY = 'scheduleFontLocked';
const META_SCHEDULE_START_POS_KEY = 'scheduleStartPosPercent';
const META_SCHEDULE_START_LOCKED_KEY = 'scheduleStartPosLocked';

const LS_ACCOUNT_KEY = 'sac_auth_account_v1';
const LS_SESSION_KEY = 'sac_auth_session_v1';
const LS_ACTIVE_SCHEDULE_DRAFT_KEY = 'sac_active_schedule_draft_v1';
export const LS_BACKUP_REMINDER_SNOOZE_UNTIL_KEY = 'sac_backup_reminder_snooze_until_v1';

export const DATA_UPDATED_EVENT = 'sac:data-updated';

function emitDataUpdated(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(DATA_UPDATED_EVENT));
  }
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_AUTH)) {
        db.createObjectStore(STORE_AUTH);
      }
      if (!db.objectStoreNames.contains('products')) {
        db.createObjectStore('products', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('basalDoses')) {
        db.createObjectStore('basalDoses', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('template')) {
        db.createObjectStore('template');
      }
      if (!db.objectStoreNames.contains('history')) {
        db.createObjectStore('history', {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_CONTACTS)) {
        db.createObjectStore(STORE_CONTACTS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(storeName: string, key: IDBValidKey, value: T): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback to localStorage mirror already written
  }
}

async function idbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback to localStorage mirror already cleared
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to load records'));
  });
}

async function idbPutRecord<T>(storeName: string, record: T): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save record'));
  });
}

async function idbPutOutOfLine<T>(storeName: string, key: IDBValidKey, value: T): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save data'));
  });
}

async function idbDeleteRecord(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete record'));
  });
}

function readLocalJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export interface HydratedAuthState {
  hasAccount: boolean;
  account: StoredAccount | null;
  session: AuthSession | null;
}

export function getSyncInitialAuthState(): HydratedAuthState {
  const account = readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);
  const session = readLocalJson<AuthSession>(LS_SESSION_KEY);
  const validSession = session && session.active === true && account ? session : null;
  return {
    hasAccount: !!account,
    account,
    session: validSession,
  };
}

export async function loadPersistedAuthState(): Promise<HydratedAuthState> {
  const [idbAccount, idbSession] = await Promise.all([
    idbGet<StoredAccount>(STORE_AUTH, 'account'),
    idbGet<AuthSession>(STORE_AUTH, 'session'),
  ]);

  const lsAccount = readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);
  const lsSession = readLocalJson<AuthSession>(LS_SESSION_KEY);

  const account = idbAccount ?? lsAccount;
  if (account && !idbAccount) {
    await idbSet(STORE_AUTH, 'account', account);
  }
  if (account && !lsAccount) {
    writeLocalJson(LS_ACCOUNT_KEY, account);
  }

  let session: AuthSession | null = null;
  if (account) {
    const candidate = idbSession ?? lsSession;
    if (candidate && candidate.active === true) {
      session = candidate;
      if (!idbSession) {
        await idbSet(STORE_AUTH, 'session', session);
      }
      if (!lsSession) {
        writeLocalJson(LS_SESSION_KEY, session);
      }
    }
  }

  return {
    hasAccount: !!account,
    account,
    session,
  };
}

export async function createConsultantAccount(
  username: string,
  password: string,
  confirmPassword: string
): Promise<{ok: true; account: StoredAccount} | {ok: false; error: string}> {
  const validationError = validateAccountCreation(username, password, confirmPassword);
  if (validationError) {
    return {ok: false, error: validationError};
  }

  const existing = (await idbGet<StoredAccount>(STORE_AUTH, 'account')) ?? readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);
  if (existing) {
    return {ok: false, error: 'An account already exists on this device. Please sign in.'};
  }

  const passwordHash = await hashPassword(password);
  const account: StoredAccount = {
    username: username.trim(),
    passwordHash,
    createdAt: Date.now(),
  };

  writeLocalJson(LS_ACCOUNT_KEY, account);
  await idbSet(STORE_AUTH, 'account', account);

  return {ok: true, account};
}

export async function loginConsultant(
  username: string,
  password: string
): Promise<{ok: true; session: AuthSession} | {ok: false; error: string}> {
  const validationError = validateLoginInput(username, password);
  if (validationError) {
    return {ok: false, error: validationError};
  }

  const account =
    (await idbGet<StoredAccount>(STORE_AUTH, 'account')) ?? readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);

  if (!account) {
    return {ok: false, error: 'No account found. Please create your username and password first.'};
  }

  const valid = await verifyCredentials(account, username, password);
  if (!valid) {
    return {ok: false, error: 'Incorrect username or password.'};
  }

  const session: AuthSession = {
    username: account.username,
    loggedInAt: Date.now(),
    active: true,
  };

  writeLocalJson(LS_SESSION_KEY, session);
  await idbSet(STORE_AUTH, 'session', session);

  return {ok: true, session};
}

export async function logoutConsultant(): Promise<void> {
  removeLocal(LS_SESSION_KEY);
  await idbDelete(STORE_AUTH, 'session');
}

function generateRecordId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function getAllProducts(): Promise<ProductRecord[]> {
  const items = await idbGetAll<ProductRecord>(STORE_PRODUCTS);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addProduct(input: {
  name: string;
  doseValue: number;
  formulation: FormulationType;
  information: string;
  category?: ProductCategory;
}): Promise<ProductRecord> {
  const now = Date.now();
  const record: ProductRecord = {
    id: generateRecordId('prod'),
    name: input.name,
    doseValue: input.doseValue,
    formulation: input.formulation,
    information: input.information,
    ...(input.category ? {category: input.category} : {}),
    createdAt: now,
    updatedAt: now,
  };
  await idbPutRecord(STORE_PRODUCTS, record);
  emitDataUpdated();
  return record;
}

export async function updateProduct(
  existing: ProductRecord,
  input: {
    name: string;
    doseValue: number;
    formulation: FormulationType;
    information: string;
    category?: ProductCategory;
  }
): Promise<ProductRecord> {
  const updated: ProductRecord = {
    ...existing,
    name: input.name,
    doseValue: input.doseValue,
    formulation: input.formulation,
    information: input.information,
    ...(input.category ? {category: input.category} : {}),
    updatedAt: Date.now(),
  };
  await idbPutRecord(STORE_PRODUCTS, updated);
  emitDataUpdated();
  return updated;
}

export async function deleteProduct(id: string): Promise<void> {
  await idbDeleteRecord(STORE_PRODUCTS, id);
  emitDataUpdated();
}

export async function getAllBasalDoses(): Promise<ProductRecord[]> {
  const items = await idbGetAll<ProductRecord>(STORE_BASAL_DOSES);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addBasalDose(input: {
  name: string;
  doseValue: number;
  formulation: FormulationType;
  information: string;
}): Promise<ProductRecord> {
  const now = Date.now();
  const record: ProductRecord = {
    id: generateRecordId('basal'),
    name: input.name,
    doseValue: input.doseValue,
    formulation: input.formulation,
    information: input.information,
    createdAt: now,
    updatedAt: now,
  };
  await idbPutRecord(STORE_BASAL_DOSES, record);
  emitDataUpdated();
  return record;
}

export async function updateBasalDose(
  existing: ProductRecord,
  input: {
    name: string;
    doseValue: number;
    formulation: FormulationType;
    information: string;
  }
): Promise<ProductRecord> {
  const updated: ProductRecord = {
    ...existing,
    name: input.name,
    doseValue: input.doseValue,
    formulation: input.formulation,
    information: input.information,
    updatedAt: Date.now(),
  };
  await idbPutRecord(STORE_BASAL_DOSES, updated);
  emitDataUpdated();
  return updated;
}

export async function deleteBasalDose(id: string): Promise<void> {
  await idbDeleteRecord(STORE_BASAL_DOSES, id);
  emitDataUpdated();
}

export async function commitImportedCatalogItems(params: {
  storeKind: 'products' | 'basal';
  recordsToAdd: ReadonlyArray<{
    name: string;
    doseValue: number;
    formulation: FormulationType;
    information: string;
    category?: ProductCategory;
  }>;
  recordsToUpdate: ReadonlyArray<{
    existing: ProductRecord;
    doseValue: number;
    formulation: FormulationType;
  }>;
}): Promise<void> {
  if (params.recordsToAdd.length === 0 && params.recordsToUpdate.length === 0) {
    return;
  }

  const storeName = params.storeKind === 'basal' ? STORE_BASAL_DOSES : STORE_PRODUCTS;
  const idPrefix = params.storeKind === 'basal' ? 'basal' : 'prod';
  const db = await openDB();
  const baseNow = Date.now();
  const totalAdds = params.recordsToAdd.length;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);

    params.recordsToAdd.forEach((item, index) => {
      // Preserve CSV row order under default recent_added (descending createdAt) sort
      const createdAt = baseNow + (totalAdds - index);
      const record: ProductRecord = {
        id: generateRecordId(idPrefix),
        name: item.name,
        doseValue: item.doseValue,
        formulation: item.formulation,
        information: item.information,
        ...(params.storeKind === 'products' && item.category ? {category: item.category} : {}),
        createdAt,
        updatedAt: createdAt,
      };
      store.put(record);
    });

    for (const item of params.recordsToUpdate) {
      const updated: ProductRecord = {
        ...item.existing,
        doseValue: item.doseValue,
        formulation: item.formulation,
        updatedAt: baseNow,
      };
      store.put(updated);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to import products into IndexedDB'));
  });

  emitDataUpdated();
}

let lastUsageTimestamp = 0;

export function nextUsageTimestamp(): number {
  const now = Date.now();
  lastUsageTimestamp = now > lastUsageTimestamp ? now : lastUsageTimestamp + 1;
  return lastUsageTimestamp;
}

export async function touchCatalogItemsLastUsed(
  productIds: readonly string[],
  basalIds: readonly string[] = []
): Promise<number> {
  const uniqueProductIds = Array.from(new Set(productIds.filter((id) => id.trim().length > 0)));
  const uniqueBasalIds = Array.from(new Set(basalIds.filter((id) => id.trim().length > 0)));

  if (uniqueProductIds.length === 0 && uniqueBasalIds.length === 0) {
    return 0;
  }

  const timestamp = nextUsageTimestamp();
  let changed = false;

  if (uniqueProductIds.length > 0) {
    const allProducts = await idbGetAll<ProductRecord>(STORE_PRODUCTS);
    const targetSet = new Set(uniqueProductIds);
    for (const item of allProducts) {
      if (targetSet.has(item.id)) {
        await idbPutRecord(STORE_PRODUCTS, {...item, lastUsedAt: timestamp});
        changed = true;
      }
    }
  }

  if (uniqueBasalIds.length > 0) {
    const allBasal = await idbGetAll<ProductRecord>(STORE_BASAL_DOSES);
    const targetSet = new Set(uniqueBasalIds);
    for (const item of allBasal) {
      if (targetSet.has(item.id)) {
        await idbPutRecord(STORE_BASAL_DOSES, {...item, lastUsedAt: timestamp});
        changed = true;
      }
    }
  }

  if (changed) {
    emitDataUpdated();
  }
  return timestamp;
}

export async function getTemplateImage(): Promise<TemplateRecord | null> {
  return idbGet<TemplateRecord>(STORE_TEMPLATE, TEMPLATE_KEY);
}

export async function saveTemplateImage(record: TemplateRecord): Promise<TemplateRecord> {
  const existing = await getTemplateImage();
  if (existing) {
    throw new Error('Remove the existing template image before uploading a new one.');
  }
  await idbPutOutOfLine(STORE_TEMPLATE, TEMPLATE_KEY, record);
  return record;
}

export async function removeTemplateImage(): Promise<void> {
  await idbDeleteRecord(STORE_TEMPLATE, TEMPLATE_KEY);
}

export async function updateTemplateHeaderTopPercent(
  percent: number
): Promise<TemplateRecord | null> {
  const locked = await idbGet<boolean>(STORE_META, META_SCHEDULE_START_LOCKED_KEY);
  if (locked === true) {
    return getTemplateImage();
  }
  const clamped = clampHeaderTopPercent(percent);
  await idbPutOutOfLine(STORE_META, META_SCHEDULE_START_POS_KEY, clamped);
  const existing = await getTemplateImage();
  if (!existing) return null;
  const updated: TemplateRecord = {
    ...existing,
    headerTopPercent: clamped,
    updatedAt: Date.now(),
  };
  await idbPutOutOfLine(STORE_TEMPLATE, TEMPLATE_KEY, updated);
  return updated;
}

export async function getAllHistory(): Promise<HistoryRecord[]> {
  const items = await idbGetAll<HistoryRecord>(STORE_HISTORY);
  return items.sort((a, b) => b.sharedAt - a.sharedAt);
}

export async function addHistoryEntry(
  input: Omit<HistoryRecord, 'id'>
): Promise<HistoryRecord> {
  const record: HistoryRecord = {
    id: generateRecordId('hist'),
    ...input,
  };
  await idbPutRecord(STORE_HISTORY, record);
  emitDataUpdated();
  return record;
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  await idbDeleteRecord(STORE_HISTORY, id);
  emitDataUpdated();
}

export async function deleteHistoryEntries(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, 'readwrite');
    const store = tx.objectStore(STORE_HISTORY);
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete selected history items'));
  });
  emitDataUpdated();
}

export async function getAllContacts(): Promise<ContactRecord[]> {
  const items = await idbGetAll<ContactRecord>(STORE_CONTACTS);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addContact(input: {name: string; mobile: string}): Promise<ContactRecord> {
  const now = Date.now();
  const record: ContactRecord = {
    id: generateRecordId('cnt'),
    name: input.name,
    mobile: input.mobile,
    createdAt: now,
    updatedAt: now,
  };
  await idbPutRecord(STORE_CONTACTS, record);
  emitDataUpdated();
  return record;
}

export async function updateContact(
  existing: ContactRecord,
  input: {name: string; mobile: string}
): Promise<ContactRecord> {
  const updated: ContactRecord = {
    ...existing,
    name: input.name,
    mobile: input.mobile,
    updatedAt: Date.now(),
  };
  await idbPutRecord(STORE_CONTACTS, updated);
  emitDataUpdated();
  return updated;
}

export async function deleteContact(id: string): Promise<void> {
  await idbDeleteRecord(STORE_CONTACTS, id);
  emitDataUpdated();
}

export async function commitImportedContacts(
  recordsToAdd: ReadonlyArray<{name: string; mobile: string}>
): Promise<void> {
  if (recordsToAdd.length === 0) {
    return;
  }

  const db = await openDB();
  const baseNow = Date.now();
  const totalAdds = recordsToAdd.length;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_CONTACTS, 'readwrite');
    const store = tx.objectStore(STORE_CONTACTS);

    recordsToAdd.forEach((item, index) => {
      const createdAt = baseNow + (totalAdds - index);
      const record: ContactRecord = {
        id: generateRecordId('cnt'),
        name: item.name,
        mobile: item.mobile,
        createdAt,
        updatedAt: createdAt,
      };
      store.put(record);
    });

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to import contacts into IndexedDB'));
  });

  emitDataUpdated();
}

export async function getLastBackupAt(): Promise<number | null> {
  const val = await idbGet<number>(STORE_META, META_LAST_BACKUP_KEY);
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export async function setLastBackupAt(timestamp: number): Promise<void> {
  await idbPutOutOfLine(STORE_META, META_LAST_BACKUP_KEY, timestamp);
}

export function getBackupReminderSnoozeUntil(): number | null {
  if (typeof localStorage === 'undefined') return null;
  const val = readLocalJson<number>(LS_BACKUP_REMINDER_SNOOZE_UNTIL_KEY);
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export function snoozeBackupReminderForOneDay(nowMs: number = Date.now()): number {
  const snoozedUntil = nowMs + BACKUP_REMINDER_SNOOZE_MS;
  if (typeof localStorage !== 'undefined') {
    writeLocalJson(LS_BACKUP_REMINDER_SNOOZE_UNTIL_KEY, snoozedUntil);
  }
  emitDataUpdated();
  return snoozedUntil;
}

export function clearBackupReminderSnooze(): void {
  if (typeof localStorage === 'undefined') return;
  removeLocal(LS_BACKUP_REMINDER_SNOOZE_UNTIL_KEY);
}

export async function recordBackupCompleted(timestamp: number): Promise<void> {
  await setLastBackupAt(timestamp);
  clearBackupReminderSnooze();
  emitDataUpdated();
}

export async function getBackupReminderStatus(): Promise<{
  shouldRemind: boolean;
  lastBackupAt: number | null;
  daysSinceLastBackup: number | null;
}> {
  const [lastBackupAt, idbAccount] = await Promise.all([
    getLastBackupAt(),
    idbGet<StoredAccount>(STORE_AUTH, 'account'),
  ]);
  const account = idbAccount ?? readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);
  const now = Date.now();
  const shouldRemind = shouldShowBackupReminder(lastBackupAt, account?.createdAt ?? null, now);
  return {
    shouldRemind,
    lastBackupAt,
    daysSinceLastBackup: getDaysSinceTimestamp(lastBackupAt ?? account?.createdAt ?? null, now),
  };
}

export async function getScheduleFontPercent(): Promise<number> {
  const val = await idbGet<number>(STORE_META, META_SCHEDULE_FONT_KEY);
  return typeof val === 'number' && Number.isFinite(val)
    ? clampScheduleFontPercent(val)
    : DEFAULT_SCHEDULE_FONT_PERCENT;
}

export async function setScheduleFontPercent(percent: number): Promise<number> {
  const locked = await idbGet<boolean>(STORE_META, META_SCHEDULE_FONT_LOCKED_KEY);
  if (locked === true) {
    return getScheduleFontPercent();
  }
  const clamped = clampScheduleFontPercent(percent);
  await idbPutOutOfLine(STORE_META, META_SCHEDULE_FONT_KEY, clamped);
  return clamped;
}

export async function getScheduleSliderSettings(): Promise<SliderLockSettings> {
  const [fontPercent, fontLocked, startPosPercent, startPosLocked, template] = await Promise.all([
    idbGet<number>(STORE_META, META_SCHEDULE_FONT_KEY),
    idbGet<boolean>(STORE_META, META_SCHEDULE_FONT_LOCKED_KEY),
    idbGet<number>(STORE_META, META_SCHEDULE_START_POS_KEY),
    idbGet<boolean>(STORE_META, META_SCHEDULE_START_LOCKED_KEY),
    getTemplateImage(),
  ]);

  return normalizeSliderLockSettings(
    {
      fontPercent: typeof fontPercent === 'number' ? fontPercent : undefined,
      fontLocked: Boolean(fontLocked),
      startPositionPercent: typeof startPosPercent === 'number' ? startPosPercent : undefined,
      startPositionLocked: Boolean(startPosLocked),
    },
    template?.headerTopPercent
  );
}

export async function saveFontSliderState(
  percent: number,
  locked: boolean
): Promise<{fontPercent: number; fontLocked: boolean}> {
  const clamped = clampScheduleFontPercent(percent);
  await Promise.all([
    idbPutOutOfLine(STORE_META, META_SCHEDULE_FONT_KEY, clamped),
    idbPutOutOfLine(STORE_META, META_SCHEDULE_FONT_LOCKED_KEY, Boolean(locked)),
  ]);
  return {fontPercent: clamped, fontLocked: Boolean(locked)};
}

export async function saveStartPositionSliderState(
  percent: number,
  locked: boolean
): Promise<{startPositionPercent: number; startPositionLocked: boolean; template: TemplateRecord | null}> {
  const clamped = clampHeaderTopPercent(percent);
  await Promise.all([
    idbPutOutOfLine(STORE_META, META_SCHEDULE_START_POS_KEY, clamped),
    idbPutOutOfLine(STORE_META, META_SCHEDULE_START_LOCKED_KEY, Boolean(locked)),
  ]);

  const existingTemplate = await getTemplateImage();
  let updatedTemplate: TemplateRecord | null = existingTemplate;
  if (existingTemplate) {
    updatedTemplate = {
      ...existingTemplate,
      headerTopPercent: clamped,
      updatedAt: Date.now(),
    };
    await idbPutOutOfLine(STORE_TEMPLATE, TEMPLATE_KEY, updatedTemplate);
  }

  return {
    startPositionPercent: clamped,
    startPositionLocked: Boolean(locked),
    template: updatedTemplate,
  };
}

export async function exportAllAppData(options?: {
  persistTimestamp?: boolean;
}): Promise<AppBackupPayload> {
  const persistTimestamp = options?.persistTimestamp ?? true;
  const [idbAccount, products, basalDoses, template, history, contacts, sliderSettings] =
    await Promise.all([
      idbGet<StoredAccount>(STORE_AUTH, 'account'),
      getAllProducts(),
      getAllBasalDoses(),
      getTemplateImage(),
      getAllHistory(),
      getAllContacts(),
      getScheduleSliderSettings(),
    ]);
  const authAccount = idbAccount ?? readLocalJson<StoredAccount>(LS_ACCOUNT_KEY);
  const now = Date.now();
  if (persistTimestamp) {
    await recordBackupCompleted(now);
  }

  return {
    schema: BACKUP_SCHEMA_ID,
    version: 1,
    exportedAt: now,
    lastBackupAt: now,
    authAccount: authAccount ?? null,
    products,
    basalDoses,
    template,
    history,
    contacts,
    scheduleFontPercent: sliderSettings.fontPercent,
    scheduleFontLocked: sliderSettings.fontLocked,
    scheduleStartPositionPercent: sliderSettings.startPositionPercent,
    scheduleStartPositionLocked: sliderSettings.startPositionLocked,
  };
}

export async function importAllAppData(
  payload: AppBackupPayload
): Promise<{restoredUsername: string | null}> {
  const db = await openDB();
  const storeNames = [
    STORE_PRODUCTS,
    STORE_BASAL_DOSES,
    STORE_TEMPLATE,
    STORE_HISTORY,
    STORE_CONTACTS,
    STORE_META,
    STORE_AUTH,
  ];

  const existingSession =
    (await idbGet<AuthSession>(STORE_AUTH, 'session')) ?? readLocalJson<AuthSession>(LS_SESSION_KEY);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');

    const productsStore = tx.objectStore(STORE_PRODUCTS);
    productsStore.clear();
    for (const item of payload.products) {
      productsStore.put(item);
    }

    const basalStore = tx.objectStore(STORE_BASAL_DOSES);
    basalStore.clear();
    for (const item of payload.basalDoses) {
      basalStore.put(item);
    }

    const templateStore = tx.objectStore(STORE_TEMPLATE);
    templateStore.clear();
    if (payload.template) {
      templateStore.put(payload.template, TEMPLATE_KEY);
    }

    const historyStore = tx.objectStore(STORE_HISTORY);
    historyStore.clear();
    for (const item of payload.history) {
      historyStore.put(item);
    }

    if (Array.isArray(payload.contacts)) {
      const contactsStore = tx.objectStore(STORE_CONTACTS);
      contactsStore.clear();
      for (const item of payload.contacts) {
        contactsStore.put(item);
      }
    }

    const metaStore = tx.objectStore(STORE_META);
    metaStore.put(payload.lastBackupAt || payload.exportedAt || Date.now(), META_LAST_BACKUP_KEY);
    if (typeof payload.scheduleFontPercent === 'number' && Number.isFinite(payload.scheduleFontPercent)) {
      metaStore.put(clampScheduleFontPercent(payload.scheduleFontPercent), META_SCHEDULE_FONT_KEY);
    }
    if (typeof payload.scheduleFontLocked === 'boolean') {
      metaStore.put(payload.scheduleFontLocked, META_SCHEDULE_FONT_LOCKED_KEY);
    }
    if (
      typeof payload.scheduleStartPositionPercent === 'number' &&
      Number.isFinite(payload.scheduleStartPositionPercent)
    ) {
      metaStore.put(
        clampHeaderTopPercent(payload.scheduleStartPositionPercent),
        META_SCHEDULE_START_POS_KEY
      );
    }
    if (typeof payload.scheduleStartPositionLocked === 'boolean') {
      metaStore.put(payload.scheduleStartPositionLocked, META_SCHEDULE_START_LOCKED_KEY);
    }

    const authStore = tx.objectStore(STORE_AUTH);
    if (payload.authAccount) {
      authStore.put(payload.authAccount, 'account');
      if (existingSession && existingSession.active) {
        const syncedSession: AuthSession = {
          ...existingSession,
          username: payload.authAccount.username,
        };
        authStore.put(syncedSession, 'session');
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to import backup into IndexedDB'));
  });

  if (payload.authAccount) {
    writeLocalJson(LS_ACCOUNT_KEY, payload.authAccount);
    if (existingSession && existingSession.active) {
      writeLocalJson(LS_SESSION_KEY, {
        ...existingSession,
        username: payload.authAccount.username,
      });
    }
  }

  clearBackupReminderSnooze();
  emitDataUpdated();

  return {
    restoredUsername: payload.authAccount?.username ?? null,
  };
}

export function loadActiveScheduleDraft(): ScheduleDraft | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = readLocalJson<ScheduleDraft>(LS_ACTIVE_SCHEDULE_DRAFT_KEY);
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.dates)) return null;
  const farmerName = typeof raw.farmerName === 'string' ? raw.farmerName : '';
  const selectedContactId =
    typeof raw.selectedContactId === 'string' && raw.selectedContactId.trim().length > 0
      ? raw.selectedContactId
      : undefined;
  const selectedContactMobile =
    typeof raw.selectedContactMobile === 'string' && raw.selectedContactMobile.trim().length > 0
      ? raw.selectedContactMobile
      : undefined;
  const savedSections =
    raw.savedSections && typeof raw.savedSections === 'object' ? raw.savedSections : {};
  const hasSavedSections = Object.keys(savedSections).length > 0;
  if (raw.dates.length === 0 && !farmerName.trim() && !hasSavedSections && !selectedContactMobile) {
    return null;
  }
  const dates =
    raw.dates.length > 0
      ? raw.dates.map((d) => ({
          id: typeof d.id === 'string' ? d.id : generateRecordId('date'),
          dateText: typeof d.dateText === 'string' ? d.dateText : '',
          sprayProducts: Array.isArray(d.sprayProducts) ? d.sprayProducts : [],
          basalProducts: Array.isArray(d.basalProducts) ? d.basalProducts : [],
          dripProducts: Array.isArray(d.dripProducts) ? d.dripProducts : [],
        }))
      : [
          {
            id: generateRecordId('date'),
            dateText: '',
            sprayProducts: [],
            basalProducts: [],
            dripProducts: [],
          },
        ];
  return {
    farmerName,
    ...(selectedContactId ? {selectedContactId} : {}),
    ...(selectedContactMobile ? {selectedContactMobile} : {}),
    category:
      raw.category === 'spray' || raw.category === 'basal' || raw.category === 'drip'
        ? raw.category
        : null,
    dates,
    basalDoses: Array.isArray(raw.basalDoses) ? raw.basalDoses : [],
    savedSections,
  };
}

export function saveActiveScheduleDraft(draft: ScheduleDraft): void {
  if (typeof localStorage === 'undefined') return;
  writeLocalJson(LS_ACTIVE_SCHEDULE_DRAFT_KEY, draft);
}

export function clearActiveScheduleDraft(): void {
  if (typeof localStorage === 'undefined') return;
  removeLocal(LS_ACTIVE_SCHEDULE_DRAFT_KEY);
}

