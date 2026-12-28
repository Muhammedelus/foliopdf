import type { CompressionSettings, ImageItem } from '../types/pdf';
import { createId, getRotatedDimensions } from './format';

const SUPPORTED_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|svg|avif|tiff?)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return SUPPORTED_EXTENSIONS.test(file.name);
}

/**
 * Decode an HTMLImageElement from an object URL. Works reliably for JPEG, PNG, WebP, GIF, BMP, SVG, AVIF.
 */
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Canvas failed to encode image.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

/**
 * Generate a lightweight thumbnail (max 560px) so rendering 100+ high-res photos
 * in the reorder grid stays crisp and fast with minimal memory usage.
 */
async function createThumbnailUrl(img: HTMLImageElement, width: number, height: number): Promise<string> {
  const maxThumb = 560;
  const scale = Math.min(1, maxThumb / Math.max(width, height));
  const tw = Math.max(1, Math.round(width * scale));
  const th = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, tw, th);

  const blob = await canvasToBlob(canvas, 'image/webp', 0.8).catch(() =>
    canvasToBlob(canvas, 'image/jpeg', 0.82)
  );
  return URL.createObjectURL(blob);
}

/**
 * Ingest a single File into an ImageItem with accurate natural dimensions and thumbnail.
 */
export async function ingestImageFile(file: File): Promise<ImageItem> {
  const previewUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(previewUrl);
    const width = img.naturalWidth || img.width || 1000;
    const height = img.naturalHeight || img.height || 1000;
    let thumbnailUrl = previewUrl;
    try {
      thumbnailUrl = await createThumbnailUrl(img, width, height);
    } catch {
      thumbnailUrl = previewUrl;
    }

    return {
      id: createId(),
      file,
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      originalSize: file.size,
      width,
      height,
      lastModified: file.lastModified || Date.now(),
      previewUrl,
      thumbnailUrl,
      rotation: 0,
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}

export function revokeImageUrls(item: ImageItem): void {
  if (item.thumbnailUrl && item.thumbnailUrl !== item.previewUrl) {
    URL.revokeObjectURL(item.thumbnailUrl);
  }
  if (item.previewUrl) {
    URL.revokeObjectURL(item.previewUrl);
  }
}

export interface ProcessedImageResult {
  bytes: Uint8Array;
  format: 'jpeg' | 'png';
  width: number;
  height: number;
  isOriginal: boolean;
}

/**
 * Produce the exact bytes that will be embedded into the PDF for a given image,
 * honoring compression preset, quality, maxDimension, grayscale, rotation, and background fill.
 */
export async function processImageForPdf(
  item: ImageItem,
  settings: CompressionSettings,
  backgroundColor: string
): Promise<ProcessedImageResult> {
  const canPassThrough =
    settings.preset === 'original' &&
    !settings.grayscale &&
    settings.maxDimension === null &&
    item.rotation === 0 &&
    (item.mimeType === 'image/jpeg' || item.mimeType === 'image/png');

  if (canPassThrough) {
    const buffer = await item.file.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      format: item.mimeType === 'image/png' ? 'png' : 'jpeg',
      width: item.width,
      height: item.height,
      isOriginal: true,
    };
  }

  const img = await loadImageElement(item.previewUrl);
  const rotated = getRotatedDimensions(item.width, item.height, item.rotation);

  let scale = 1;
  const maxEdge = Math.max(rotated.width, rotated.height);
  if (settings.maxDimension !== null && maxEdge > settings.maxDimension) {
    scale = settings.maxDimension / maxEdge;
  }

  const targetW = Math.max(1, Math.round(rotated.width * scale));
  const targetH = Math.max(1, Math.round(rotated.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context.');
  }

  // Decide output format: keep PNG only when preset is strictly original without grayscale
  const outputAsPng =
    settings.preset === 'original' &&
    !settings.grayscale &&
    (item.mimeType === 'image/png' || item.mimeType === 'image/svg+xml');

  if (!outputAsPng) {
    // Flatten transparent PNG/WebP/SVG cleanly against the chosen page background color
    ctx.fillStyle = backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (settings.grayscale) {
    ctx.filter = 'grayscale(100%)';
  }

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((item.rotation * Math.PI) / 180);

  const drawW = item.rotation === 90 || item.rotation === 270 ? targetH : targetW;
  const drawH = item.rotation === 90 || item.rotation === 270 ? targetW : targetH;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  const quality = Math.max(0.1, Math.min(1, settings.quality));
  const blob = await canvasToBlob(canvas, outputAsPng ? 'image/png' : 'image/jpeg', outputAsPng ? undefined : quality);
  const buffer = await blob.arrayBuffer();

  // Smart guard: if user selected "high" or "medium" compression on an already tiny JPEG
  // and didn't rotate/grayscale/resize, keep whichever representation is smaller!
  if (
    !outputAsPng &&
    !settings.grayscale &&
    item.rotation === 0 &&
    settings.maxDimension === null &&
    item.mimeType === 'image/jpeg' &&
    buffer.byteLength > item.originalSize
  ) {
    const origBuffer = await item.file.arrayBuffer();
    return {
      bytes: new Uint8Array(origBuffer),
      format: 'jpeg',
      width: item.width,
      height: item.height,
      isOriginal: true,
    };
  }

  return {
    bytes: new Uint8Array(buffer),
    format: outputAsPng ? 'png' : 'jpeg',
    width: targetW,
    height: targetH,
    isOriginal: false,
  };
}
