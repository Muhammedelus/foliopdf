import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  Download,
  ImagePlus,
  LayoutGrid,
  List,
  Loader2,
  RotateCw,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { EmptyDropzone } from './components/EmptyDropzone';
import { ImagePreviewModal } from './components/ImagePreviewModal';
import { InspectorSidebar } from './components/InspectorSidebar';
import { PageCard } from './components/PageCard';
import { PageListRow } from './components/PageListRow';
import type {
  CompressionEstimate,
  CompressionSettings,
  ExportProgress,
  ExportResult,
  ImageItem,
  ImageOverride,
  PageLayoutSettings,
  SortMode,
  ViewMode,
} from './types/pdf';
import {
  buildCompressionCacheKey,
  createId,
  formatBytes,
  resolveImageCompression,
} from './utils/format';
import {
  ingestImageFile,
  isSupportedImageFile,
  processImageForPdf,
} from './utils/imageProcessor';
import { generatePdfFromImages } from './utils/pdfExporter';

const DEFAULT_COMPRESSION: CompressionSettings = {
  preset: 'high',
  quality: 0.82,
  maxDimension: 2400,
  grayscale: false,
};

const DEFAULT_LAYOUT: PageLayoutSettings = {
  pageSize: 'a4',
  orientation: 'auto',
  margin: 'small',
  imageFit: 'contain',
  backgroundColor: '#ffffff',
  showPageNumbers: false,
};

