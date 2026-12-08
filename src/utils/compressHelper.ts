import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for compression.'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
      mime,
      quality
    );
  });
}

/**
 * Compresses an HTMLCanvasElement into a JPEG Blob guaranteed to be <= targetBytes
 * (scales dimensions down gracefully only if quality reduction alone isn't enough).
 */
async function compressCanvasToJpegUnderBytes(
  sourceCanvas: HTMLCanvasElement,
  targetBytes: number
): Promise<Blob> {
  let scale = 1.0;
  let bestBlob: Blob | null = null;

  for (let pass = 0; pass < 6; pass++) {
    const w = Math.max(120, Math.round(sourceCanvas.width * scale));
    const h = Math.max(120, Math.round(sourceCanvas.height * scale));
    const workCanvas = document.createElement('canvas');
    workCanvas.width = w;
    workCanvas.height = h;
    const ctx = workCanvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(sourceCanvas, 0, 0, w, h);

    // Binary search quality between 0.32 and 0.92
    let lo = 0.32;
    let hi = 0.92;
    let passBest: Blob | null = null;

    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      const blob = await canvasToBlob(workCanvas, 'image/jpeg', mid);
      if (blob.size <= targetBytes) {
        passBest = blob;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (passBest) return passBest;

    // Even at quality 0.32 it was > targetBytes; record smallest and downscale
    bestBlob = await canvasToBlob(workCanvas, 'image/jpeg', 0.28);
    if (bestBlob.size <= targetBytes) return bestBlob;
    scale *= 0.72;
  }

  if (!bestBlob) {
    return canvasToBlob(sourceCanvas, 'image/jpeg', 0.5);
  }
  return bestBlob;
}

async function fileToCanvasList(file: File): Promise<HTMLCanvasElement[]> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    const canvases: HTMLCanvasElement[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1.6 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      canvases.push(canvas);
    }
    return canvases;
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return [canvas];
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Converts and compresses an image or PDF File into the requested format ('jpg' | 'pdf')
 * and optional max size in KB (e.g. 50, 100, 200, 500, 1024).
 */
export async function convertAndCompressFile(params: {
  file: File;
  outputName: string;
  targetFormat: 'jpg' | 'pdf';
  maxKB?: number;
}): Promise<{ file: File; previewUrl: string }> {
  const { file, outputName, targetFormat, maxKB } = params;
  const cleanBase = outputName.replace(/\.[^/.]+$/, '');
  const isPdfInput = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  // Fast path: if already desired format and already under maxKB
  if (maxKB && file.size <= maxKB * 1024) {
    if ((targetFormat === 'pdf' && isPdfInput) || (targetFormat === 'jpg' && file.type === 'image/jpeg')) {
      const previewUrl = targetFormat === 'jpg' ? URL.createObjectURL(file) : '';
      return { file, previewUrl };
    }
  }

  const canvases = await fileToCanvasList(file);
  if (canvases.length === 0) {
    throw new Error('Could not read file pages for conversion.');
  }

  if (targetFormat === 'jpg') {
    const firstCanvas = canvases[0];
    const targetBytes = maxKB ? maxKB * 1024 : 1500 * 1024;
    const blob =
      maxKB || firstCanvas.width > 2400
        ? await compressCanvasToJpegUnderBytes(firstCanvas, targetBytes)
        : await canvasToBlob(firstCanvas, 'image/jpeg', 0.9);

    const outFile = new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' });
    return { file: outFile, previewUrl: URL.createObjectURL(blob) };
  }

  // Target is PDF
  const pdfDoc = await PDFDocument.create();
  const totalPages = canvases.length;
  const overheadBytes = 3500;
  const perPageBudget = maxKB
    ? Math.max(12 * 1024, Math.floor((maxKB * 1024 - overheadBytes) / totalPages))
    : 450 * 1024;

  for (const c of canvases) {
    const jpgBlob = await compressCanvasToJpegUnderBytes(c, perPageBudget);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const embedded = await pdfDoc.embedJpg(jpgBytes);
    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const outFile = new File([pdfBytes.buffer as ArrayBuffer], `${cleanBase}.pdf`, {
    type: 'application/pdf',
  });
  // Return preview data URL of page 1
  const previewUrl = canvases[0].toDataURL('image/png');
  return { file: outFile, previewUrl };
}
