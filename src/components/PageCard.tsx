import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  GripVertical,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type {
  CompressionEstimate,
  CompressionSettings,
  ImageItem,
  PageLayoutSettings,
} from '../types/pdf';
import { MARGIN_POINTS } from '../types/pdf';
import {
  formatBytes,
  formatSavingsPercent,
  getExtensionLabel,
  getRotatedDimensions,
  resolveImageCompression,
} from '../utils/format';
import { resolvePageSizePt } from '../utils/pdfExporter';

interface PageCardProps {
  item: ImageItem;
  index: number;
  totalCount: number;
  layout: PageLayoutSettings;
  globalCompression: CompressionSettings;
  estimate?: CompressionEstimate;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onRotate: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onPreview: (id: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}

export function PageCard({
  item,
  index,
  totalCount,
  layout,
  globalCompression,
  estimate,
  isSelected,
  onSelect,
  onRotate,
  onDuplicate,
  onRemove,
  onPreview,
  onMove,
}: PageCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const rotated = getRotatedDimensions(item.width, item.height, item.rotation);
  const pageSizePt = resolvePageSizePt(rotated.width, rotated.height, layout);
  const pageAspect = pageSizePt.width / Math.max(1, pageSizePt.height);
  const effectiveCompression = resolveImageCompression(globalCompression, item.override);
  const effectiveFit = item.override?.imageFit ?? layout.imageFit;
  const marginPt = MARGIN_POINTS[layout.margin].pt;
  const marginPercent = Math.min(20, (marginPt / Math.max(pageSizePt.width, pageSizePt.height)) * 100);
  const isDarkBg = layout.backgroundColor === '#111827';

  // Compute sheet preview sizing so every paper fits inside a clean balanced frame
  const maxBoxW = 100;
  const isWide = pageAspect > 1.05;
  const sheetStyle = isWide
    ? { width: `${maxBoxW}%`, aspectRatio: `${pageAspect}` }
    : { height: '100%', maxWidth: '100%', aspectRatio: `${pageAspect}` };

  const savings = estimate
    ? formatSavingsPercent(item.originalSize, estimate.bytes)
    : null;

  const hasOverride = Boolean(item.override && Object.keys(item.override).length > 0);
  const ext = getExtensionLabel(item.mimeType, item.name);

  return (
    <article
      ref={setNodeRef}
      style={style}
      onClick={() => onSelect(item.id)}
      className={`group relative flex flex-col rounded-xl bg-white p-3 transition-colors duration-150 ${
        isDragging
          ? 'z-30 opacity-90 shadow-2xl ring-2 ring-[#D93829]'
          : isSelected
            ? 'ring-2 ring-[#D93829]/80 shadow-sm'
            : 'border border-[#E5E7EB] hover:border-[#CBD0D6]'
      }`}
    >
      {/* Top quiet row: drag handle, page number, quick actions */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder page ${index + 1}`}
            title="Drag to reorder"
            onClick={(e) => e.stopPropagation()}
            className="flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs font-semibold text-[#111827] tabular-nums">
            {String(index + 1).padStart(2, '0')}
          </span>
          {hasOverride && (
            <span
              className="text-[11px] font-medium text-[#B92B1E]"
              title="This page has custom compression or fit settings"
            >
              · Custom
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMove(index, -1);
            }}
            disabled={index === 0}
            aria-label="Move page earlier"
            title="Move earlier"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMove(index, 1);
            }}
            disabled={index === totalCount - 1}
            aria-label="Move page later"
            title="Move later"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(item.id);
            }}
            aria-label={`Remove ${item.name}`}
            title="Remove page"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#FDF1F0] hover:text-[#B92B1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live PDF paper sheet preview */}
      <div className="relative flex h-52 w-full items-center justify-center overflow-hidden rounded-lg bg-[#F3F4F6] p-3">
        <div
          style={{
            ...sheetStyle,
            backgroundColor: layout.backgroundColor,
            padding: `${marginPercent}%`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onPreview(item.id);
          }}
          className="paper-sheet relative flex items-center justify-center overflow-hidden rounded-[2px] border border-[#E5E7EB]/80 transition-transform duration-150"
        >
          <div
            style={{ containerType: 'size' }}
            className="relative flex h-full w-full items-center justify-center overflow-hidden"
          >
            <img
              src={item.thumbnailUrl}
              alt={item.name}
              draggable={false}
              referrerPolicy="no-referrer"
              style={{
                transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
                filter: effectiveCompression.grayscale ? 'grayscale(100%)' : undefined,
                width: item.rotation === 90 || item.rotation === 270 ? '100cqh' : '100%',
                height: item.rotation === 90 || item.rotation === 270 ? '100cqw' : '100%',
                flexShrink: 0,
              }}
              className={`select-none ${
                effectiveFit === 'cover' && layout.pageSize !== 'fit'
                  ? 'object-cover'
                  : 'object-contain'
              }`}
            />
          </div>
          {layout.showPageNumbers && (
            <span
              className={`pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 font-mono text-[8px] tabular-nums ${
                isDarkBg ? 'text-gray-300' : 'text-gray-500'
              }`}
            >
              {index + 1} / {totalCount}
            </span>
          )}
        </div>

        {/* Hover action strip inside paper well */}
        <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-lg bg-[#111827]/90 p-1 opacity-0 shadow-lg backdrop-blur-sm transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview(item.id);
            }}
            aria-label="Preview and compare compression"
            title="Inspect & compare"
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotate(item.id);
            }}
            aria-label="Rotate 90 degrees clockwise"
            title="Rotate 90°"
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate(item.id);
            }}
            aria-label="Duplicate page"
            title="Duplicate"
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Clean unboxed file & compression metadata */}
      <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
        <p
          className="truncate text-[13px] font-medium text-[#111827]"
          title={item.name}
        >
          {item.name}
        </p>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-[#6B7280] tabular-nums">
          <span>{ext}</span>
          <span aria-hidden="true">·</span>
          <span>
            {rotated.width}×{rotated.height}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-[#4B5563]">
            {estimate ? (
              <>
                <span className="text-[#9CA3AF] line-through">
                  {formatBytes(item.originalSize)}
                </span>{' '}
                <span className="font-medium text-[#111827]">
                  {formatBytes(estimate.bytes)}
                </span>
              </>
            ) : (
              formatBytes(item.originalSize)
            )}
          </span>
          {savings && estimate && !estimate.isOriginal && (
            <span
              className={`font-medium ${
                savings.isSmaller ? 'text-[#15803D]' : 'text-[#6B7280]'
              }`}
            >
              {savings.label}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
