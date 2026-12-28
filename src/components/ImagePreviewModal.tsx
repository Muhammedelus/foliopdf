import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CompressionPreset,
  CompressionSettings,
  ImageItem,
  ImageOverride,
  PageLayoutSettings,
} from '../types/pdf';
import { COMPRESSION_PRESETS, MAX_DIMENSION_OPTIONS } from '../types/pdf';
import {
  formatBytes,
  formatSavingsPercent,
  resolveImageCompression,
} from '../utils/format';
import { processImageForPdf } from '../utils/imageProcessor';

interface ImagePreviewModalProps {
  item: ImageItem;
  index: number;
  totalCount: number;
  globalCompression: CompressionSettings;
  layout: PageLayoutSettings;
  onClose: () => void;
  onNavigate: (direction: -1 | 1) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
  onUpdateOverride: (id: string, override: ImageOverride | undefined) => void;
}

export function ImagePreviewModal({
  item,
  index,
  totalCount,
  globalCompression,
  layout,
  onClose,
  onNavigate,
  onRotate,
  onRemove,
  onUpdateOverride,
}: ImagePreviewModalProps) {
  const [compareMode, setCompareMode] = useState<'side-by-side' | 'compressed'>('side-by-side');
  const [compressedPreview, setCompressedPreview] = useState<{
    url: string;
    bytes: number;
    width: number;
    height: number;
    format: 'jpeg' | 'png';
    isOriginal: boolean;
  } | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const effective = resolveImageCompression(globalCompression, item.override);
  const hasOverride = Boolean(item.override && Object.keys(item.override).length > 0);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && index > 0) onNavigate(-1);
      else if (e.key === 'ArrowRight' && index < totalCount - 1) onNavigate(1);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, onNavigate, index, totalCount]);

  // Generate actual compressed image preview so user sees exact visual impact
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setIsRendering(true);

    const timer = window.setTimeout(async () => {
      try {
        const result = await processImageForPdf(item, effective, layout.backgroundColor);
        if (cancelled) return;
        const copy = new Uint8Array(result.bytes.byteLength);
        copy.set(result.bytes);
        const blob = new Blob([copy], {
          type: result.format === 'png' ? 'image/png' : 'image/jpeg',
        });
        objectUrl = URL.createObjectURL(blob);
        setCompressedPreview({
          url: objectUrl,
          bytes: result.bytes.byteLength,
          width: result.width,
          height: result.height,
          format: result.format,
          isOriginal: result.isOriginal,
        });
      } catch {
        if (!cancelled) setCompressedPreview(null);
      } finally {
        if (!cancelled) setIsRendering(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    item,
    effective.preset,
    effective.quality,
    effective.maxDimension,
    effective.grayscale,
    item.rotation,
    layout.backgroundColor,
  ]);

  const savings = compressedPreview
    ? formatSavingsPercent(item.originalSize, compressedPreview.bytes)
    : null;

  const setOverrideField = (patch: Partial<ImageOverride>) => {
    const next: ImageOverride = {
      ...(item.override ?? {}),
      ...patch,
    };
    onUpdateOverride(item.id, next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect page ${index + 1}: ${item.name}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#111827]/85 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden bg-white sm:rounded-2xl sm:shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="font-mono text-xs font-semibold text-[#D93829] tabular-nums">
              {String(index + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
            </span>
            <h2 className="truncate text-sm font-semibold text-[#111827]" title={item.name}>
              {item.name}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-1 rounded-lg bg-[#F3F4F6] p-1 sm:flex">
              <button
                type="button"
                onClick={() => setCompareMode('side-by-side')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  compareMode === 'side-by-side'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Compare
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('compressed')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  compareMode === 'compressed'
                    ? 'bg-white text-[#111827] shadow-sm'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Output only
              </button>
            </div>

            <button
              type="button"
              onClick={() => onRotate(item.id)}
              title="Rotate 90° clockwise"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] px-2.5 text-xs font-medium text-[#374151] hover:bg-[#F3F4F6]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Rotate</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onRemove(item.id);
                onClose();
              }}
              title="Remove page"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FDF1F0] hover:text-[#B92B1E]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main body: Preview canvas + Per-page settings sidebar */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Preview stage */}
          <div className="relative flex min-h-0 flex-1 flex-col bg-[#F3F4F6] p-4 sm:p-6">
            <div
              className={`grid min-h-0 flex-1 gap-4 ${
                compareMode === 'side-by-side' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {compareMode === 'side-by-side' && (
                <div className="flex min-h-0 flex-col rounded-xl bg-white p-3 border border-[#E5E7EB]">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#111827]">Original</span>
                    <span className="font-mono text-[#6B7280] tabular-nums">
                      {item.width}×{item.height} · {formatBytes(item.originalSize)}
                    </span>
                  </div>
                  <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-[#F9FAFB] p-2">
                    <img
                      src={item.previewUrl}
                      alt={`Original ${item.name}`}
                      referrerPolicy="no-referrer"
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                </div>
              )}

              <div className="flex min-h-0 flex-col rounded-xl bg-white p-3 border border-[#E5E7EB]">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#111827]">Export output</span>
                    {isRendering && <Loader2 className="h-3 w-3 animate-spin text-[#6B7280]" />}
                  </div>
                  {compressedPreview && (
                    <span className="font-mono text-[#4B5563] tabular-nums">
                      {compressedPreview.width}×{compressedPreview.height} ·{' '}
                      {formatBytes(compressedPreview.bytes)}
                      {savings && !compressedPreview.isOriginal && (
                        <span
                          className={`ml-1.5 font-semibold ${
                            savings.isSmaller ? 'text-[#15803D]' : 'text-[#6B7280]'
                          }`}
                        >
                          ({savings.label})
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <div
                  style={{ backgroundColor: layout.backgroundColor }}
                  className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border border-[#E5E7EB] p-2"
                >
                  {compressedPreview ? (
                    <img
                      src={compressedPreview.url}
                      alt={`Compressed ${item.name}`}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <Loader2 className="h-5 w-5 animate-spin text-[#6B7280]" />
                  )}
                </div>
              </div>
            </div>

            {/* Prev / Next arrows */}
            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onNavigate(-1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="hidden text-xs text-[#6B7280] sm:block">
                Use arrow keys to browse pages · Esc to close
              </span>
              <button
                type="button"
                disabled={index === totalCount - 1}
                onClick={() => onNavigate(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Per-page override inspector */}
          <div className="w-full shrink-0 border-t border-[#E5E7EB] bg-white p-5 lg:w-72 lg:border-l lg:border-t-0 lg:overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111827]">This page only</h3>
              {hasOverride && (
                <button
                  type="button"
                  onClick={() => onUpdateOverride(item.id, undefined)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B92B1E] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              {hasOverride
                ? 'Custom settings override your global export preset for this page.'
                : 'Currently following your global compression and layout settings.'}
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#374151]">
                  Preset
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#F3F4F6] p-1">
                  {(['original', 'high', 'medium', 'low'] as Exclude<CompressionPreset, 'custom'>[]).map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          const def = COMPRESSION_PRESETS[preset];
                          setOverrideField({
                            preset,
                            quality: def.quality,
                            maxDimension: def.maxDimension,
                          });
                        }}
                        className={`rounded px-1 py-1.5 text-[11px] font-medium transition-colors ${
                          effective.preset === preset
                            ? 'bg-white text-[#111827] shadow-sm'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {COMPRESSION_PRESETS[preset].label}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor="page-quality-slider" className="font-medium text-[#374151]">
                    Quality
                  </label>
                  <span className="font-mono font-medium text-[#111827] tabular-nums">
                    {Math.round(effective.quality * 100)}%
                  </span>
                </div>
                <input
                  id="page-quality-slider"
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={Math.round(effective.quality * 100)}
                  onChange={(e) =>
                    setOverrideField({
                      preset: 'custom',
                      quality: Number(e.target.value) / 100,
                    })
                  }
                  className="folio-slider"
                />
              </div>

              <div>
                <label
                  htmlFor="page-max-dim"
                  className="mb-1.5 block text-xs font-medium text-[#374151]"
                >
                  Max dimension
                </label>
                <select
                  id="page-max-dim"
                  value={effective.maxDimension ?? 'null'}
                  onChange={(e) =>
                    setOverrideField({
                      preset: 'custom',
                      maxDimension:
                        e.target.value === 'null' ? null : Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-2 text-xs font-medium text-[#111827] focus:border-[#D93829] focus:outline-none"
                >
                  {MAX_DIMENSION_OPTIONS.map((opt) => (
                    <option key={String(opt.value)} value={opt.value ?? 'null'}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-2 pt-1">
                <span className="text-xs font-medium text-[#374151]">Grayscale</span>
                <input
                  type="checkbox"
                  checked={effective.grayscale}
                  onChange={(e) => setOverrideField({ grayscale: e.target.checked })}
                  className="h-4 w-4 rounded border-[#D1D5DB] accent-[#D93829]"
                />
              </label>

              {layout.pageSize !== 'fit' && (
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#374151]">
                    Image placement
                  </span>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-1">
                    {(['contain', 'cover'] as const).map((fit) => (
                      <button
                        key={fit}
                        type="button"
                        onClick={() => setOverrideField({ imageFit: fit })}
                        className={`rounded px-2 py-1.5 text-[11px] font-medium transition-colors ${
                          (item.override?.imageFit ?? layout.imageFit) === fit
                            ? 'bg-white text-[#111827] shadow-sm'
                            : 'text-[#4B5563] hover:text-[#111827]'
                        }`}
                      >
                        {fit === 'contain' ? 'Fit entire' : 'Fill page'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
