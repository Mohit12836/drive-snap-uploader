import { useEffect, useRef, useState } from 'react';
import ReactCrop, { type Crop, type PixelCrop, centerCrop, makeAspectCrop } from 'react-image-crop';
import { Check, ChevronLeft, ChevronRight, RotateCw, Sparkles, X } from 'lucide-react';
import type { Lang, StagedItem } from '../types';
import { COPY } from '../utils/i18n';
import { exportCroppedImage } from '../utils/cropHelper';
import { renderPdfPageToDataUrl } from '../utils/pdfHelper';

interface CropModalProps {
  item: StagedItem | null;
  lang: Lang;
  onClose: () => void;
  onApply: (itemId: string, croppedFile: File, previewUrl: string) => void;
}

const ASPECT_OPTIONS = [
  { key: 'free', value: undefined },
  { key: 'a4', value: 210 / 297 },
  { key: 'card', value: 85.6 / 54 },
  { key: 'square', value: 1 },
] as const;

function defaultCenteredCrop(width: number, height: number, aspect?: number): Crop {
  if (!aspect) {
    return {
      unit: '%',
      x: 8,
      y: 8,
      width: 84,
      height: 84,
    };
  }
  return centerCrop(
    makeAspectCrop({ unit: '%', width: 84 }, aspect, width, height),
    width,
    height
  );
}

export function CropModal({ item, lang, onClose, onApply }: CropModalProps) {
  const t = COPY[lang];
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfPageCount, setPdfPageCount] = useState(1);
  const [loadingPage, setLoadingPage] = useState(() => item?.kind === 'pdf');

  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [aspectKey, setAspectKey] = useState<'free' | 'a4' | 'card' | 'square'>('free');
  const [rotation, setRotation] = useState(0);
  const [enhanceScan, setEnhanceScan] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeAspect = ASPECT_OPTIONS.find((a) => a.key === aspectKey)?.value;

  useEffect(() => {
    if (!item) return;

    if (item.kind === 'image') {
      const url = URL.createObjectURL(item.originalFile);
      const id = requestAnimationFrame(() => setSourceUrl(url));
      return () => {
        cancelAnimationFrame(id);
        URL.revokeObjectURL(url);
      };
    }

    if (item.kind === 'pdf') {
      let cancelled = false;
      renderPdfPageToDataUrl(item.originalFile, 1, 2.0)
        .then((res) => {
          if (cancelled) return;
          setSourceUrl(res.dataUrl);
          setPdfPageCount(res.pageCount);
        })
        .finally(() => {
          if (!cancelled) setLoadingPage(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [item]);

  const handleChangePdfPage = async (nextPage: number) => {
    if (!item || item.kind !== 'pdf') return;
    setLoadingPage(true);
    try {
      const res = await renderPdfPageToDataUrl(item.originalFile, nextPage, 2.0);
      setPdfPage(nextPage);
      setSourceUrl(res.dataUrl);
    } finally {
      setLoadingPage(false);
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const initial = defaultCenteredCrop(width, height, activeAspect);
    setCrop(initial);
    setCompletedCrop({
      unit: 'px',
      x: (initial.x / 100) * width,
      y: (initial.y / 100) * height,
      width: (initial.width / 100) * width,
      height: (initial.height / 100) * height,
    });
  };

  const handleSelectAspect = (key: 'free' | 'a4' | 'card' | 'square') => {
    setAspectKey(key);
    if (!imgRef.current) return;
    const { width, height } = imgRef.current;
    const nextAspect = ASPECT_OPTIONS.find((a) => a.key === key)?.value;
    const nextCrop = defaultCenteredCrop(width, height, nextAspect);
    setCrop(nextCrop);
    setCompletedCrop({
      unit: 'px',
      x: (nextCrop.x / 100) * width,
      y: (nextCrop.y / 100) * height,
      width: (nextCrop.width / 100) * width,
      height: (nextCrop.height / 100) * height,
    });
  };

  const handleApply = async () => {
    if (!item || !sourceUrl || !imgRef.current || !completedCrop) return;
    setSaving(true);
    try {
      const { width, height } = imgRef.current;
      const out = await exportCroppedImage({
        imageSrc: sourceUrl,
        crop: completedCrop,
        displayedWidth: width,
        displayedHeight: height,
        rotationDeg: rotation,
        enhanceScan,
        fileName: item.kind === 'pdf' ? `${item.name}_page${pdfPage}` : item.name,
        mimeType: item.kind === 'pdf' ? 'image/png' : 'image/jpeg',
      });
      onApply(item.id, out.file, out.previewUrl);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">
              {t.cropModalTitle}
            </h2>
            <p className="truncate text-xs text-slate-500">{item.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100"
            aria-label={t.cancel}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['free', t.aspectFree],
                ['a4', t.aspectA4],
                ['card', t.aspectCard],
                ['square', t.aspectSquare],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectAspect(key)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                  aspectKey === key
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 sm:text-sm"
            >
              <RotateCw className="h-4 w-4" />
              {t.rotate90}
            </button>

            <button
              type="button"
              onClick={() => setEnhanceScan((v) => !v)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
                enhanceScan
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {t.enhanceDoc}
            </button>
          </div>
        </div>

        {/* Crop Canvas Area */}
        <div className="relative flex min-h-[280px] flex-1 items-center justify-center overflow-auto bg-slate-900 p-3 sm:p-6">
          {loadingPage || !sourceUrl ? (
            <div className="text-sm font-medium text-slate-300">Loading preview...</div>
          ) : (
            <div
              className="flex items-center justify-center"
              style={{
                filter: enhanceScan ? 'contrast(1.22) brightness(1.05) saturate(0.85)' : undefined,
              }}
            >
              <ReactCrop
                crop={crop}
                onChange={(c) => setCrop(c)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={activeAspect}
                minWidth={24}
                minHeight={24}
              >
                <img
                  ref={imgRef}
                  src={sourceUrl}
                  alt={item.name}
                  onLoad={handleImageLoad}
                  style={{
                    maxHeight: '56dvh',
                    width: 'auto',
                    transform: `rotate(${rotation}deg)`,
                    transition: 'transform 180ms ease',
                  }}
                />
              </ReactCrop>
            </div>
          )}
        </div>

        {/* PDF Page Switcher if PDF */}
        {item.kind === 'pdf' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <span>{t.pdfCropNote}</span>
            {pdfPageCount > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pdfPage <= 1 || loadingPage}
                  onClick={() => handleChangePdfPage(pdfPage - 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white ring-1 ring-amber-200 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-semibold">
                  {t.pageLabel} {pdfPage} / {pdfPageCount}
                </span>
                <button
                  type="button"
                  disabled={pdfPage >= pdfPageCount || loadingPage}
                  onClick={() => handleChangePdfPage(pdfPage + 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white ring-1 ring-amber-200 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={saving || loadingPage}
            onClick={handleApply}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
          >
            <Check className="h-4 w-4" />
            {saving ? '...' : t.applyCrop}
          </button>
        </div>
      </div>
    </div>
  );
}
