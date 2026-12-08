import type { PixelCrop } from 'react-image-crop';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Produces a rotated + cropped (and optionally contrast-enhanced) File from an image source.
 */
export async function exportCroppedImage(params: {
  imageSrc: string;
  crop: PixelCrop;
  displayedWidth: number;
  displayedHeight: number;
  rotationDeg: number;
  enhanceScan: boolean;
  fileName: string;
  mimeType?: string;
}): Promise<{ file: File; previewUrl: string }> {
  const {
    imageSrc,
    crop,
    displayedWidth,
    displayedHeight,
    rotationDeg,
    enhanceScan,
    fileName,
    mimeType = 'image/jpeg',
  } = params;

  const image = await loadImage(imageSrc);

  // First render the rotated full image onto an offscreen canvas
  const rad = (rotationDeg * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const rotW = Math.round(image.naturalWidth * cos + image.naturalHeight * sin);
  const rotH = Math.round(image.naturalWidth * sin + image.naturalHeight * cos);

  const rotatedCanvas = document.createElement('canvas');
  rotatedCanvas.width = rotW;
  rotatedCanvas.height = rotH;
  const rCtx = rotatedCanvas.getContext('2d');
  if (!rCtx) throw new Error('Canvas context unavailable');

  rCtx.translate(rotW / 2, rotH / 2);
  rCtx.rotate(rad);
  if (enhanceScan) {
    rCtx.filter = 'contrast(1.22) brightness(1.05) saturate(0.85)';
  }
  rCtx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

  // Scale crop coordinates from displayed dimensions to rotated natural dimensions
  const scaleX = rotW / displayedWidth;
  const scaleY = rotH / displayedHeight;

  const cropX = Math.max(0, Math.round(crop.x * scaleX));
  const cropY = Math.max(0, Math.round(crop.y * scaleY));
  const cropW = Math.max(1, Math.round(crop.width * scaleX));
  const cropH = Math.max(1, Math.round(crop.height * scaleY));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Output canvas context unavailable');

  oCtx.fillStyle = '#ffffff';
  oCtx.fillRect(0, 0, cropW, cropH);
  oCtx.drawImage(rotatedCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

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
