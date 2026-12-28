import { Check, Download, Loader2, X } from 'lucide-react';
import type {
  CompressionPreset,
  CompressionSettings,
  ExportProgress,
  ExportResult,
  ImageFitMode,
  MarginPreset,
  OrientationMode,
  PageLayoutSettings,
  PageSizeId,
} from '../types/pdf';
import {
  COMPRESSION_PRESETS,
  MARGIN_POINTS,
  MAX_DIMENSION_OPTIONS,
  PAGE_DIMENSIONS_PT,
} from '../types/pdf';
import { formatBytes, formatSavingsPercent } from '../utils/format';

interface InspectorSidebarProps {
  pageCount: number;
  originalTotalBytes: number;
  estimatedTotalBytes: number;
  estimatedReadyCount: number;
  isEstimating: boolean;
  compression: CompressionSettings;
  onCompressionChange: (next: CompressionSettings) => void;
  layout: PageLayoutSettings;
  onLayoutChange: (next: PageLayoutSettings) => void;
  filename: string;
  onFilenameChange: (name: string) => void;
  isExporting: boolean;
  exportProgress: ExportProgress | null;
  lastExport: ExportResult | null;
  onExport: () => void;
  onCloseMobile?: () => void;
}

const PRESET_ORDER: CompressionPreset[] = ['original', 'high', 'medium', 'low', 'custom'];

const BG_SWATCHES: { value: PageLayoutSettings['backgroundColor']; label: string }[] = [
  { value: '#ffffff', label: 'White' },
  { value: '#f3f4f6', label: 'Light gray' },
  { value: '#111827', label: 'Charcoal' },
];

