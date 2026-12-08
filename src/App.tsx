import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudUpload,
  Crop,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Globe,
  HardDrive,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { CropModal } from './components/CropModal';
import { DriveSetupModal } from './components/DriveSetupModal';
import type { CreatedFolderResult, DriveConfig, FileKind, Lang, StagedItem } from './types';
import {
  createDriveFolder,
  requestGoogleAccessToken,
  uploadFileToDrive,
} from './utils/driveService';
import { COPY } from './utils/i18n';
import { mergeImagesToPdf, renderPdfPageToDataUrl } from './utils/pdfHelper';

const CONFIG_STORAGE_KEY = 'snapdrive_config_v1';
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycby4AtQBSrWMAWCwhyR2YY-bmS8758JvcB1CJkugIrb1sg_S--WzlqVC2SiXmdNwX8Pl/exec';

function defaultFolderName(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mmm = now.toLocaleString('en-US', { month: 'short' });
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Documents ${dd}-${mmm} ${hh}-${mm}`;
}

function detectFileKind(file: File): FileKind {
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
    return 'image';
  }
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return 'pdf';
  }
  return 'doc';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadSavedConfig(): DriveConfig {
  const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
  const envScriptUrl = import.meta.env.VITE_APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL;
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DriveConfig>;
      return {
        mode: parsed.mode || (envClientId ? 'oauth' : 'apps_script'),
        appsScriptUrl: parsed.appsScriptUrl?.trim() ? parsed.appsScriptUrl : envScriptUrl,
        googleClientId: parsed.googleClientId?.trim() ? parsed.googleClientId : envClientId,
        parentFolderId: parsed.parentFolderId ?? '',
      };
    }
  } catch {
    // ignore corrupted local storage
  }
  return {
    mode: envClientId ? 'oauth' : 'apps_script',
    appsScriptUrl: envScriptUrl,
    googleClientId: envClientId,
    parentFolderId: '',
  };
}

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const t = COPY[lang];

  const [config, setConfig] = useState<DriveConfig>(loadSavedConfig);
  const [setupOpen, setSetupOpen] = useState(false);

  const [items, setItems] = useState<StagedItem[]>([]);
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [folderName, setFolderName] = useState<string>(defaultFolderName);
  const [mergeImages, setMergeImages] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [createdFolder, setCreatedFolder] = useState<CreatedFolderResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const tokenRef = useRef<string | null>(null);

  const isDriveConfigured =
    config.mode === 'apps_script'
      ? config.appsScriptUrl.trim().length > 10
      : config.googleClientId.trim().length > 10;

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    setGlobalError(null);
    setCreatedFolder(null);

    const newItems: StagedItem[] = incoming.map((file) => {
      const kind = detectFileKind(file);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        originalFile: file,
        name: file.name,
        kind,
        previewUrl: kind === 'image' ? URL.createObjectURL(file) : null,
        cropped: false,
        uploadStatus: 'idle',
        uploadProgress: 0,
      };
    });

    setItems((prev) => [...prev, ...newItems]);

    // Generate Page-1 thumbnails asynchronously for PDFs
    for (const item of newItems) {
      if (item.kind === 'pdf') {
        renderPdfPageToDataUrl(item.originalFile, 1, 1.1)
          .then((res) => {
            setItems((prev) =>
              prev.map((it) =>
                it.id === item.id
                  ? { ...it, previewUrl: res.dataUrl, pdfPageCount: res.pageCount }
                  : it
              )
            );
          })
          .catch(() => {
            // Safe fallback: PDF icon displays if preview rendering fails
          });
      }
    }
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleApplyCrop = (itemId: string, croppedFile: File, previewUrl: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (it.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(it.previewUrl);
        }
        return {
          ...it,
          file: croppedFile,
          name: croppedFile.name,
          kind: 'image',
          previewUrl,
          cropped: true,
          uploadStatus: 'idle',
          uploadProgress: 0,
        };
      })
    );
  };

  const handleResetCrop = (itemId: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        if (it.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(it.previewUrl);
        }
        const origKind = detectFileKind(it.originalFile);
        const restoredPreview =
          origKind === 'image' ? URL.createObjectURL(it.originalFile) : null;
        if (origKind === 'pdf') {
          renderPdfPageToDataUrl(it.originalFile, 1, 1.1)
            .then((res) => {
              setItems((curr) =>
                curr.map((c) =>
                  c.id === itemId ? { ...c, previewUrl: res.dataUrl, pdfPageCount: res.pageCount } : c
                )
              );
            })
            .catch(() => {});
        }
        return {
          ...it,
          file: it.originalFile,
          name: it.originalFile.name,
          kind: origKind,
          previewUrl: restoredPreview,
          cropped: false,
          uploadStatus: 'idle',
          uploadProgress: 0,
        };
      })
    );
  };

  const handleRemoveItem = (itemId: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === itemId);
      if (target?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((i) => i.id !== itemId);
    });
  };

  const handleClearAll = () => {
    for (const it of items) {
      if (it.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(it.previewUrl);
      }
    }
    setItems([]);
    setCreatedFolder(null);
    setGlobalError(null);
    setFolderName(defaultFolderName());
  };

  const handleDownloadLocal = () => {
    const targets = items.filter((i) => i.cropped);
    const list = targets.length > 0 ? targets : items;
    for (const it of list) {
      const url = URL.createObjectURL(it.file);
      const a = document.createElement('a');
      a.href = url;
      a.download = it.name || it.file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const handleSaveAllToDrive = async () => {
    if (items.length === 0) return;

    if (!isDriveConfigured) {
      setSetupOpen(true);
      return;
    }

    setGlobalError(null);
    setIsUploading(true);

    try {
      let token = tokenRef.current || undefined;
      if (config.mode === 'oauth') {
        token = await requestGoogleAccessToken(config.googleClientId);
        tokenRef.current = token;
      }

      const cleanFolderName = folderName.trim() || defaultFolderName();
      const folder = await createDriveFolder(config, cleanFolderName, token);

      // Prepare upload queue (either individual files or merged images PDF + other docs)
      const imageItems = items.filter((it) => it.kind === 'image');
      const nonImageItems = items.filter((it) => it.kind !== 'image');

      if (mergeImages && imageItems.length > 0) {
        setItems((prev) =>
          prev.map((it) =>
            it.kind === 'image' ? { ...it, uploadStatus: 'uploading', uploadProgress: 35 } : it
          )
        );
        const mergedPdf = await mergeImagesToPdf(
          imageItems.map((i) => i.file),
          `${cleanFolderName}.pdf`
        );
        const res = await uploadFileToDrive({
          config,
          folderId: folder.folderId,
          file: mergedPdf,
          fileName: mergedPdf.name,
          accessToken: token,
          onProgress: (pct) => {
            setItems((prev) =>
              prev.map((it) =>
                it.kind === 'image' ? { ...it, uploadProgress: pct } : it
              )
            );
          },
        });
        setItems((prev) =>
          prev.map((it) =>
            it.kind === 'image'
              ? {
                  ...it,
                  uploadStatus: 'done',
                  uploadProgress: 100,
                  driveFileId: res.fileId,
                  driveWebLink: res.fileUrl,
                }
              : it
          )
        );
      }

      const singleQueue = mergeImages ? nonImageItems : items;
      for (const item of singleQueue) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, uploadStatus: 'uploading', uploadProgress: 5 } : it
          )
        );
        try {
          const uploaded = await uploadFileToDrive({
            config,
            folderId: folder.folderId,
            file: item.file,
            fileName: item.name.trim() || item.file.name,
            accessToken: token,
            onProgress: (pct) => {
              setItems((prev) =>
                prev.map((it) =>
                  it.id === item.id ? { ...it, uploadProgress: pct } : it
                )
              );
            },
          });
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    uploadStatus: 'done',
                    uploadProgress: 100,
                    driveFileId: uploaded.fileId,
                    driveWebLink: uploaded.fileUrl,
                  }
                : it
            )
          );
        } catch (fileErr) {
          const msg = fileErr instanceof Error ? fileErr.message : 'Upload failed';
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id ? { ...it, uploadStatus: 'error', errorMessage: msg } : it
            )
          );
        }
      }

      setCreatedFolder(folder);
    } catch (err) {
      tokenRef.current = null;
      setGlobalError(err instanceof Error ? err.message : 'Failed to save files to Google Drive.');
    } finally {
      setIsUploading(false);
    }
  };

  const cropTarget = items.find((i) => i.id === cropTargetId) || null;
  const imageCount = items.filter((i) => i.kind === 'image').length;

  return (
    <div className="min-h-dvh bg-[#f5f7fb] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="container-fluid flex min-h-[64px] flex-wrap items-center justify-between gap-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white shadow-sm">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                SnapDrive
              </span>
              <span className="hidden text-xs text-slate-500 sm:block">{t.brandSubtitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5 text-teal-600" />
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition sm:text-sm ${
                isDriveConfigured
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-500 text-white shadow-sm hover:bg-amber-600'
              }`}
            >
              {isDriveConfigured ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t.driveConnected}</span>
                  <Settings className="h-3.5 w-3.5 opacity-70" />
                </>
              ) : (
                <>
                  <CloudUpload className="h-4 w-4" />
                  <span>{t.connectDrive}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="container-fluid py-5 sm:py-8">
        {/* Hero + 3-Step Pills */}
        <section className="mb-6 text-center sm:mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700 ring-1 ring-teal-200">
              {t.step1Badge}
            </span>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200">
              {t.step2Badge}
            </span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
              {t.step3Badge}
            </span>
          </div>
          <h1 className="title-hero mx-auto max-w-3xl font-extrabold tracking-tight text-slate-900">
            {t.heroTitle}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {t.heroDesc}
          </p>
        </section>

        {/* Drive Not Connected Soft Banner */}
        {!isDriveConfigured && (
          <div className="mb-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
            <p className="text-xs font-medium text-amber-950 sm:text-sm">{t.setupNeededHint}</p>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="min-h-[40px] shrink-0 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-amber-700 sm:text-sm"
            >
              {t.setupNow}
            </button>
          </div>
        )}

        {/* Hidden Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="*/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Dropzone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-3xl border-2 border-dashed p-6 text-center transition sm:p-10 ${
            isDragging
              ? 'border-teal-500 bg-teal-50/80 shadow-inner'
              : 'border-slate-300 bg-white shadow-sm hover:border-teal-400'
          }`}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
            <UploadCloud className="h-7 w-7" />
          </div>
          <h2 className="mt-3 text-base font-bold text-slate-900 sm:text-lg">{t.dropTitle}</h2>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">{t.dropSub}</p>

          <div className="mt-5 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 active:scale-[0.98] sm:w-auto"
            >
              <Plus className="h-5 w-5" />
              {t.pickFiles}
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] sm:w-auto"
            >
              <Camera className="h-4 w-4 text-teal-600" />
              {t.takePhoto}
            </button>
          </div>
        </section>

        {/* Global Error */}
        {globalError && (
          <div className="mt-5 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{globalError}</span>
            <button type="button" onClick={() => setGlobalError(null)} className="shrink-0">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Success Banner */}
        {createdFolder && (
          <section className="mt-6 rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
                <div>
                  <h3 className="text-base font-extrabold text-emerald-950 sm:text-lg">
                    {t.successTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-emerald-800 sm:text-sm">
                    {t.successDesc} ({createdFolder.folderName})
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <a
                  href={createdFolder.folderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  {t.openDriveFolder}
                  <ExternalLink className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="min-h-[44px] rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                >
                  {t.uploadMoreBtn}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Staged Files Section */}
        {items.length === 0 ? (
          <p className="mt-8 text-center text-xs text-slate-400 sm:text-sm">{t.emptyHint}</p>
        ) : (
          <section className="mt-7 space-y-5">
            {/* Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="title-section font-bold text-slate-900">
                  {t.stagedTitle} ({items.length})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4 text-teal-600" />
                  {t.addMore}
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleClearAll}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {t.clearAll}
                </button>
              </div>
            </div>

            {/* Cards Grid */}
            <div className="grid-auto-cards">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  {/* Thumbnail Area */}
                  <div className="relative flex h-44 items-center justify-center overflow-hidden bg-slate-100">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="h-full w-full object-contain p-1.5"
                      />
                    ) : item.kind === 'pdf' ? (
                      <div className="flex flex-col items-center gap-1.5 text-rose-600">
                        <FileText className="h-12 w-12" />
                        <span className="text-xs font-bold">PDF Document</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-indigo-600">
                        <FileSpreadsheet className="h-12 w-12" />
                        <span className="text-xs font-bold uppercase">
                          {item.name.split('.').pop() || 'FILE'}
                        </span>
                      </div>
                    )}

                    {/* Top Badges */}
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      {item.cropped && (
                        <span className="rounded-md bg-teal-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                          ✓ {t.croppedBadge}
                        </span>
                      )}
                      {item.kind === 'pdf' && (
                        <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-sm">
                          PDF{item.pdfPageCount ? ` • ${item.pdfPageCount}p` : ''}
                        </span>
                      )}
                    </div>

                    {/* Remove Button */}
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => handleRemoveItem(item.id)}
                      className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/90 text-slate-600 shadow-sm backdrop-blur transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <input
                        type="text"
                        value={item.name}
                        disabled={isUploading}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it) =>
                              it.id === item.id ? { ...it, name: e.target.value } : it
                            )
                          )
                        }
                        className="w-full truncate rounded-lg border border-transparent bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-teal-500 focus:bg-white sm:text-sm"
                      />
                      <p className="mt-1 px-2 text-[11px] text-slate-500">
                        {formatBytes(item.file.size)}
                      </p>
                    </div>

                    {/* Progress or Action Buttons */}
                    {item.uploadStatus === 'uploading' && (
                      <div className="space-y-1">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-teal-600 transition-all duration-200"
                            style={{ width: `${item.uploadProgress}%` }}
                          />
                        </div>
                        <p className="text-right text-[11px] font-semibold text-teal-700">
                          {item.uploadProgress}%
                        </p>
                      </div>
                    )}

                    {item.uploadStatus === 'done' && (
                      <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4" /> Saved
                        </span>
                        {item.driveWebLink && (
                          <a
                            href={item.driveWebLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 underline"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {item.uploadStatus === 'error' && (
                      <p className="rounded-lg bg-rose-50 p-2 text-[11px] font-semibold text-rose-700">
                        {item.errorMessage}
                      </p>
                    )}

                    {/* Crop & Reset Controls */}
                    <div className="flex items-center gap-2">
                      {(item.kind === 'image' || item.kind === 'pdf') && (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => setCropTargetId(item.id)}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Crop className="h-3.5 w-3.5" />
                          {item.kind === 'pdf' ? t.cropPdfBtn : t.cropBtn}
                        </button>
                      )}

                      {item.cropped && (
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => handleResetCrop(item.id)}
                          title={t.resetBtn}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {t.resetBtn}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Bottom 1-Click Save Bar */}
            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-md sm:p-6">
              <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 sm:text-sm">
                      <FolderPlus className="h-4 w-4 text-teal-600" />
                      {t.folderLabel}
                    </label>
                    <input
                      type="text"
                      value={folderName}
                      disabled={isUploading}
                      onChange={(e) => setFolderName(e.target.value)}
                      placeholder={t.folderPlaceholder}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  {imageCount > 1 && (
                    <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 sm:text-sm">
                      <input
                        type="checkbox"
                        checked={mergeImages}
                        onChange={(e) => setMergeImages(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span>{t.mergePdfLabel}</span>
                    </label>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={handleDownloadLocal}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                  >
                    <Download className="h-4 w-4" />
                    {t.downloadLocalBtn}
                  </button>

                  <button
                    type="button"
                    disabled={isUploading || items.length === 0}
                    onClick={handleSaveAllToDrive}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-6 text-sm font-extrabold text-white shadow-md transition hover:from-teal-700 hover:to-emerald-700 active:scale-[0.98] disabled:opacity-60"
                  >
                    <CloudUpload className="h-5 w-5" />
                    {isUploading
                      ? t.savingBtn
                      : `${t.saveAllBtn} (${items.length})`}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Modals */}
      <CropModal
        key={cropTargetId ?? 'closed'}
        item={cropTarget}
        lang={lang}
        onClose={() => setCropTargetId(null)}
        onApply={handleApplyCrop}
      />

      <DriveSetupModal
        open={setupOpen}
        config={config}
        lang={lang}
        onClose={() => setSetupOpen(false)}
        onSave={setConfig}
      />
    </div>
  );
}
