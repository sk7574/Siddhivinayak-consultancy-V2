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

export function buildScheduleImageFilename(farmerName: string, firstDate?: string): string {
  const cleanFarmer = farmerName
    .normalize('NFC')
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^\p{M}+/u, '');
  const normalizedDate = firstDate ? normalizeScheduleDateDisplay(firstDate) : '';
  const cleanDate = normalizedDate.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

  const parts = [cleanFarmer, cleanDate].filter(Boolean);
  return parts.length > 0 ? `${parts.join('_')}.png` : 'Schedule.png';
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
  return shareOrDownloadFile(file.name, file, file.type || 'image/png', {
    mode: 'share',
    title: file.name,
    text: file.name,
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