export function InspectorSidebar({
  pageCount,
  originalTotalBytes,
  estimatedTotalBytes,
  estimatedReadyCount,
  isEstimating,
  compression,
  onCompressionChange,
  layout,
  onLayoutChange,
  filename,
  onFilenameChange,
  isExporting,
  exportProgress,
  lastExport,
  onExport,
  onCloseMobile,
}: InspectorSidebarProps) {
  const hasAllEstimates = pageCount > 0 && estimatedReadyCount === pageCount;
  const savings = formatSavingsPercent(originalTotalBytes, estimatedTotalBytes);
  const ratioPct =
    originalTotalBytes > 0
      ? Math.min(100, Math.max(4, Math.round((estimatedTotalBytes / originalTotalBytes) * 100)))
      : 100;

  const handlePresetSelect = (preset: CompressionPreset) => {
    if (preset === 'custom') {
      onCompressionChange({
        ...compression,
        preset: 'custom',
      });
      return;
    }
    const def = COMPRESSION_PRESETS[preset];
    onCompressionChange({
      ...compression,
      preset,
      quality: def.quality,
      maxDimension: def.maxDimension,
    });
  };

  const progressPercent = exportProgress
    ? Math.round((exportProgress.current / Math.max(1, exportProgress.total)) * 100)
    : 0;

  return (
    <aside className="flex h-full w-full flex-col bg-white">
      {/* Mobile drawer header */}
      {onCloseMobile && (
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 lg:hidden">
          <h2 className="text-sm font-semibold text-[#111827]">Export & Compression</h2>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close settings panel"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Scrollable controls */}
      <div className="flex-1 overflow-y-auto">
        {/* Section 1: Compression & live size estimate */}
        <section className="border-b border-[#E5E7EB] px-5 py-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#111827]">Compression</h2>
            {pageCount > 0 && isEstimating && (
              <span className="flex items-center gap-1.5 text-[11px] text-[#6B7280]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Estimating {estimatedReadyCount}/{pageCount}
              </span>
            )}
          </div>

          {/* Preset segmented control */}
          <div className="mt-3 grid grid-cols-5 gap-1 rounded-lg bg-[#F3F4F6] p-1">
            {PRESET_ORDER.map((preset) => {
              const active = compression.preset === preset;
              const label =
                preset === 'custom' ? 'Custom' : COMPRESSION_PRESETS[preset].label;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handlePresetSelect(preset)}
                  className={`rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829] ${
                    active
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-xs text-[#6B7280]">
            {compression.preset === 'custom'
              ? `${Math.round(compression.quality * 100)}% quality · ${
                  compression.maxDimension ? `Max ${compression.maxDimension} px` : 'Original resolution'
                }`
              : COMPRESSION_PRESETS[compression.preset].description}
          </p>

          {/* Quality & Max Dimension sliders (always visible for quick tuning except strictly hidden when original unless user adjusts) */}
          <div className="mt-4 space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="quality-slider" className="font-medium text-[#374151]">
                  Image quality
                </label>
                <span className="font-mono font-medium text-[#111827] tabular-nums">
                  {Math.round(compression.quality * 100)}%
                </span>
              </div>
              <input
                id="quality-slider"
                type="range"
                min={10}
                max={100}
                step={2}
                value={Math.round(compression.quality * 100)}
                onChange={(e) => {
                  const q = Number(e.target.value) / 100;
                  onCompressionChange({
                    ...compression,
                    preset: 'custom',
                    quality: q,
                  });
                }}
                className="folio-slider"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[#9CA3AF]">
                <span>Smallest file</span>
                <span>Sharpest</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="max-dim-select"
                className="mb-1.5 block text-xs font-medium text-[#374151]"
              >
                Max image dimension
              </label>
              <select
                id="max-dim-select"
                value={compression.maxDimension ?? 'null'}
                onChange={(e) => {
                  const val = e.target.value === 'null' ? null : Number(e.target.value);
                  onCompressionChange({
                    ...compression,
                    preset: 'custom',
                    maxDimension: val,
                  });
                }}
                className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-medium text-[#111827] transition-colors hover:border-[#9CA3AF] focus:border-[#D93829] focus:outline-none focus:ring-2 focus:ring-[#D93829]/20"
              >
                {MAX_DIMENSION_OPTIONS.map((opt) => (
                  <option key={String(opt.value)} value={opt.value ?? 'null'}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
              <div>
                <span className="block text-xs font-medium text-[#374151]">
                  Convert to grayscale
                </span>
                <span className="block text-[11px] text-[#6B7280]">
                  Ideal for documents and receipts
                </span>
              </div>
              <input
                type="checkbox"
                checked={compression.grayscale}
                onChange={(e) =>
                  onCompressionChange({ ...compression, grayscale: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#D1D5DB] text-[#D93829] accent-[#D93829] focus:ring-[#D93829]"
              />
            </label>
          </div>

          {/* Live output size comparison */}
          {pageCount > 0 && (
            <div className="mt-5 rounded-lg bg-[#F9FAFB] p-3 border border-[#E5E7EB]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[#4B5563]">Estimated PDF size</span>
                <span className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                  {estimatedReadyCount > 0
                    ? `~${formatBytes(estimatedTotalBytes)}`
                    : formatBytes(originalTotalBytes)}
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
                <div
                  style={{ width: `${ratioPct}%` }}
                  className={`h-full rounded-full transition-transform duration-200 ${
                    savings.isSmaller ? 'bg-[#16A34A]' : 'bg-[#4B5563]'
                  }`}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-[#6B7280] tabular-nums">
                <span>Original: {formatBytes(originalTotalBytes)}</span>
                {hasAllEstimates && savings.isSmaller ? (
                  <span className="font-medium text-[#15803D]">
                    Saves {formatBytes(originalTotalBytes - estimatedTotalBytes)} ({savings.label})
                  </span>
                ) : hasAllEstimates && compression.preset === 'original' && !compression.grayscale ? (
                  <span>Lossless embed</span>
                ) : (
                  <span>{savings.label}</span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Section 2: Page layout */}
        <section className="px-5 py-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#111827]">Page layout</h2>

          <div>
            <label
              htmlFor="pdf-filename"
              className="mb-1.5 block text-xs font-medium text-[#374151]"
            >
              Output filename
            </label>
            <div className="flex items-center rounded-lg border border-[#D1D5DB] bg-white focus-within:border-[#D93829] focus-within:ring-2 focus-within:ring-[#D93829]/20">
              <input
                id="pdf-filename"
                type="text"
                value={filename}
                onChange={(e) => onFilenameChange(e.target.value)}
                placeholder="document"
                className="min-w-0 flex-1 rounded-l-lg bg-transparent px-3 py-2 text-xs font-medium text-[#111827] placeholder-[#9CA3AF] focus:outline-none"
              />
              <span className="border-l border-[#E5E7EB] px-2.5 py-2 font-mono text-[11px] text-[#6B7280]">
                .pdf
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="page-size-select"
              className="mb-1.5 block text-xs font-medium text-[#374151]"
            >
              Page size
            </label>
            <select
              id="page-size-select"
              value={layout.pageSize}
              onChange={(e) =>
                onLayoutChange({ ...layout, pageSize: e.target.value as PageSizeId })
              }
              className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs font-medium text-[#111827] transition-colors hover:border-[#9CA3AF] focus:border-[#D93829] focus:outline-none focus:ring-2 focus:ring-[#D93829]/20"
            >
              <option value="fit">Fit to image (original ratio)</option>
              {(Object.keys(PAGE_DIMENSIONS_PT) as Array<Exclude<PageSizeId, 'fit'>>).map(
                (key) => (
                  <option key={key} value={key}>
                    {PAGE_DIMENSIONS_PT[key].label} ({PAGE_DIMENSIONS_PT[key].detail})
                  </option>
                )
              )}
            </select>
          </div>

          {/* Orientation */}
          <div className={layout.pageSize === 'fit' ? 'opacity-50' : ''}>
            <span className="mb-1.5 block text-xs font-medium text-[#374151]">
              Orientation
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#F3F4F6] p-1">
              {(['auto', 'portrait', 'landscape'] as OrientationMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={layout.pageSize === 'fit'}
                  onClick={() => onLayoutChange({ ...layout, orientation: mode })}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-medium capitalize transition-colors whitespace-nowrap disabled:cursor-not-allowed ${
                    layout.orientation === mode
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Margins */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#374151]">
              Margins
            </span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#F3F4F6] p-1">
              {(['none', 'small', 'medium', 'large'] as MarginPreset[]).map((margin) => (
                <button
                  key={margin}
                  type="button"
                  onClick={() => onLayoutChange({ ...layout, margin })}
                  className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    layout.margin === margin
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {MARGIN_POINTS[margin].label}
                </button>
              ))}
            </div>
          </div>

          {/* Image Fit */}
          <div className={layout.pageSize === 'fit' ? 'opacity-50' : ''}>
            <span className="mb-1.5 block text-xs font-medium text-[#374151]">
              Image placement
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-1">
              {([
                { id: 'contain', label: 'Fit entire image' },
                { id: 'cover', label: 'Fill page' },
              ] as { id: ImageFitMode; label: string }[]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={layout.pageSize === 'fit'}
                  onClick={() => onLayoutChange({ ...layout, imageFit: opt.id })}
                  className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed ${
                    layout.imageFit === opt.id
                      ? 'bg-white text-[#111827] shadow-sm'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Background color */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-[#374151]">Page background</span>
            <div className="flex items-center gap-2">
              {BG_SWATCHES.map((swatch) => {
                const active = layout.backgroundColor === swatch.value;
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    aria-label={`${swatch.label} page background`}
                    title={swatch.label}
                    onClick={() =>
                      onLayoutChange({ ...layout, backgroundColor: swatch.value })
                    }
                    style={{ backgroundColor: swatch.value }}
                    className={`h-6 w-6 rounded-full border transition-transform ${
                      active
                        ? 'scale-110 border-[#D93829] ring-2 ring-[#D93829]/30'
                        : 'border-[#CBD0D6] hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Page numbers toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
            <span className="text-xs font-medium text-[#374151]">Show page numbers</span>
            <input
              type="checkbox"
              checked={layout.showPageNumbers}
              onChange={(e) =>
                onLayoutChange({ ...layout, showPageNumbers: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#D1D5DB] text-[#D93829] accent-[#D93829] focus:ring-[#D93829]"
            />
          </label>
        </section>
      </div>

      {/* Sticky Export footer */}
      <div className="border-t border-[#E5E7EB] bg-white px-5 py-4">
        {isExporting && exportProgress && (
          <div className="mb-3">
            <div className="mb-1 flex items-center justify-between text-xs text-[#374151]">
              <span className="truncate font-medium">
                {exportProgress.phase === 'saving'
                  ? 'Finalizing PDF...'
                  : `Processing page ${exportProgress.current} of ${exportProgress.total}`}
              </span>
              <span className="font-mono text-[11px] tabular-nums">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
              <div
                style={{ width: `${progressPercent}%` }}
                className="h-full rounded-full bg-[#D93829] transition-all duration-150"
              />
            </div>
          </div>
        )}

        {lastExport && !isExporting && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-[#F0FDF4] px-3 py-2 text-xs text-[#166534] border border-[#BBF7D0]">
            <div className="flex min-w-0 items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-medium tabular-nums">
                Saved {formatBytes(lastExport.size)} · {lastExport.pageCount}{' '}
                {lastExport.pageCount === 1 ? 'page' : 'pages'}
              </span>
            </div>
            <a
              href={lastExport.blobUrl}
              download={lastExport.filename}
              className="shrink-0 font-semibold underline hover:text-[#14532D]"
            >
              Download again
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={onExport}
          disabled={pageCount === 0 || isExporting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D93829] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:cursor-not-allowed disabled:bg-[#D1D5DB] disabled:text-[#6B7280] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829] focus-visible:ring-offset-2"
        >
          {isExporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Building PDF...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Export PDF {pageCount > 0 ? `(${pageCount})` : ''}
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
