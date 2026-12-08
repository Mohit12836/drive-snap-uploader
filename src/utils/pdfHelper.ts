import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Renders a single page of a PDF File to a PNG data URL and returns total page count.
 */
export async function renderPdfPageToDataUrl(
  file: File,
  pageNumber = 1,
  scale = 1.6
): Promise<{ dataUrl: string; pageCount: number }> {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const clampedPage = Math.min(Math.max(1, pageNumber), pdf.numPages);
  const page = await pdf.getPage(clampedPage);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable for PDF render');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return {
    dataUrl: canvas.toDataURL('image/png'),
    pageCount: pdf.numPages,
  };
}

/**
 * Splits a multi-page PDF into individual crisp PNG image Files (one per page).
 */
export async function splitPdfToImageFiles(pdfFile: File, scale = 1.8): Promise<File[]> {
  const buf = await pdfFile.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const baseName = pdfFile.name.replace(/\.pdf$/i, '');
  const outFiles: File[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Page export failed'))), 'image/png');
    });
    outFiles.push(new File([blob], `${baseName}_page_${p}.png`, { type: 'image/png' }));
  }

  return outFiles;
}

/**
 * Combines image files (JPG/PNG/WEBP) into a single clean multi-page PDF.
 */
export async function mergeImagesToPdf(imageFiles: File[], outputName: string): Promise<File> {
  const pdfDoc = await PDFDocument.create();

  for (const file of imageFiles) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let embedded;
    if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) {
      embedded = await pdfDoc.embedPng(bytes);
    } else if (file.type === 'image/jpeg' || file.type === 'image/jpg' || /\.(jpe?g)$/i.test(file.name)) {
      embedded = await pdfDoc.embedJpg(bytes);
    } else {
      // Convert WebP or other browser-supported image via canvas to PNG
      const imgUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = imgUrl;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        const pngBlob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b) : reject(new Error('Image conversion failed'))), 'image/png')
        );
        embedded = await pdfDoc.embedPng(new Uint8Array(await pngBlob.arrayBuffer()));
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    }

    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const safeName = outputName.toLowerCase().endsWith('.pdf') ? outputName : `${outputName}.pdf`;
  return new File([pdfBytes.buffer as ArrayBuffer], safeName, { type: 'application/pdf' });
}
