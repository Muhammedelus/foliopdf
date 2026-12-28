import { ImagePlus, Layers, SlidersHorizontal, Upload } from 'lucide-react';

interface EmptyDropzoneProps {
  isDragActive: boolean;
  onBrowseClick: () => void;
}

export function EmptyDropzone({ isDragActive, onBrowseClick }: EmptyDropzoneProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <div
        onClick={onBrowseClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onBrowseClick();
          }
        }}
        className={`flex w-full max-w-2xl cursor-pointer flex-col items-center rounded-2xl border border-dashed px-8 py-14 text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829] focus-visible:ring-offset-2 ${
          isDragActive
            ? 'border-[#D93829] bg-[#FDF1F0]'
            : 'border-[#CBD0D6] bg-white hover:border-[#9CA3AF]'
        }`}
      >
        <div
          className={`mb-5 flex h-14 w-14 items-center justify-center rounded-xl transition-colors ${
            isDragActive
              ? 'bg-[#D93829] text-white'
              : 'bg-[#F3F4F6] text-[#374151]'
          }`}
        >
          {isDragActive ? (
            <Upload className="h-6 w-6" />
          ) : (
            <ImagePlus className="h-6 w-6" />
          )}
        </div>

        <h1 className="text-balance text-2xl font-semibold tracking-tight text-[#111827] sm:text-3xl">
          {isDragActive ? 'Drop images to add them' : 'Combine images into one PDF'}
        </h1>

        <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-[#4B5563]">
          Add as many photos, scans, or screenshots as you need. Reorder pages, compress file size, and export directly from your browser.
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onBrowseClick();
          }}
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#D93829] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829] focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
        >
          <Upload className="h-4 w-4" />
          Select Images
        </button>

        <p className="mt-4 text-xs text-[#6B7280]">
          JPG, PNG, WebP, GIF, BMP, SVG, AVIF · Unlimited pages · Processed locally in your browser
        </p>
      </div>

      {/* Concise 3-column workflow strip below the dropzone */}
      <div className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-6 border-t border-[#E5E7EB] pt-7 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <ImagePlus className="h-4 w-4 text-[#D93829]" />
            <span>Batch add</span>
          </div>
          <p className="text-xs leading-relaxed text-[#6B7280]">
            Drop dozens or hundreds of images at once, or paste directly from your clipboard.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <Layers className="h-4 w-4 text-[#D93829]" />
            <span>Easy reorder</span>
          </div>
          <p className="text-xs leading-relaxed text-[#6B7280]">
            Drag pages into place, rotate scans, sort by name or size, and preview live layouts.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <SlidersHorizontal className="h-4 w-4 text-[#D93829]" />
            <span>Smart compression</span>
          </div>
          <p className="text-xs leading-relaxed text-[#6B7280]">
            Tune quality, resolution, and grayscale with live file size estimates before exporting.
          </p>
        </div>
      </div>
    </div>
  );
}
