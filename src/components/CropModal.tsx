import { useEffect, useRef, useState } from 'react';
import ReactCrop, { type Crop, type PercentCrop, centerCrop, makeAspectCrop } from 'react-image-crop';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  RotateCw,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import type { Lang, StagedItem } from '../types';
import { COPY } from '../utils/i18n';
import {
  createRotatedImageUrl,
  detectDocumentBoundsPercent,
  exportCroppedImage,
} from '../utils/cropHelper';
import { renderPdfPageToDataUrl } from '../utils/pdfHelper';

interface CropModalProps {
  item: StagedItem | null;
  lang: Lang;
  positionLabel?: string;
  hasNext?: boolean;
  onClose: () => void;
  onApply: (itemId: string, croppedFile: File, previewUrl: string, goNext?: boolean) => void;
  onAddCroppedPage: (croppedFile: File, previewUrl: string) => void;
  onNextFile: () => void;
}

const ASPECT_OPTIONS = [
  { key: 'free', value: undefined },
  { key: 'a4', value: 210 / 297 },
  { key: 'card', value: 85.6 / 54 },
] as const;

function defaultCenteredCrop(width: number, height: number, aspect?: number): PercentCrop {
  if (!aspect || width <= 0 || height <= 0) {
    return {
      unit: '%',
      x: 1.5,
      y: 1.5,
      width: 97,
      height: 97,
    };
  }

  const imageAspect = width / height;
  const seed =
    imageAspect > aspect
      ? { unit: '%' as const, height: 92 }
      : { unit: '%' as const, width: 92 };

  return centerCrop(makeAspectCrop(seed, aspect, width, height), width, height);
}

