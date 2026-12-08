import type { Crop, PixelCrop } from 'react-image-crop';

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

  // Clamp strictly inside natural image bounds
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
