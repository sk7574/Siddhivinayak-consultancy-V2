import {shareOrDownloadFile, triggerBrowserBlobDownload} from './exportFile';
import {normalizeScheduleDateDisplay, type ScheduleDraft} from './scheduleLogic';
import type {TemplateRecord} from './templateLogic';

export interface A4ShareButtonStateInput {
  loadingSettings: boolean;
  isPreparingImage: boolean;
  isExporting: boolean;
  hasPreparedImage: boolean;
  hasLayoutPlan: boolean;
  fitsWithinPage: boolean;
  hasRenderError: boolean;
}

export interface A4ShareButtonState {
  isPreparing: boolean;
  disabled: boolean;
  label: 'Preparing...' | 'Share Image';
}

export function buildA4PreviewRenderKey(
  previewDraft: ScheduleDraft,
  template: TemplateRecord | null,
  topPercent: number,
  fontPercent: number
): string {
  return JSON.stringify({
    draft: previewDraft,
    templateKey: template ? `${template.updatedAt}:${template.mimeType}:${template.dataUrl.length}` : 'none',
    topPercent,
    fontPercent,
  });
}

export function getA4ShareButtonState(input: A4ShareButtonStateInput): A4ShareButtonState {
  if (input.loadingSettings) {
    return {isPreparing: true, disabled: true, label: 'Preparing...'};
  }
  if (input.hasRenderError) {
    return {isPreparing: false, disabled: true, label: 'Share Image'};
  }
  if (!input.hasLayoutPlan) {
    return {isPreparing: true, disabled: true, label: 'Preparing...'};
  }
  if (!input.fitsWithinPage) {
    return {isPreparing: false, disabled: true, label: 'Share Image'};
  }
  if (input.isPreparingImage || !input.hasPreparedImage) {
    return {isPreparing: true, disabled: true, label: 'Preparing...'};
  }
  return {
    isPreparing: false,
    disabled: input.isExporting,
    label: 'Share Image',
  };
}

const ILLEGAL_FILENAME_CHARS_RE = /[\\/:*?"<>|\u0000-\u001F]/g;

const MONTH_NAME_TO_NUM: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function sanitizeScheduleFilenamePart(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .normalize('NFC')
    .replace(ILLEGAL_FILENAME_CHARS_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\p{M}+/u, '');
}

export function formatScheduleDateDDMMYYYY(rawDate?: string | null): string {
  const trimmed = rawDate?.trim() ?? '';
  if (!trimmed) return '';

  // Match YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`;
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`;
    }
  }

  // Match DD MMM YYYY or DD MMMM YYYY (e.g. "19 Dec 2026")
  const normalizedDisplay = normalizeScheduleDateDisplay(trimmed);
  const candidate = normalizedDisplay || trimmed;
  const namedMatch = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(candidate);
  if (namedMatch) {
    const day = Number(namedMatch[1]);
    const monthStr = MONTH_NAME_TO_NUM[namedMatch[2].toLowerCase()];
    const year = namedMatch[3];
    if (monthStr && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')}-${monthStr}-${year}`;
    }
  }

  return sanitizeScheduleFilenamePart(candidate);
}

export function buildScheduleExportTitle(
  farmerName?: string | null,
  firstDate?: string | null
): string {
  const cleanFarmer = sanitizeScheduleFilenamePart(farmerName);
  const cleanDate = formatScheduleDateDDMMYYYY(firstDate);

  if (cleanFarmer && cleanDate) {
    return `${cleanFarmer} ${cleanDate}`;
  }
  if (cleanFarmer) {
    return cleanFarmer;
  }
  if (cleanDate) {
    return `Schedule ${cleanDate}`;
  }
  return 'Schedule';
}

export function buildScheduleImageFilename(
  farmerName?: string | null,
  firstDate?: string | null
): string {
  return `${buildScheduleExportTitle(farmerName, firstDate)}.png`;
}

export function getHistoryItemExportNaming(item: {
  farmerName?: string | null;
  scheduleDates?: readonly string[];
  categoryDates?: readonly {date?: string}[];
}): {title: string; fileName: string} {
  const firstDate =
    item.scheduleDates?.find((d) => d && d.trim().length > 0) ??
    item.categoryDates?.find((entry) => entry?.date && entry.date.trim().length > 0)?.date ??
    '';
  const normalizedFarmer =
    item.farmerName?.trim() === 'Unnamed Farmer' ? '' : item.farmerName;
  const title = buildScheduleExportTitle(normalizedFarmer, firstDate);
  return {
    title,
    fileName: `${title}.png`,
  };
}

export function buildImageOnlySharePayload(file: File): ShareData {
  // Strictly image-only payload: never include text, title, or url
  return {files: [file]};
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not generate PNG image from A4 canvas.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1.0
    );
  });
}

export function downloadImageBlob(blob: Blob, filename: string): void {
  triggerBrowserBlobDownload(blob, filename);
}

export async function shareScheduleImageFile(
  file: File
): Promise<{outcome: 'shared' | 'downloaded' | 'downloaded-fallback' | 'cancelled'}> {
  const shareTitle = file.name.replace(/\.png$/i, '');
  return shareOrDownloadFile(file.name, file, file.type || 'image/png', {
    mode: 'share',
    title: shareTitle,
    text: shareTitle,
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not convert image blob to data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read generated image.'));
    reader.readAsDataURL(blob);
  });
}

export function generateThumbnailDataUrl(canvas: HTMLCanvasElement): string {
  const thumbWidth = 350;
  const thumbHeight = 495;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbWidth;
  thumbCanvas.height = thumbHeight;
  const ctx = thumbCanvas.getContext('2d');
  if (!ctx) {
    return canvas.toDataURL('image/jpeg', 0.75);
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, thumbWidth, thumbHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, thumbWidth, thumbHeight);
  return thumbCanvas.toDataURL('image/jpeg', 0.85);
}

export async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid image data URL.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /data:([^;]+)/i.exec(header);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';

  const byteChars = header.includes(';base64')
    ? atob(payload)
    : decodeURIComponent(payload);
  const bytes = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    bytes[i] = byteChars.charCodeAt(i);
  }
  return new File([bytes], filename, {type: mimeType});
}
