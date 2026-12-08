import type { Crop, PercentCrop, PixelCrop } from 'react-image-crop';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for cropping.'));
    img.src = src;
  });
}

/**
 * Physically rotates an image by 90/180/270 degrees into a new blob URL
 * so the interactive cropper always operates on true upright dimensions.
 */
export async function createRotatedImageUrl(
  imageSrc: string,
  rotationDeg: number
): Promise<string> {
  const normalized = ((rotationDeg % 360) + 360) % 360;
  if (normalized === 0) return imageSrc;

  const image = await loadImage(imageSrc);
  const swap = normalized === 90 || normalized === 270;
  const w = swap ? image.naturalHeight : image.naturalWidth;
  const h = swap ? image.naturalWidth : image.naturalHeight;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  ctx.translate(w / 2, h / 2);
  ctx.rotate((normalized * Math.PI) / 180);
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to rotate image'))),
      'image/png'
    );
  });
  return URL.createObjectURL(blob);
}

/**
 * Instant 1-tap 90-degree rotation on a File directly from the card (no modal needed).
 */
export async function rotateImageFile90(
  file: File
): Promise<{ file: File; previewUrl: string }> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(srcUrl);
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalHeight;
    canvas.height = image.naturalWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

    const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob: Blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to rotate file'))),
        mime,
        0.92
      );
    });
    const nextFile = new File([blob], file.name, { type: mime });
    return { file: nextFile, previewUrl: URL.createObjectURL(blob) };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

/**
 * Smart 1-click border detector: samples outer edge pixels and returns a tight PercentCrop
 * around the document/content when uniform margins or desk backgrounds are detected.
 */
export async function detectDocumentBoundsPercent(imageSrc: string): Promise<PercentCrop> {
  const image = await loadImage(imageSrc);
  const sampleMax = 240;
  const scale = Math.min(1, sampleMax / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(16, Math.round(image.naturalWidth * scale));
  const h = Math.max(16, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { unit: '%', x: 5, y: 5, width: 90, height: 90 };

  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample average edge color from the 4 corners
  const corners = [
    [1, 1],
    [w - 2, 1],
    [1, h - 2],
    [w - 2, h - 2],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= corners.length;
  bgG /= corners.length;
  bgB /= corners.length;

  const diffThreshold = 26;
  const isContent = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    const dr = Math.abs(data[idx] - bgR);
    const dg = Math.abs(data[idx + 1] - bgG);
    const db = Math.abs(data[idx + 2] - bgB);
    return dr + dg + db > diffThreshold * 2;
  };

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isContent(x, y)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback if image has no clear uniform margin
  if (maxX <= minX || maxY <= minY || (maxX - minX) < w * 0.15 || (maxY - minY) < h * 0.15) {
    return { unit: '%', x: 5, y: 5, width: 90, height: 90 };
  }

  // Add tiny 1.5% breathing room around detected edges
  const padX = Math.max(1, Math.round(w * 0.015));
  const padY = Math.max(1, Math.round(h * 0.015));
  const x0 = Math.max(0, minX - padX);
  const y0 = Math.max(0, minY - padY);
  const x1 = Math.min(w, maxX + padX);
  const y1 = Math.min(h, maxY + padY);

  return {
    unit: '%',
    x: Number(((x0 / w) * 100).toFixed(2)),
    y: Number(((y0 / h) * 100).toFixed(2)),
    width: Number((((x1 - x0) / w) * 100).toFixed(2)),
    height: Number((((y1 - y0) / h) * 100).toFixed(2)),
  };
}

/**
 * 1-click batch automation: detects document borders and exports a crisp scan-enhanced File.
 */
export async function autoCleanImageFile(
  file: File
): Promise<{ file: File; previewUrl: string }> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const bounds = await detectDocumentBoundsPercent(srcUrl);
    const img = await loadImage(srcUrl);
    return await exportCroppedImage({
      imageSrc: srcUrl,
      crop: bounds,
      displayedWidth: img.naturalWidth,
      displayedHeight: img.naturalHeight,
      enhanceScan: true,
      fileName: file.name,
      mimeType: 'image/jpeg',
    });
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

/**
 * Exports the cropped (and optionally scan-enhanced) region from an already-upright imageSrc.
 */
export async function exportCroppedImage(params: {
  imageSrc: string;
  crop: Crop | PixelCrop;
  displayedWidth: number;
  displayedHeight: number;
  enhanceScan: boolean;
  fileName: string;
  mimeType?: string;
}): Promise<{ file: File; previewUrl: string }> {
  const {
    imageSrc,
    crop,
    displayedWidth,
    displayedHeight,
    enhanceScan,
    fileName,
    mimeType = 'image/jpeg',
  } = params;

  const image = await loadImage(imageSrc);
  const natW = image.naturalWidth;
  const natH = image.naturalHeight;

  let cropX: number;
  let cropY: number;
  let cropW: number;
  let cropH: number;

  if (crop.unit === '%') {
    cropX = Math.round((crop.x / 100) * natW);
    cropY = Math.round((crop.y / 100) * natH);
    cropW = Math.round((crop.width / 100) * natW);
    cropH = Math.round((crop.height / 100) * natH);
  } else {
    const safeDispW = Math.max(1, displayedWidth);
    const safeDispH = Math.max(1, displayedHeight);
    const scaleX = natW / safeDispW;
    const scaleY = natH / safeDispH;
    cropX = Math.round(crop.x * scaleX);
    cropY = Math.round(crop.y * scaleY);
    cropW = Math.round(crop.width * scaleX);
    cropH = Math.round(crop.height * scaleY);
  }

  cropX = Math.max(0, Math.min(cropX, natW - 1));
  cropY = Math.max(0, Math.min(cropY, natH - 1));
  cropW = Math.max(1, Math.min(cropW, natW - cropX));
  cropH = Math.max(1, Math.min(cropH, natH - cropY));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Output canvas context unavailable');

  oCtx.fillStyle = '#ffffff';
  oCtx.fillRect(0, 0, cropW, cropH);

  if (enhanceScan) {
    oCtx.filter = 'contrast(1.22) brightness(1.05) saturate(0.85)';
  }
  oCtx.drawImage(image, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  const targetMime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob: Blob = await new Promise((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export cropped image'))),
      targetMime,
      0.92
    );
  });

  const ext = targetMime === 'image/png' ? '.png' : '.jpg';
  const cleanBase = fileName.replace(/\.[^/.]+$/, '');
  const finalName = `${cleanBase}_cropped${ext}`;
  const file = new File([blob], finalName, { type: targetMime });
  const previewUrl = URL.createObjectURL(blob);

  return { file, previewUrl };
}