export function CropModal({
  item,
  lang,
  positionLabel,
  hasNext = false,
  onClose,
  onApply,
  onAddCroppedPage,
  onNextFile,
}: CropModalProps) {
  const t = COPY[lang];
  const isHi = lang === 'hi';
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [displayUrl, setDisplayUrl] = useState<string | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfPageCount, setPdfPageCount] = useState(1);
  const [loadingPage, setLoadingPage] = useState(() => item?.kind === 'pdf');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [crop, setCrop] = useState<Crop>();
  const [percentCrop, setPercentCrop] = useState<PercentCrop>();
  const [aspectKey, setAspectKey] = useState<'free' | 'a4' | 'card'>('free');
  const [rotation, setRotation] = useState(0);
  const [enhanceScan, setEnhanceScan] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedPagesCount, setSavedPagesCount] = useState(0);

  const activeAspect = ASPECT_OPTIONS.find((a) => a.key === aspectKey)?.value;
  const isMultiPagePdf = item?.kind === 'pdf' && pdfPageCount > 1;
  const hasNextPdfPage = isMultiPagePdf && pdfPage < pdfPageCount;

  useEffect(() => {
    if (!item) return;

    if (item.kind === 'image') {
      const url = URL.createObjectURL(item.file);
      const id = requestAnimationFrame(() => {
        setBaseUrl(url);
        setErrorMsg(null);
      });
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
          setBaseUrl(res.dataUrl);
          setPdfPageCount(res.pageCount);
          setErrorMsg(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setErrorMsg(err instanceof Error ? err.message : 'Failed to render PDF page.');
        })
        .finally(() => {
          if (!cancelled) setLoadingPage(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [item]);

  useEffect(() => {
    if (!baseUrl) return;
    if (rotation % 360 === 0) {
      const id = requestAnimationFrame(() => setDisplayUrl(baseUrl));
      return () => cancelAnimationFrame(id);
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;
    createRotatedImageUrl(baseUrl, rotation)
      .then((rotated) => {
        if (cancelled) {
          if (rotated !== baseUrl && rotated.startsWith('blob:')) URL.revokeObjectURL(rotated);
          return;
        }
        createdBlobUrl = rotated !== baseUrl ? rotated : null;
        setDisplayUrl(rotated);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Rotation failed.');
        }
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl && createdBlobUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [baseUrl, rotation]);

  const handleChangePdfPage = async (nextPage: number) => {
    if (!item || item.kind !== 'pdf') return;
    setLoadingPage(true);
    setErrorMsg(null);
    try {
      const res = await renderPdfPageToDataUrl(item.originalFile, nextPage, 2.0);
      setPdfPage(nextPage);
      setRotation(0);
      setBaseUrl(res.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load PDF page.');
    } finally {
      setLoadingPage(false);
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const initial = defaultCenteredCrop(width, height, activeAspect);
    setCrop(initial);
    setPercentCrop(initial);
  };

  const handleSelectAspect = (key: 'free' | 'a4' | 'card') => {
    setAspectKey(key);
    if (!imgRef.current) return;
    const { width, height } = imgRef.current;
    const nextAspect = ASPECT_OPTIONS.find((a) => a.key === key)?.value;
    const nextCrop = defaultCenteredCrop(width, height, nextAspect);
    setCrop(nextCrop);
    setPercentCrop(nextCrop);
  };

  const handleAutoTrim = async () => {
    if (!displayUrl) return;
    setAspectKey('free');
    const detected = await detectDocumentBoundsPercent(displayUrl);
    setCrop(detected);
    setPercentCrop(detected);
  };

  const handleSelectFull = () => {
    setAspectKey('free');
    const full: PercentCrop = { unit: '%', x: 0, y: 0, width: 100, height: 100 };
    setCrop(full);
    setPercentCrop(full);
  };

  const handleApply = async (goNext = false) => {
    if (!item || !displayUrl || !imgRef.current) return;
    const activeCrop =
      percentCrop && percentCrop.width > 0 && percentCrop.height > 0 ? percentCrop : crop;
    if (!activeCrop || activeCrop.width <= 0 || activeCrop.height <= 0) {
      setErrorMsg(isHi ? 'कृपया क्रॉप एरिया चुनें।' : 'Please select an area to crop.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const { width, height } = imgRef.current;
      const out = await exportCroppedImage({
        imageSrc: displayUrl,
        crop: activeCrop,
        displayedWidth: width,
        displayedHeight: height,
        enhanceScan,
        fileName: item.kind === 'pdf' ? `${item.name}_page${pdfPage}` : item.name,
        mimeType: item.kind === 'pdf' ? 'image/png' : 'image/jpeg',
      });

      if (isMultiPagePdf) {
        // Keep original multi-page PDF intact and save this page as its own cropped card!
        onAddCroppedPage(out.file, out.previewUrl);
        setSavedPagesCount((c) => c + 1);

        if (goNext && hasNextPdfPage) {
          await handleChangePdfPage(pdfPage + 1);
          return;
        }
        if (goNext && !hasNextPdfPage && hasNext) {
          onNextFile();
          return;
        }
        onClose();
        return;
      }

      onApply(item.id, out.file, out.previewUrl, goNext);
      if (!goNext) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to crop image.');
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
      <div className="flex max-h-[95dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {isMultiPagePdf ? (
              <span className="shrink-0 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-700 ring-1 ring-rose-200">
                {t.pageLabel} {pdfPage} / {pdfPageCount}
              </span>
            ) : (
              positionLabel && (
                <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-700 ring-1 ring-teal-200">
                  {positionLabel}
                </span>
              )
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {t.cropModalTitle}
              </h2>
              <p className="truncate text-xs text-slate-500">
                {item.name}
                {savedPagesCount > 0 &&
                  ` • ✓ ${savedPagesCount} ${isHi ? 'पेज सेव' : 'page(s) saved'}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100"
            aria-label={t.cancel}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Simple Light Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoTrim}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-teal-700 sm:text-sm"
            >
              <Scissors className="h-3.5 w-3.5" />
              {isHi ? 'ऑटो बॉर्डर काटें' : 'Auto Crop'}
            </button>

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-100 sm:text-sm"
            >
              <RotateCw className="h-4 w-4 text-teal-600" />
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

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['free', t.aspectFree],
                ['a4', t.aspectA4],
                ['card', t.aspectCard],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectAspect(key)}
                className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition ${
                  aspectKey === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleSelectFull}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
              title="Select 100% full image"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              {isHi ? 'पूरा 100%' : 'Full 100%'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 sm:px-6">
            {errorMsg}
          </div>
        )}

        {/* Crop Canvas Area */}
        <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-auto bg-slate-900 p-3 sm:p-5">
          {loadingPage || !displayUrl ? (
            <div className="text-sm font-medium text-slate-300">
              {errorMsg ? errorMsg : 'Loading preview...'}
            </div>
          ) : (
            <div
              className="flex items-center justify-center"
              style={{
                filter: enhanceScan ? 'contrast(1.22) brightness(1.05) saturate(0.85)' : undefined,
              }}
            >
              <ReactCrop
                crop={crop}
                onChange={(pixelC, percentC) => {
                  setCrop(pixelC);
                  setPercentCrop(percentC);
                }}
                onComplete={(_pixelC, percentC) => {
                  if (percentC.width > 0 && percentC.height > 0) {
                    setPercentCrop(percentC);
                  }
                }}
                aspect={activeAspect}
                minWidth={20}
                minHeight={20}
              >
                <img
                  ref={imgRef}
                  src={displayUrl}
                  alt={item.name}
                  onLoad={handleImageLoad}
                  className="block max-w-full select-none"
                  style={{
                    maxHeight: '55dvh',
                    width: 'auto',
                    height: 'auto',
                  }}
                />
              </ReactCrop>
            </div>
          )}
        </div>

        {/* Multi-page PDF Page Navigator */}
        {item.kind === 'pdf' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <span>
              {isMultiPagePdf
                ? isHi
                  ? 'हर पेज क्रॉप होकर अलग कार्ड में जुड़ता जाएगा (मूल PDF भी सुरक्षित रहेगा)।'
                  : 'Each cropped page is added as its own card (original PDF stays safe).'
                : t.pdfCropNote}
            </span>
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
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {savedPagesCount > 0 ? (isHi ? 'पूरा हुआ (Done)' : 'Done') : t.cancel}
            </button>
            {hasNextPdfPage && (
              <button
                type="button"
                disabled={loadingPage}
                onClick={() => handleChangePdfPage(pdfPage + 1)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {isHi ? 'पेज छोड़ें →' : 'Skip Page →'}
              </button>
            )}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={saving || loadingPage || !displayUrl}
              onClick={() => handleApply(false)}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition disabled:opacity-60 ${
                hasNextPdfPage || hasNext
                  ? 'border border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'bg-teal-600 text-white shadow-sm hover:bg-teal-700'
              }`}
            >
              <Check className="h-4 w-4" />
              {saving
                ? '...'
                : isMultiPagePdf
                  ? isHi
                    ? `पेज ${pdfPage} सेव करें`
                    : `Save Page ${pdfPage}`
                  : t.applyCrop}
            </button>

            {(hasNextPdfPage || hasNext) && (
              <button
                type="button"
                disabled={saving || loadingPage || !displayUrl}
                onClick={() => handleApply(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
              >
                {saving
                  ? '...'
                  : hasNextPdfPage
                    ? isHi
                      ? `पेज ${pdfPage} सेव → पेज ${pdfPage + 1}`
                      : `Save & Next Page (${pdfPage + 1}/${pdfPageCount})`
                    : isHi
                      ? 'सेव करके अगली फ़ाइल खोलें'
                      : 'Save & Next File'}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
