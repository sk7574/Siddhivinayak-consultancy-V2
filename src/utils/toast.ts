export type ToastVariant = 'success' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

export const TOAST_DURATION_MS = 2500;

export const SCHEDULE_SHARE_TOAST = 'Schedule exported successfully ✓';
export const BACKUP_EXPORT_TOAST = 'Backup exported successfully ✓';
export const BACKUP_IMPORT_TOAST = 'Backup imported successfully ✓';
export const SETTINGS_SAVE_TOAST = 'Settings saved successfully ✓';

export function formatProductAddToast(name?: string): string {
  const clean = name?.trim() ?? '';
  return clean ? `${clean} — Product added successfully ✓` : 'Product added successfully ✓';
}

export function formatProductUpdateToast(name?: string): string {
  const clean = name?.trim() ?? '';
  return clean ? `${clean} — Product updated successfully ✓` : 'Product updated successfully ✓';
}

export function formatProductDeleteToast(name?: string): string {
  const clean = name?.trim() ?? '';
  return clean ? `${clean} — Product deleted successfully ✓` : 'Product deleted successfully ✓';
}

export function formatScheduleSaveToast(categoryLabel?: string): string {
  const clean = categoryLabel?.trim() ?? '';
  return clean ? `${clean} — Schedule saved successfully ✓` : 'Schedule saved successfully ✓';
}

export function formatHistoryDeleteToast(count: number): string {
  return count <= 1
    ? 'History item deleted successfully ✓'
    : `${count} history items deleted successfully ✓`;
}

export function formatDownloadToast(fileName?: string): string {
  const clean = fileName?.trim() ?? '';
  return clean ? `${clean} — Downloaded successfully ✓` : 'Downloaded successfully ✓';
}

type ToastListener = (toast: ToastItem | null) => void;

export function createToastController(durationMs = TOAST_DURATION_MS) {
  let current: ToastItem | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let nextId = 1;
  const listeners = new Set<ToastListener>();

  const notify = () => {
    for (const listener of listeners) {
      listener(current);
    }
  };

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const dismiss = () => {
    clearTimer();
    if (current !== null) {
      current = null;
      notify();
    }
  };

  const show = (message: string, variant: ToastVariant): ToastItem => {
    clearTimer();
    const item: ToastItem = {
      id: nextId++,
      message,
      variant,
    };
    current = item;
    notify();
    timer = setTimeout(() => {
      if (current?.id === item.id) {
        current = null;
        timer = null;
        notify();
      }
    }, durationMs);
    return item;
  };

  const subscribe = (listener: ToastListener): (() => void) => {
    listeners.add(listener);
    listener(current);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    show,
    dismiss,
    subscribe,
    getCurrent: () => current,
  };
}

const sharedToastController = createToastController(TOAST_DURATION_MS);

export function showSuccessToast(message: string): ToastItem {
  return sharedToastController.show(message, 'success');
}

export function showErrorToast(message: string): ToastItem {
  return sharedToastController.show(message, 'error');
}

export function dismissActiveToast(): void {
  sharedToastController.dismiss();
}

export function subscribeToasts(listener: ToastListener): () => void {
  return sharedToastController.subscribe(listener);
}
