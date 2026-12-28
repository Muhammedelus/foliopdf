export type CompressionPreset = 'original' | 'high' | 'medium' | 'low' | 'custom';

export type PageSizeId = 'fit' | 'a4' | 'letter' | 'legal' | 'a5';

export type OrientationMode = 'auto' | 'portrait' | 'landscape';

export type MarginPreset = 'none' | 'small' | 'medium' | 'large';

export type ImageFitMode = 'contain' | 'cover';

export type ViewMode = 'grid' | 'list';

export type SortMode =
  | 'name-asc'
  | 'name-desc'
  | 'size-desc'
  | 'size-asc'
  | 'date-asc'
  | 'date-desc'
  | 'reverse';

export interface CompressionSettings {
  preset: CompressionPreset;
  /** JPEG quality from 0.1 to 1.0 */
  quality: number;
  /** Maximum longest edge in pixels, or null for no resizing */
  maxDimension: number | null;
  /** Convert output image to grayscale for smaller scanned PDFs */
  grayscale: boolean;
}

export interface PageLayoutSettings {
  pageSize: PageSizeId;
  orientation: OrientationMode;
  margin: MarginPreset;
  imageFit: ImageFitMode;
  backgroundColor: '#ffffff' | '#f3f4f6' | '#111827';
  showPageNumbers: boolean;
}

export interface ImageOverride {
  preset?: CompressionPreset;
  quality?: number;
  maxDimension?: number | null;
  grayscale?: boolean;
  imageFit?: ImageFitMode;
}

export interface ImageItem {
  id: string;
  file: File;
  name: string;
  mimeType: string;
  originalSize: number;
  width: number;
  height: number;
  lastModified: number;
  /** Fast object URL for full-res modal preview */
  previewUrl: string;
  /** Downscaled thumbnail data/object URL for crisp lag-free grid rendering */
  thumbnailUrl: string;
  /** Rotation in degrees: 0, 90, 180, 270 */
  rotation: 0 | 90 | 180 | 270;
  /** Optional per-page override */
  override?: ImageOverride;
}

export interface CompressionEstimate {
  /** Cache key matching settings + rotation + bg */
  key: string;
  bytes: number;
  width: number;
  height: number;
  format: 'jpeg' | 'png';
  isOriginal: boolean;
}

export interface ExportProgress {
  phase: 'preparing' | 'embedding' | 'saving';
  current: number;
  total: number;
  currentName: string;
}

export interface ExportResult {
  filename: string;
  size: number;
  originalTotal: number;
  pageCount: number;
  blobUrl: string;
  createdAt: number;
}

export const COMPRESSION_PRESETS: Record<
  Exclude<CompressionPreset, 'custom'>,
  { label: string; description: string; quality: number; maxDimension: number | null }
> = {
  original: {
    label: 'Original',
    description: 'No re-encoding when possible',
    quality: 1.0,
    maxDimension: null,
  },
  high: {
    label: 'High',
    description: '82% quality · Max 2400 px',
    quality: 0.82,
    maxDimension: 2400,
  },
  medium: {
    label: 'Medium',
    description: '62% quality · Max 1600 px',
    quality: 0.62,
    maxDimension: 1600,
  },
  low: {
    label: 'Small',
    description: '40% quality · Max 1000 px',
    quality: 0.4,
    maxDimension: 1000,
  },
};

export const PAGE_DIMENSIONS_PT: Record<Exclude<PageSizeId, 'fit'>, { width: number; height: number; label: string; detail: string }> = {
  a4: { width: 595.28, height: 841.89, label: 'A4', detail: '210 × 297 mm' },
  letter: { width: 612, height: 792, label: 'US Letter', detail: '8.5 × 11 in' },
  legal: { width: 612, height: 1008, label: 'Legal', detail: '8.5 × 14 in' },
  a5: { width: 419.53, height: 595.28, label: 'A5', detail: '148 × 210 mm' },
};

export const MARGIN_POINTS: Record<MarginPreset, { pt: number; label: string }> = {
  none: { pt: 0, label: 'None' },
  small: { pt: 18, label: 'Small' },
  medium: { pt: 36, label: 'Medium' },
  large: { pt: 54, label: 'Large' },
};

export const MAX_DIMENSION_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Keep original', value: null },
  { label: '3000 px (Print)', value: 3000 },
  { label: '2400 px (Sharp)', value: 2400 },
  { label: '1600 px (Balanced)', value: 1600 },
  { label: '1200 px (Web)', value: 1200 },
  { label: '800 px (Compact)', value: 800 },
];
