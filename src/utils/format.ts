import type { CompressionSettings, ImageItem, ImageOverride } from '../types/pdf';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  if (exp === 0) return `${Math.round(value)} B`;
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[exp]}`;
}

export function formatSavingsPercent(originalBytes: number, compressedBytes: number): {
  percent: number;
  label: string;
  isSmaller: boolean;
} {
  if (originalBytes <= 0) {
    return { percent: 0, label: '0%', isSmaller: false };
  }
  const diff = originalBytes - compressedBytes;
  const pct = Math.round((diff / originalBytes) * 100);
  if (pct > 0) {
    return { percent: pct, label: `−${pct}%`, isSmaller: true };
  }
  if (pct < 0) {
    return { percent: pct, label: `+${Math.abs(pct)}%`, isSmaller: false };
  }
  return { percent: 0, label: 'Same', isSmaller: false };
}

export function sanitizePdfFilename(raw: string): string {
  const trimmed = raw.trim().replace(/[<>:"/\\|?*]+/g, '-');
  const withoutExt = trimmed.replace(/\.pdf$/i, '').trim();
  const base = withoutExt || 'document';
  return `${base}.pdf`;
}

export function getRotatedDimensions(
  width: number,
  height: number,
  rotation: 0 | 90 | 180 | 270
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

export function resolveImageCompression(
  globalSettings: CompressionSettings,
  override?: ImageOverride
): CompressionSettings {
  if (!override) return globalSettings;
  return {
    preset: override.preset ?? globalSettings.preset,
    quality: override.quality ?? globalSettings.quality,
    maxDimension:
      override.maxDimension !== undefined ? override.maxDimension : globalSettings.maxDimension,
    grayscale: override.grayscale ?? globalSettings.grayscale,
  };
}

export function buildCompressionCacheKey(
  item: ImageItem,
  settings: CompressionSettings,
  backgroundColor: string
): string {
  return [
    item.id,
    item.rotation,
    settings.preset,
    Math.round(settings.quality * 100),
    settings.maxDimension ?? 'full',
    settings.grayscale ? 'g' : 'c',
    backgroundColor,
  ].join('|');
}

export function getExtensionLabel(mimeType: string, name: string): string {
  if (mimeType === 'image/jpeg') return 'JPG';
  if (mimeType === 'image/png') return 'PNG';
  if (mimeType === 'image/webp') return 'WEBP';
  if (mimeType === 'image/gif') return 'GIF';
  if (mimeType === 'image/bmp') return 'BMP';
  if (mimeType === 'image/svg+xml') return 'SVG';
  if (mimeType === 'image/avif') return 'AVIF';
  const match = name.split('.').pop();
  return match ? match.slice(0, 4).toUpperCase() : 'IMG';
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