export default function App() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [history, setHistory] = useState<ImageItem[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [filename, setFilename] = useState('document');
  const [compression, setCompression] = useState<CompressionSettings>(DEFAULT_COMPRESSION);
  const [layout, setLayout] = useState<PageLayoutSettings>(DEFAULT_LAYOUT);

  const [estimates, setEstimates] = useState<Record<string, CompressionEstimate>>({});
  const [isEstimating, setIsEstimating] = useState(false);

  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestProgress, setIngestProgress] = useState<{ done: number; total: number } | null>(null);
  const [isDragFilesOver, setIsDragFilesOver] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeText, setNoticeText] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const estimateCacheRef = useRef<Map<string, CompressionEstimate>>(new Map());
  const noticeTimerRef = useRef<number | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const showNotice = useCallback((text: string) => {
    setNoticeText(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText(null);
    }, 3200);
  }, []);

  const pushHistory = useCallback((snapshot: ImageItem[]) => {
    setHistory((prev) => [...prev.slice(-19), snapshot]);
  }, []);

  // Revoke previous PDF download blob when replaced or unmounted
  useEffect(() => {
    return () => {
      if (lastExport?.blobUrl) {
        URL.revokeObjectURL(lastExport.blobUrl);
      }
    };
  }, [lastExport]);

  // Add image files from picker, drag-drop, or clipboard paste
  const handleAddFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      const valid = incoming.filter(isSupportedImageFile);
      const skipped = incoming.length - valid.length;

      if (valid.length === 0) {
        if (incoming.length > 0) {
          setErrorBanner('No supported image files found. Use JPG, PNG, WebP, GIF, BMP, SVG, or AVIF.');
        }
        return;
      }

      setErrorBanner(null);
      setIsIngesting(true);
      setIngestProgress({ done: 0, total: valid.length });

      const added: ImageItem[] = [];
      let failedCount = 0;

      // Process in gentle batches so adding 100+ files keeps the UI responsive
      for (let i = 0; i < valid.length; i++) {
        try {
          const item = await ingestImageFile(valid[i]);
          added.push(item);
        } catch {
          failedCount += 1;
        }
        if ((i + 1) % 3 === 0 || i === valid.length - 1) {
          setIngestProgress({ done: i + 1, total: valid.length });
        }
      }

      if (added.length > 0) {
        setItems((prev) => {
          pushHistory(prev);
          return [...prev, ...added];
        });
        setLastExport(null);
      }

      setIsIngesting(false);
      setIngestProgress(null);

      if (failedCount > 0 || skipped > 0) {
        const parts: string[] = [];
        if (skipped > 0) parts.push(`${skipped} non-image ${skipped === 1 ? 'file' : 'files'} skipped`);
        if (failedCount > 0) parts.push(`${failedCount} could not be decoded`);
        setErrorBanner(parts.join(' · '));
      } else if (added.length > 0) {
        showNotice(`Added ${added.length} ${added.length === 1 ? 'image' : 'images'}`);
      }
    },
    [pushHistory, showNotice]
  );

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Full-window drag & drop listeners for effortless image ingestion
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDragFilesOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragFilesOver(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragFilesOver(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void handleAddFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleAddFiles]);

  // Clipboard paste support (paste screenshots directly!)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const files: File[] = [];
      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;
      for (const item of Array.from(clipboardItems)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            const ext = f.type.split('/')[1] || 'png';
            const named =
              f.name && f.name !== 'image.png'
                ? f
                : new File([f], `pasted-${Date.now()}-${files.length + 1}.${ext}`, {
                    type: f.type,
                  });
            files.push(named);
          }
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void handleAddFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleAddFiles]);

  // Undo & delete keyboard shortcuts
  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const restored = prev[prev.length - 1];
      setItems(restored);
      setLastExport(null);
      showNotice('Undid last change');
      return prev.slice(0, -1);
    });
  }, [showNotice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isEditingText || previewId) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        setItems((prev) => {
          const next = prev.filter((item) => item.id !== selectedId);
          if (next.length !== prev.length) {
            pushHistory(prev);
            setSelectedId(null);
            setLastExport(null);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, previewId, selectedId, pushHistory]);

  // Debounced background compression estimation for accurate live PDF size previews
  useEffect(() => {
    if (items.length === 0) {
      setEstimates({});
      setIsEstimating(false);
      return;
    }

    let cancelled = false;
    const needed: { item: ImageItem; key: string; settings: CompressionSettings }[] = [];
    const immediate: Record<string, CompressionEstimate> = {};

    for (const item of items) {
      const effective = resolveImageCompression(compression, item.override);
      const key = buildCompressionCacheKey(item, effective, layout.backgroundColor);
      const cached = estimateCacheRef.current.get(key);
      if (cached) {
        immediate[item.id] = cached;
      } else {
        needed.push({ item, key, settings: effective });
      }
    }

    setEstimates(immediate);
    if (needed.length === 0) {
      setIsEstimating(false);
      return;
    }

    setIsEstimating(true);
    const timer = window.setTimeout(async () => {
      for (const job of needed) {
        if (cancelled) return;
        try {
          const processed = await processImageForPdf(
            job.item,
            job.settings,
            layout.backgroundColor
          );
          if (cancelled) return;
          const est: CompressionEstimate = {
            key: job.key,
            bytes: processed.bytes.byteLength,
            width: processed.width,
            height: processed.height,
            format: processed.format,
            isOriginal: processed.isOriginal,
          };
          estimateCacheRef.current.set(job.key, est);
          setEstimates((prev) => ({ ...prev, [job.item.id]: est }));
        } catch {
          // Skip failed estimate silently; original size remains displayed
        }
        // Yield to keep sliders & drag reordering silky smooth even with 100+ images
        await new Promise((r) => setTimeout(r, 0));
      }
      if (!cancelled) setIsEstimating(false);
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [items, compression, layout.backgroundColor]);

  // Derived totals
  const { originalTotalBytes, estimatedTotalBytes, estimatedReadyCount } = useMemo(() => {
    let orig = 0;
    let est = 0;
    let ready = 0;
    for (const item of items) {
      orig += item.originalSize;
      const e = estimates[item.id];
      if (e) {
        est += e.bytes;
        ready += 1;
      } else {
        est += item.originalSize;
      }
    }
    return {
      originalTotalBytes: orig,
      estimatedTotalBytes: est,
      estimatedReadyCount: ready,
    };
  }, [items, estimates]);

  // Reorder & mutate handlers
  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setItems((prev) => {
      const oldIndex = prev.findIndex((i) => i.id === active.id);
      const newIndex = prev.findIndex((i) => i.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      pushHistory(prev);
      setLastExport(null);
      return arrayMove(prev, oldIndex, newIndex);
    });
  };

  const handleMove = useCallback(
    (index: number, direction: -1 | 1) => {
      setItems((prev) => {
        const target = index + direction;
        if (target < 0 || target >= prev.length) return prev;
        pushHistory(prev);
        setLastExport(null);
        return arrayMove(prev, index, target);
      });
    },
    [pushHistory]
  );

  const handleRotate = useCallback(
    (id: string) => {
      setItems((prev) => {
        pushHistory(prev);
        setLastExport(null);
        return prev.map((item) =>
          item.id === id
            ? { ...item, rotation: ((item.rotation + 90) % 360) as 0 | 90 | 180 | 270 }
            : item
        );
      });
    },
    [pushHistory]
  );

  const handleRotateAll = useCallback(() => {
    if (items.length === 0) return;
    setItems((prev) => {
      pushHistory(prev);
      setLastExport(null);
      return prev.map((item) => ({
        ...item,
        rotation: ((item.rotation + 90) % 360) as 0 | 90 | 180 | 270,
      }));
    });
    showNotice('Rotated all pages 90°');
  }, [items.length, pushHistory, showNotice]);

  const handleDuplicate = useCallback(
    (id: string) => {
      setItems((prev) => {
        const idx = prev.findIndex((item) => item.id === id);
        if (idx < 0) return prev;
        const original = prev[idx];
        const copy: ImageItem = {
          ...original,
          id: createId(),
          override: original.override ? { ...original.override } : undefined,
        };
        pushHistory(prev);
        setLastExport(null);
        const next = [...prev];
        next.splice(idx + 1, 0, copy);
        return next;
      });
    },
    [pushHistory]
  );

  const handleRemove = useCallback(
    (id: string) => {
      setItems((prev) => {
        pushHistory(prev);
        setLastExport(null);
        return prev.filter((item) => item.id !== id);
      });
      if (selectedId === id) setSelectedId(null);
    },
    [pushHistory, selectedId]
  );

  const handleClearAll = useCallback(() => {
    if (items.length === 0) return;
    pushHistory(items);
    setItems([]);
    setSelectedId(null);
    setPreviewId(null);
    setLastExport(null);
    showNotice('Cleared all images — click Undo to restore');
  }, [items, pushHistory, showNotice]);

  const handleUpdateOverride = useCallback(
    (id: string, override: ImageOverride | undefined) => {
      setItems((prev) => {
        setLastExport(null);
        return prev.map((item) => (item.id === id ? { ...item, override } : item));
      });
    },
    []
  );

  const handleSort = useCallback(
    (mode: SortMode) => {
      if (items.length < 2) return;
      setItems((prev) => {
        pushHistory(prev);
        setLastExport(null);
        const next = [...prev];
        switch (mode) {
          case 'name-asc':
            next.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
            break;
          case 'name-desc':
            next.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
            break;
          case 'size-desc':
            next.sort((a, b) => b.originalSize - a.originalSize);
            break;
          case 'size-asc':
            next.sort((a, b) => a.originalSize - b.originalSize);
            break;
          case 'date-asc':
            next.sort((a, b) => a.lastModified - b.lastModified);
            break;
          case 'date-desc':
            next.sort((a, b) => b.lastModified - a.lastModified);
            break;
          case 'reverse':
            next.reverse();
            break;
        }
        return next;
      });
      showNotice('Reordered pages');
    },
    [items.length, pushHistory, showNotice]
  );

  // Export PDF handler
  const handleExport = useCallback(async () => {
    if (items.length === 0 || isExporting) return;
    setErrorBanner(null);
    setIsExporting(true);
    setExportProgress({
      phase: 'preparing',
      current: 0,
      total: items.length,
      currentName: items[0].name,
    });

    try {
      const { blob, filename: outName } = await generatePdfFromImages(
        items,
        compression,
        layout,
        filename,
        (prog) => setExportProgress(prog)
      );

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = outName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setLastExport({
        filename: outName,
        size: blob.size,
        originalTotal: originalTotalBytes,
        pageCount: items.length,
        blobUrl,
        createdAt: Date.now(),
      });
      showNotice(`Exported ${outName} (${formatBytes(blob.size)})`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Something went wrong while building your PDF.';
      setErrorBanner(message);
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  }, [items, compression, layout, filename, isExporting, originalTotalBytes, showNotice]);

  const activeDragItem = activeDragId
    ? items.find((i) => i.id === activeDragId) ?? null
    : null;
  const previewIndex = previewId ? items.findIndex((i) => i.id === previewId) : -1;
  const previewItem = previewIndex >= 0 ? items[previewIndex] : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F3F4F6] text-[#111827]">
      {/* Hidden multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleAddFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Strict 3-zone Top Bar Contract */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
        {/* Zone 1: Brand wordmark (single text element) */}
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
        >
          FolioPDF
        </a>

        {/* Zone 2: Concise single-line text utility links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-[#4B5563] md:flex">
          <button
            type="button"
            onClick={openFilePicker}
            className="transition-colors hover:text-[#111827] whitespace-nowrap shrink-0"
          >
            Add images
          </button>
          <button
            type="button"
            onClick={handleRotateAll}
            disabled={items.length === 0}
            className="transition-colors hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Rotate all
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="transition-colors hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            disabled={items.length === 0}
            className="transition-colors hover:text-[#B92B1E] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Clear all
          </button>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileInspectorOpen(true)}
            aria-label="Open compression and layout settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#374151] hover:bg-[#F9FAFB] lg:hidden whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Options
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={items.length === 0 || isExporting}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#D93829] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:cursor-not-allowed disabled:bg-[#E5E7EB] disabled:text-[#6B7280] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829] focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Export PDF</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Light-table page canvas */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Error / status strip */}
          {errorBanner && (
            <div className="flex items-center justify-between gap-3 border-b border-[#FECACA] bg-[#FDF1F0] px-4 py-2 text-xs text-[#991B1B] sm:px-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="rounded p-0.5 hover:bg-[#FEE2E2]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {isIngesting && ingestProgress && (
            <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 py-2 text-xs text-[#374151] sm:px-6">
              <div className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D93829]" />
                <span className="font-medium tabular-nums">
                  Adding images… {ingestProgress.done} of {ingestProgress.total}
                </span>
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div className="flex min-h-0 flex-1 overflow-y-auto">
              <EmptyDropzone
                isDragActive={isDragFilesOver}
                onBrowseClick={openFilePicker}
              />
            </div>
          ) : (
            <>
              {/* Workspace toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 sm:px-6">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4B5563] tabular-nums">
                  <span className="font-semibold text-[#111827]">
                    {items.length} {items.length === 1 ? 'page' : 'pages'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{formatBytes(originalTotalBytes)}</span>
                  <span className="hidden text-[#6B7280] sm:inline">
                    · Drag to reorder
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Sort dropdown */}
                  <select
                    aria-label="Sort pages"
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      handleSort(e.target.value as SortMode);
                      e.target.value = '';
                    }}
                    className="h-8 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-medium text-[#374151] hover:border-[#9CA3AF] focus:border-[#D93829] focus:outline-none"
                  >
                    <option value="" disabled>
                      Sort pages…
                    </option>
                    <option value="name-asc">Filename (A → Z)</option>
                    <option value="name-desc">Filename (Z → A)</option>
                    <option value="size-desc">Size (largest first)</option>
                    <option value="size-asc">Size (smallest first)</option>
                    <option value="date-asc">Date (oldest first)</option>
                    <option value="date-desc">Date (newest first)</option>
                    <option value="reverse">Reverse current order</option>
                  </select>

                  {/* Grid / List segmented view toggle */}
                  <div className="flex items-center gap-0.5 rounded-lg bg-[#E5E7EB]/70 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      title="Grid view"
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-white text-[#111827] shadow-sm'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      title="List view"
                      className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                        viewMode === 'list'
                          ? 'bg-white text-[#111827] shadow-sm'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Mobile quick buttons */}
                  <button
                    type="button"
                    onClick={handleRotateAll}
                    aria-label="Rotate all pages"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6] md:hidden"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndo}
                      aria-label="Undo last action"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6] md:hidden"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={openFilePicker}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] transition-colors hover:border-[#9CA3AF] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#D93829]" />
                    <span>Add more</span>
                  </button>
                </div>
              </div>

              {/* Scrollable page grid or dense list */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onDragCancel={() => setActiveDragId(null)}
                >
                  {viewMode === 'grid' ? (
                    <SortableContext
                      items={items.map((i) => i.id)}
                      strategy={rectSortingStrategy}
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                        {items.map((item, idx) => (
                          <PageCard
                            key={item.id}
                            item={item}
                            index={idx}
                            totalCount={items.length}
                            layout={layout}
                            globalCompression={compression}
                            estimate={estimates[item.id]}
                            isSelected={selectedId === item.id}
                            onSelect={setSelectedId}
                            onRotate={handleRotate}
                            onDuplicate={handleDuplicate}
                            onRemove={handleRemove}
                            onPreview={setPreviewId}
                            onMove={handleMove}
                          />
                        ))}

                        {/* Add more card inside grid */}
                        <button
                          type="button"
                          onClick={openFilePicker}
                          className="flex min-h-[296px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD0D6] bg-white/60 p-6 text-center text-[#6B7280] transition-colors hover:border-[#D93829] hover:bg-white hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]"
                        >
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F3F4F6] text-[#4B5563]">
                            <ImagePlus className="h-5 w-5" />
                          </div>
                          <span className="text-sm font-medium">Add more images</span>
                          <span className="text-xs text-[#9CA3AF]">
                            Click, drop, or paste
                          </span>
                        </button>
                      </div>
                    </SortableContext>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                      {/* Table header */}
                      <div className="hidden grid-cols-[auto_40px_48px_minmax(0,1.5fr)_110px_140px_auto] items-center gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-[11px] font-medium text-[#6B7280] sm:grid">
                        <span className="w-7" aria-hidden="true" />
                        <span>Page</span>
                        <span aria-hidden="true" />
                        <span>Filename</span>
                        <span className="text-right">Original</span>
                        <span className="text-right">Output</span>
                        <span className="w-[164px] text-right">Actions</span>
                      </div>
                      <SortableContext
                        items={items.map((i) => i.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="divide-y divide-[#E5E7EB]">
                          {items.map((item, idx) => (
                            <PageListRow
                              key={item.id}
                              item={item}
                              index={idx}
                              totalCount={items.length}
                              globalCompression={compression}
                              estimate={estimates[item.id]}
                              isSelected={selectedId === item.id}
                              onSelect={setSelectedId}
                              onRotate={handleRotate}
                              onRemove={handleRemove}
                              onPreview={setPreviewId}
                              onMove={handleMove}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </div>
                  )}

                  <DragOverlay dropAnimation={null}>
                    {activeDragItem ? (
                      <div className="flex w-52 items-center gap-3 rounded-xl border border-[#D93829] bg-white p-2.5 shadow-2xl">
                        <img
                          src={activeDragItem.thumbnailUrl}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded object-contain bg-[#F3F4F6]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#111827]">
                            {activeDragItem.name}
                          </p>
                          <p className="font-mono text-[11px] text-[#6B7280]">
                            Moving page…
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>
              </div>
            </>
          )}

          {/* Subtle full-canvas drop overlay when files are dragged over populated workspace */}
          {isDragFilesOver && items.length > 0 && (
            <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D93829] bg-[#FDF1F0]/90 backdrop-blur-[2px]">
              <ImagePlus className="h-9 w-9 text-[#D93829]" />
              <p className="mt-2 text-base font-semibold text-[#111827]">
                Drop images to append to your PDF
              </p>
            </div>
          )}

          {/* Ephemeral action toast */}
          {noticeText && (
            <div className="pointer-events-none fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-[#111827] px-4 py-2 text-xs font-medium text-white shadow-lg">
              {noticeText}
            </div>
          )}
        </main>

        {/* Right: Desktop Inspector Sidebar */}
        <div className="hidden w-[340px] shrink-0 border-l border-[#E5E7EB] lg:block">
          <InspectorSidebar
            pageCount={items.length}
            originalTotalBytes={originalTotalBytes}
            estimatedTotalBytes={estimatedTotalBytes}
            estimatedReadyCount={estimatedReadyCount}
            isEstimating={isEstimating}
            compression={compression}
            onCompressionChange={setCompression}
            layout={layout}
            onLayoutChange={setLayout}
            filename={filename}
            onFilenameChange={setFilename}
            isExporting={isExporting}
            exportProgress={exportProgress}
            lastExport={lastExport}
            onExport={handleExport}
          />
        </div>
      </div>

      {/* Mobile slide-over inspector drawer */}
      {mobileInspectorOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#111827]/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileInspectorOpen(false)}
        >
          <div
            className="h-full w-full max-w-sm shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <InspectorSidebar
              pageCount={items.length}
              originalTotalBytes={originalTotalBytes}
              estimatedTotalBytes={estimatedTotalBytes}
              estimatedReadyCount={estimatedReadyCount}
              isEstimating={isEstimating}
              compression={compression}
              onCompressionChange={setCompression}
              layout={layout}
              onLayoutChange={setLayout}
              filename={filename}
              onFilenameChange={setFilename}
              isExporting={isExporting}
              exportProgress={exportProgress}
              lastExport={lastExport}
              onExport={handleExport}
              onCloseMobile={() => setMobileInspectorOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Full-resolution comparison & per-page override modal */}
      {previewItem && (
        <ImagePreviewModal
          item={previewItem}
          index={previewIndex}
          totalCount={items.length}
          globalCompression={compression}
          layout={layout}
          onClose={() => setPreviewId(null)}
          onNavigate={(dir) => {
            const nextIdx = previewIndex + dir;
            if (nextIdx >= 0 && nextIdx < items.length) {
              setPreviewId(items[nextIdx].id);
            }
          }}
          onRotate={handleRotate}
          onRemove={handleRemove}
          onUpdateOverride={handleUpdateOverride}
        />
      )}
    </div>
  );
}
