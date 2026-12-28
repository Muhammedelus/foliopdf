import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  GripVertical,
  RotateCw,
  Trash2,
} from 'lucide-react';
import type {
  CompressionEstimate,
  CompressionSettings,
  ImageItem,
} from '../types/pdf';
import {
  formatBytes,
  formatSavingsPercent,
  getExtensionLabel,
  getRotatedDimensions,
  resolveImageCompression,
} from '../utils/format';

interface PageListRowProps {
  item: ImageItem;
  index: number;
  totalCount: number;
  globalCompression: CompressionSettings;
  estimate?: CompressionEstimate;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
  onPreview: (id: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}

export function PageListRow({
  item,
  index,
  totalCount,
  globalCompression,
  estimate,
  isSelected,
  onSelect,
  onRotate,
  onRemove,
  onPreview,
  onMove,
}: PageListRowProps) {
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
  const effectiveCompression = resolveImageCompression(globalCompression, item.override);
  const savings = estimate
    ? formatSavingsPercent(item.originalSize, estimate.bytes)
    : null;
  const ext = getExtensionLabel(item.mimeType, item.name);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => onSelect(item.id)}
      className={`group grid grid-cols-[auto_44px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5 transition-colors sm:grid-cols-[auto_40px_48px_minmax(0,1.5fr)_110px_140px_auto] ${
        isDragging
          ? 'relative z-30 rounded-lg bg-white shadow-xl ring-2 ring-[#D93829]'
          : isSelected
            ? 'bg-[#FDF1F0]/60'
            : 'bg-white hover:bg-[#F9FAFB]'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder page ${index + 1}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-8 w-7 cursor-grab items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <span className="hidden font-mono text-xs font-semibold text-[#4B5563] tabular-nums sm:block">
        {String(index + 1).padStart(2, '0')}
      </span>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPreview(item.id);
        }}
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded border border-[#E5E7EB] bg-[#F3F4F6]"
        title="Inspect & compare"
      >
        <img
          src={item.thumbnailUrl}
          alt={item.name}
          draggable={false}
          referrerPolicy="no-referrer"
          style={{
            transform: `rotate(${item.rotation}deg)`,
            filter: effectiveCompression.grayscale ? 'grayscale(100%)' : undefined,
          }}
          className="h-full w-full object-contain"
        />
      </button>

      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium text-[#111827]" title={item.name}>
          {item.name}
        </p>
        <p className="font-mono text-[11px] text-[#6B7280] tabular-nums">
          <span className="sm:hidden">Page {index + 1} · </span>
          {ext} · {rotated.width}×{rotated.height}
          {item.override ? ' · Custom' : ''}
        </p>
      </div>

      <div className="hidden text-right font-mono text-xs text-[#6B7280] tabular-nums sm:block">
        {formatBytes(item.originalSize)}
      </div>

      <div className="hidden text-right font-mono text-xs tabular-nums sm:block">
        {estimate ? (
          <div className="flex flex-col items-end">
            <span className="font-medium text-[#111827]">{formatBytes(estimate.bytes)}</span>
            {!estimate.isOriginal && savings && (
              <span
                className={`text-[11px] ${
                  savings.isSmaller ? 'text-[#15803D]' : 'text-[#6B7280]'
                }`}
              >
                {savings.label}
              </span>
            )}
          </div>
        ) : (
          <span className="text-[#9CA3AF]">—</span>
        )}
      </div>

      <div className="flex items-center justify-end gap-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMove(index, -1);
          }}
          disabled={index === 0}
          aria-label="Move page up"
          title="Move up"
          className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onMove(index, 1);
          }}
          disabled={index === totalCount - 1}
          aria-label="Move page down"
          title="Move down"
          className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRotate(item.id);
          }}
          aria-label="Rotate 90 degrees"
          title="Rotate 90°"
          className="hidden h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111827] sm:flex"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreview(item.id);
          }}
          aria-label="Preview and compare"
          title="Inspect & compare"
          className="hidden h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#E5E7EB]/60 hover:text-[#111827] sm:flex"
        >
          <Eye className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item.id);
          }}
          aria-label={`Remove ${item.name}`}
          title="Remove"
          className="flex h-8 w-8 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#FDF1F0] hover:text-[#B92B1E]"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
