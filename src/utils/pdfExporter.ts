import {
  PDFDocument,
  StandardFonts,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from 'pdf-lib';
import type {
  CompressionSettings,
  ExportProgress,
  ImageItem,
  PageLayoutSettings,
} from '../types/pdf';
import { MARGIN_POINTS, PAGE_DIMENSIONS_PT } from '../types/pdf';
import { resolveImageCompression, sanitizePdfFilename } from './format';
import { processImageForPdf } from './imageProcessor';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [1, 1, 1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Compute exact page dimensions in PDF points (72 pt = 1 inch) for a given image and layout.
 */
export function resolvePageSizePt(
  imageWidth: number,
  imageHeight: number,
  layout: PageLayoutSettings
): { width: number; height: number } {
  const margin = MARGIN_POINTS[layout.margin].pt;

  if (layout.pageSize === 'fit') {
    // Normalize huge pixel sizes to comfortable printable dimensions (cap long edge at 1000pt unless tiny)
    // while strictly preserving aspect ratio.
    const ratio = imageWidth / Math.max(1, imageHeight);
    const maxLongPt = 842; // ~A4 height for crisp viewer scaling
    const minShortPt = 144; // 2 inches minimum

    let drawW: number;
    let drawH: number;
    if (imageWidth >= imageHeight) {
      drawW = Math.min(Math.max(imageWidth * 0.75, minShortPt), maxLongPt);
      drawH = drawW / ratio;
    } else {
      drawH = Math.min(Math.max(imageHeight * 0.75, minShortPt), maxLongPt);
      drawW = drawH * ratio;
    }

    return {
      width: drawW + margin * 2,
      height: drawH + margin * 2,
    };
  }

  const base = PAGE_DIMENSIONS_PT[layout.pageSize];
  const isImageLandscape = imageWidth > imageHeight;

  let isLandscape: boolean;
  if (layout.orientation === 'auto') {
    isLandscape = isImageLandscape;
  } else {
    isLandscape = layout.orientation === 'landscape';
  }

  return isLandscape
    ? { width: base.height, height: base.width }
    : { width: base.width, height: base.height };
}

export async function generatePdfFromImages(
  items: ImageItem[],
  globalCompression: CompressionSettings,
  layout: PageLayoutSettings,
  rawFilename: string,
  onProgress?: (progress: ExportProgress) => void
): Promise<{ blob: Blob; filename: string; bytes: Uint8Array }> {
  if (items.length === 0) {
    throw new Error('Add at least one image before exporting.');
  }

  const filename = sanitizePdfFilename(rawFilename);
  onProgress?.({
    phase: 'preparing',
    current: 0,
    total: items.length,
    currentName: items[0].name,
  });

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(filename.replace(/\.pdf$/i, ''));
  pdfDoc.setProducer('FolioPDF');
  pdfDoc.setCreator('FolioPDF');
  pdfDoc.setCreationDate(new Date());

  const [bgR, bgG, bgB] = hexToRgbTuple(layout.backgroundColor);
  const isDarkBg = layout.backgroundColor === '#111827';
  const margin = MARGIN_POINTS[layout.margin].pt;
  const pageNumberExtraBottom = layout.showPageNumbers ? 16 : 0;

  let pageNumberFont = null;
  if (layout.showPageNumbers) {
    pageNumberFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    onProgress?.({
      phase: 'embedding',
      current: i + 1,
      total: items.length,
      currentName: item.name,
    });

    const effectiveCompression = resolveImageCompression(globalCompression, item.override);
    const effectiveFit = item.override?.imageFit ?? layout.imageFit;

    const processed = await processImageForPdf(item, effectiveCompression, layout.backgroundColor);

    const embeddedImage =
      processed.format === 'png'
        ? await pdfDoc.embedPng(processed.bytes)
        : await pdfDoc.embedJpg(processed.bytes);

    const pageSize = resolvePageSizePt(processed.width, processed.height, layout);
    const page = pdfDoc.addPage([pageSize.width, pageSize.height]);

    // Fill background color when not pure white (or always when margins/transparency exist)
    if (layout.backgroundColor !== '#ffffff') {
      page.drawRectangle({
        x: 0,
        y: 0,
        width: pageSize.width,
        height: pageSize.height,
        color: rgb(bgR, bgG, bgB),
      });
    }

    const availW = Math.max(10, pageSize.width - margin * 2);
    const availH = Math.max(10, pageSize.height - margin * 2 - pageNumberExtraBottom);
    const contentX = margin;
    const contentY = margin + pageNumberExtraBottom;

    const imgAspect = processed.width / Math.max(1, processed.height);
    const boxAspect = availW / availH;

    let drawW: number;
    let drawH: number;
    let drawX: number;
    let drawY: number;

    if (effectiveFit === 'cover' && layout.pageSize !== 'fit') {
      // Scale image to fill the target box completely while clipping via PDF page bounds/clip
      if (imgAspect > boxAspect) {
        drawH = availH;
        drawW = drawH * imgAspect;
      } else {
        drawW = availW;
        drawH = drawW / imgAspect;
      }
      drawX = contentX + (availW - drawW) / 2;
      drawY = contentY + (availH - drawH) / 2;

      // Clip cleanly to the content box when margins or page numbers exist
      if (margin > 0 || pageNumberExtraBottom > 0) {
        page.pushOperators(
          pushGraphicsState(),
          rectangle(contentX, contentY, availW, availH),
          clip(),
          endPath()
        );
        page.drawImage(embeddedImage, { x: drawX, y: drawY, width: drawW, height: drawH });
        page.pushOperators(popGraphicsState());
      } else {
        page.drawImage(embeddedImage, { x: drawX, y: drawY, width: drawW, height: drawH });
      }
    } else {
      // Contain: fit full image cleanly inside the box
      if (imgAspect > boxAspect) {
        drawW = availW;
        drawH = drawW / imgAspect;
      } else {
        drawH = availH;
        drawW = drawH * imgAspect;
      }
      drawX = contentX + (availW - drawW) / 2;
      drawY = contentY + (availH - drawH) / 2;
      page.drawImage(embeddedImage, { x: drawX, y: drawY, width: drawW, height: drawH });
    }

    if (layout.showPageNumbers && pageNumberFont) {
      const label = `${i + 1} / ${items.length}`;
      const fontSize = 9;
      const textWidth = pageNumberFont.widthOfTextAtSize(label, fontSize);
      page.drawText(label, {
        x: (pageSize.width - textWidth) / 2,
        y: Math.max(8, margin * 0.45),
        size: fontSize,
        font: pageNumberFont,
        color: isDarkBg ? rgb(0.82, 0.84, 0.88) : rgb(0.42, 0.45, 0.5),
      });
    }

    // Keep UI responsive for very large batches (50–500+ images)
    if (i < items.length - 1) {
      await yieldToBrowser();
    }
  }

  onProgress?.({
    phase: 'saving',
    current: items.length,
    total: items.length,
    currentName: filename,
  });

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  const blob = new Blob([copy], { type: 'application/pdf' });

  return { blob, filename, bytes: pdfBytes };
}
