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
 * Smart 1-click outer border detector: scans inward from the 4 edges to trim genuine
 * desk/table/colored margins while never collapsing white document paper into middle text.
 */
export async function detectDocumentBoundsPercent(imageSrc: string): Promise<PercentCrop> {
  const safeFull: PercentCrop = { unit: '%', x: 1.5, y: 1.5, width: 97, height: 97 };
  const image = await loadImage(imageSrc);
  const sampleMax = 240;
  const scale = Math.min(1, sampleMax / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(20, Math.round(image.naturalWidth * scale));
  const h = Math.max(20, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return safeFull;

  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Sample 4 corners to see if there is a uniform outer desk/margin
  const corners = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3],
  ];
  const cornerColors = corners.map(([cx, cy]) => {
    const idx = (cy * w + cx) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  });

  const bgR = cornerColors.reduce((s, c) => s + c[0], 0) / 4;
  const bgG = cornerColors.reduce((s, c) => s + c[1], 0) / 4;
  const bgB = cornerColors.reduce((s, c) => s + c[2], 0) / 4;

  // If corners don't match each other, there is no uniform outer border
  const maxCornerSpread = Math.max(
    ...cornerColors.map(
      ([r, g, b]) => Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB)
    )
  );
  if (maxCornerSpread > 75) return safeFull;

  // Do NOT treat pure white paper edges as empty background (prevents shrinking to middle text!)
  const avgBrightness = (bgR + bgG + bgB) / 3;
  if (avgBrightness > 238) return safeFull;

  const pixelDiffersFromBg = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    return (
      Math.abs(data[idx] - bgR) +
      Math.abs(data[idx + 1] - bgG) +
      Math.abs(data[idx + 2] - bgB) >
      45
    );
  };

  // Scan inward from each edge until a row/col has >8% document pixels
  const rowHasDoc = (y: number) => {
    let count = 0;
    for (let x = 0; x < w; x++) if (pixelDiffersFromBg(x, y)) count++;
    return count > w * 0.08;
  };
  const colHasDoc = (x: number) => {
    let count = 0;
    for (let y = 0; y < h; y++) if (pixelDiffersFromBg(x, y)) count++;
    return count > h * 0.08;
  };

  let top = 0;
  while (top < h - 1 && !rowHasDoc(top)) top++;
  let bottom = h - 1;
  while (bottom > top && !rowHasDoc(bottom)) bottom--;
  let left = 0;
  while (left < w - 1 && !colHasDoc(left)) left++;
  let right = w - 1;
  while (right > left && !colHasDoc(right)) right--;

  const boxW = right - left;
  const boxH = bottom - top;

  // Never collapse below 40% of image dimensions
  if (boxW < w * 0.4 || boxH < h * 0.4) return safeFull;

  // Slight outward 1% margin so edges are never clipped
  const padX = Math.max(1, Math.round(w * 0.01));
  const padY = Math.max(1, Math.round(h * 0.01));
  const x0 = Math.max(0, left - padX);
  const y0 = Math.max(0, top - padY);
  const x1 = Math.min(w, right + padX);
  const y1 = Math.min(h, bottom + padY);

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
