import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Camera,
  CheckCircle2,
  CloudUpload,
  Copy,
  Crop,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  Layers,
  Plus,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  User,
  Wand2,
  X,
} from 'lucide-react';
import { CropModal } from './components/CropModal';
import { DriveBrowser } from './components/DriveBrowser';
import { DriveSetupModal } from './components/DriveSetupModal';
import { PortalSetsView } from './components/PortalSetsView';
import type {
  CreatedFolderResult,
  DriveConfig,
  FileKind,
  Lang,
  OrganizationStyle,
  SavedFileRecord,
  StagedItem,
  TargetFormat,
} from './types';
import { convertAndCompressFile } from './utils/compressHelper';
import { autoCleanImageFile, rotateImageFile90 } from './utils/cropHelper';
import {
  ensureDriveFolderPath,
  logUploadToMasterSheet,
  requestGoogleAccessToken,
  uploadFileToDrive,
} from './utils/driveService';
import { COPY } from './utils/i18n';
import { mergeImagesToPdf, renderPdfPageToDataUrl, splitPdfToImageFiles } from './utils/pdfHelper';
import { generateSampleDocuments } from './utils/sampleDocs';

const CONFIG_STORAGE_KEY = 'snapdrive_config_v1';
const HISTORY_STORAGE_KEY = 'snapdrive_quick_tags_v1';
const SAVED_FILES_STORAGE_KEY = 'snapdrive_saved_history_v1';
const OLD_APPS_SCRIPT_URLS = new Set([
  'https://script.google.com/macros/s/AKfycby4AtQBSrWMAWCwhyR2YY-bmS8758JvcB1CJkugIrb1sg_S--WzlqVC2SiXmdNwX8Pl/exec',
  'https://script.google.com/macros/s/AKfycby20Zpm9DO_u4pk6f_bS9IUomSa6MHqcO3Iqs1wVRNIsFOdRO_E1r1Dnpet1jL6yQb5/exec',
]);
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxJAH4AKeAjsPW4fZEai8iOIrYOWPZWSmbMO_M3BkThGHzI-yoIYB5Uv339PMIPMMMY/exec';

interface TagHistory {
  clients: string[];
  works: string[];
}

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
      const savedUrl = parsed.appsScriptUrl?.trim() || '';
      const resolvedUrl =
        !savedUrl || OLD_APPS_SCRIPT_URLS.has(savedUrl) ? envScriptUrl : savedUrl;
      return {
        mode: parsed.mode || (envClientId ? 'oauth' : 'apps_script'),
        appsScriptUrl: resolvedUrl,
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

function loadTagHistory(): TagHistory {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TagHistory>;
      return {
        clients: Array.isArray(parsed.clients) ? parsed.clients.slice(0, 8) : [],
        works: Array.isArray(parsed.works)
          ? parsed.works.slice(0, 8)
          : ['KYC Docs', 'GST Filing', 'Billing'],
      };
    }
  } catch {
    // ignore
  }
  return { clients: [], works: ['KYC Docs', 'GST Filing', 'Billing'] };
}

function loadSavedHistory(): SavedFileRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_FILES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
    }
  } catch {
    // ignore
  }
  return [];
}

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const t = COPY[lang];

  const [activeTab, setActiveTab] = useState<'upload' | 'sets' | 'manage'>('upload');
  const [config, setConfig] = useState<DriveConfig>(loadSavedConfig);
  const [setupOpen, setSetupOpen] = useState(false);

  const [items, setItems] = useState<StagedItem[]>([]);
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [autoCleaningAll, setAutoCleaningAll] = useState(false);
  const [splittingId, setSplittingId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Smart Folder Organization
  const [orgStyle, setOrgStyle] = useState<OrganizationStyle>('client_first');
  const [clientName, setClientName] = useState('');
  const [workName, setWorkName] = useState('');
  const [folderName, setFolderName] = useState<string>(defaultFolderName);
  const [existingFolder, setExistingFolder] = useState<{
    id: string;
    name: string;
    url: string;
  } | null>(null);
  const [tagHistory, setTagHistory] = useState<TagHistory>(loadTagHistory);
  const [savedHistory, setSavedHistory] = useState<SavedFileRecord[]>(loadSavedHistory);

  const [mergeImages, setMergeImages] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [createdFolder, setCreatedFolder] = useState<CreatedFolderResult | null>(null);
  const [masterSheetUrl, setMasterSheetUrl] = useState<string | null>(null);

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

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(tagHistory));
    } catch {
      // ignore
    }
  }, [tagHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_FILES_STORAGE_KEY, JSON.stringify(savedHistory));
    } catch {
      // ignore
    }
  }, [savedHistory]);

  const handleLoadSampleDocs = async () => {
    setLoadingDemo(true);
    try {
      const sampleFiles = await generateSampleDocuments();
      await addFiles(sampleFiles);
      if (!clientName.trim()) setClientName('Rahul Sharma');
      if (!workName.trim()) setWorkName('GST Filing');
    } finally {
      setLoadingDemo(false);
    }
  };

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
            // Safe fallback
          });
      }
    }
  }, []);

  // Global Ctrl+V Paste listener: paste screenshots or copied images directly from WhatsApp/Snipping Tool
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (activeTab !== 'upload' || setupOpen || cropTargetId) return;
      const dtFiles = e.clipboardData?.files;
      if (dtFiles && dtFiles.length > 0) {
        e.preventDefault();
        addFiles(dtFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [activeTab, setupOpen, cropTargetId, addFiles]);

  const handleAutoCleanAll = async () => {
    const imgTargets = items.filter((i) => i.kind === 'image');
    if (imgTargets.length === 0) return;
    setAutoCleaningAll(true);
    setGlobalError(null);
    try {
      for (const target of imgTargets) {
        const cleaned = await autoCleanImageFile(target.file);
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== target.id) return it;
            if (it.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(it.previewUrl);
            return {
              ...it,
              file: cleaned.file,
              name: cleaned.file.name,
              previewUrl: cleaned.previewUrl,
              cropped: true,
              uploadStatus: 'idle',
            };
          })
        );
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Auto-clean failed');
    } finally {
      setAutoCleaningAll(false);
    }
  };

  const sanitizeNamePart = (s: string) =>
    s
      .trim()
      .replace(/[^a-zA-Z0-9\s_-]/g, '')
      .replace(/\s+/g, '_');

  const handleAutoNameAll = () => {
    const cPart = sanitizeNamePart(clientName);
    const wPart = sanitizeNamePart(workName);
    const prefix = [cPart, wPart].filter(Boolean).join('_') || 'Document';
    setItems((prev) =>
      prev.map((it, idx) => {
        const extMatch = it.name.match(/\.[^/.]+$/) || it.file.name.match(/\.[^/.]+$/);
        const ext = extMatch ? extMatch[0] : '';
        const num = String(idx + 1).padStart(2, '0');
        return { ...it, name: `${prefix}_${num}${ext}` };
      })
    );
  };

  const handleQuickDocTag = (itemId: string, docTag: string) => {
    const cPart = sanitizeNamePart(clientName);
    const prefix = cPart ? `${cPart}_${docTag}` : docTag;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const extMatch = it.name.match(/\.[^/.]+$/) || it.file.name.match(/\.[^/.]+$/);
        const ext = extMatch ? extMatch[0] : '';
        return { ...it, name: `${prefix}${ext}` };
      })
    );
  };

  const handleSplitPdf = async (itemId: string) => {
    const target = items.find((i) => i.id === itemId && i.kind === 'pdf');
    if (!target) return;
    setSplittingId(itemId);
    setGlobalError(null);
    try {
      const pageFiles = await splitPdfToImageFiles(target.originalFile, 1.8);
      await addFiles(pageFiles);
      handleRemoveItem(itemId);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Could not split PDF pages.');
    } finally {
      setSplittingId(null);
    }
  };

  const handleCopyWhatsAppSummary = async () => {
    if (!createdFolder) return;
    const savedList = items
      .filter((i) => i.uploadStatus === 'done')
      .map((i, idx) => `${idx + 1}. ${i.name}`)
      .join('\n');
    const summary = [
      `✅ *Documents Saved to Google Drive*`,
      `📁 *Folder:* ${createdFolder.fullPath || createdFolder.folderName}`,
      `🔗 *Drive Link:* ${createdFolder.folderUrl}`,
      savedList ? `\n📄 *Files:*\n${savedList}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  };

  const croppableItems = items.filter((i) => i.kind === 'image' || i.kind === 'pdf');
  const currentCropIndex = croppableItems.findIndex((i) => i.id === cropTargetId);
  const nextCroppableItem =
    currentCropIndex >= 0 && currentCropIndex + 1 < croppableItems.length
      ? croppableItems[currentCropIndex + 1]
      : null;

  const handleApplyCrop = (
    itemId: string,
    croppedFile: File,
    previewUrl: string,
    goNext = false
  ) => {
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
    if (goNext && nextCroppableItem) {
      setCropTargetId(nextCroppableItem.id);
    }
  };

  const handleQuickRotate = async (itemId: string) => {
    const target = items.find((i) => i.id === itemId);
    if (!target || target.kind !== 'image') return;
    try {
      const res = await rotateImageFile90(target.file);
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== itemId) return it;
          if (it.previewUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(it.previewUrl);
          }
          return {
            ...it,
            file: res.file,
            previewUrl: res.previewUrl,
            cropped: true,
            uploadStatus: 'idle',
          };
        })
      );
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Rotation failed');
    }
  };

  const handleQuickConvertCard = async (
    itemId: string,
    targetFormat: TargetFormat,
    maxKB: number
  ) => {
    const target = items.find((i) => i.id === itemId);
    if (!target) return;
    setConvertingId(itemId);
    setGlobalError(null);
    try {
      const out = await convertAndCompressFile({
        file: target.file,
        outputName: target.name,
        targetFormat,
        maxKB,
      });
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== itemId) return it;
          if (it.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(it.previewUrl);
          return {
            ...it,
            file: out.file,
            name: out.file.name,
            kind: targetFormat === 'pdf' ? 'pdf' : 'image',
            previewUrl: out.previewUrl || it.previewUrl,
            cropped: true,
            uploadStatus: 'idle',
          };
        })
      );
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Resize/Convert failed');
    } finally {
      setConvertingId(null);
    }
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

  const getPlannedPathParts = (): string[] => {
    const cleanClient = clientName.trim();
    const cleanWork = workName.trim();

    if (orgStyle === 'client_first') {
      const parts = ['All_Clients'];
      if (cleanClient) parts.push(cleanClient);
      if (cleanWork) parts.push(cleanWork);
      if (!cleanClient && !cleanWork) parts.push(defaultFolderName());
      return parts;
    }

    if (orgStyle === 'work_first') {
      const parts = ['All_Work'];
      if (cleanWork) parts.push(cleanWork);
      if (cleanClient) parts.push(cleanClient);
      if (!cleanClient && !cleanWork) parts.push(defaultFolderName());
      return parts;
    }

    return [folderName.trim() || defaultFolderName()];
  };

  const saveTagToHistory = (c: string, w: string) => {
    setTagHistory((prev) => ({
      clients: c ? [c, ...prev.clients.filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 8) : prev.clients,
      works: w ? [w, ...prev.works.filter((x) => x.toLowerCase() !== w.toLowerCase())].slice(0, 8) : prev.works,
    }));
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

      let folder: CreatedFolderResult;
      if (orgStyle === 'existing' && existingFolder) {
        folder = {
          folderId: existingFolder.id,
          folderName: existingFolder.name,
          folderUrl: existingFolder.url,
          fullPath: existingFolder.name,
        };
      } else {
        const pathParts = getPlannedPathParts();
        if (orgStyle === 'client_first' || orgStyle === 'work_first') {
          saveTagToHistory(clientName.trim(), workName.trim());
        }
        folder = await ensureDriveFolderPath(config, pathParts, token);
      }

      const imageItems = items.filter((it) => it.kind === 'image');
      const nonImageItems = items.filter((it) => it.kind !== 'image');

      const newlySavedRecords: SavedFileRecord[] = [];
      const folderPathLabel = folder.fullPath || folder.folderName;

      if (mergeImages && imageItems.length > 0) {
        setItems((prev) =>
          prev.map((it) =>
            it.kind === 'image' ? { ...it, uploadStatus: 'uploading', uploadProgress: 35 } : it
          )
        );
        const mergedPdf = await mergeImagesToPdf(
          imageItems.map((i) => i.file),
          `${folder.folderName}.pdf`
        );
        const res = await uploadFileToDrive({
          config,
          folderId: folder.folderId,
          file: mergedPdf,
          fileName: mergedPdf.name,
          accessToken: token,
          onProgress: (pct) => {
            setItems((prev) =>
              prev.map((it) => (it.kind === 'image' ? { ...it, uploadProgress: pct } : it))
            );
          },
        });
        newlySavedRecords.push({
          id: res.fileId || `${Date.now()}-merged`,
          name: mergedPdf.name,
          mimeType: 'application/pdf',
          size: mergedPdf.size,
          folderPath: folderPathLabel,
          folderUrl: folder.folderUrl,
          fileUrl: res.fileUrl,
          savedAt: new Date().toISOString(),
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
          const finalFileName = item.name.trim() || item.file.name;
          const uploaded = await uploadFileToDrive({
            config,
            folderId: folder.folderId,
            file: item.file,
            fileName: finalFileName,
            accessToken: token,
            onProgress: (pct) => {
              setItems((prev) =>
                prev.map((it) => (it.id === item.id ? { ...it, uploadProgress: pct } : it))
              );
            },
          });
          newlySavedRecords.push({
            id: uploaded.fileId || `${Date.now()}-${item.id}`,
            name: finalFileName,
            mimeType: item.file.type || 'application/octet-stream',
            size: item.file.size,
            folderPath: folderPathLabel,
            folderUrl: folder.folderUrl,
            fileUrl: uploaded.fileUrl,
            thumbnailDataUrl: item.previewUrl?.startsWith('data:') ? item.previewUrl : undefined,
            savedAt: new Date().toISOString(),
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

      if (newlySavedRecords.length > 0) {
        setSavedHistory((prev) => [...newlySavedRecords, ...prev].slice(0, 24));
        const sheetRes = await logUploadToMasterSheet(config, {
          clientName: clientName.trim() || folder.folderName,
          workType: workName.trim() || orgStyle,
          folderPath: folderPathLabel,
          fileCount: newlySavedRecords.length,
          folderUrl: folder.folderUrl,
          fileNames: newlySavedRecords.map((r) => r.name).join(', '),
          fileLinks: newlySavedRecords.map((r) => `${r.name}: ${r.fileUrl}`).join('\n'),
        });
        if (sheetRes.sheetUrl) setMasterSheetUrl(sheetRes.sheetUrl);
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
  const plannedPathDisplay =
    orgStyle === 'existing' && existingFolder
      ? existingFolder.name
      : getPlannedPathParts().join(' / ');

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

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="flex flex-wrap rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'upload'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UploadCloud className="h-3.5 w-3.5 text-teal-600" />
                {t.tabUpload}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sets')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'sets'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5 text-indigo-600" />
                {lang === 'hi' ? 'सेट (Gumasta/GST)' : 'Portal Sets'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manage')}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition sm:text-sm ${
                  activeTab === 'manage'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                {t.tabManage}
              </button>
            </div>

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
                  <span className="hidden sm:inline">{t.driveConnected}</span>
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
        {activeTab === 'sets' ? (
          <PortalSetsView
            lang={lang}
            stagedItems={items}
            config={config}
            isDriveConfigured={isDriveConfigured}
            initialClientName={clientName}
            onOpenSetup={() => setSetupOpen(true)}
          />
        ) : activeTab === 'manage' ? (
          <DriveBrowser
            config={config}
            lang={lang}
            savedHistory={savedHistory}
            onOpenSetup={() => setSetupOpen(true)}
            onSelectFolderForUpload={(folder) => {
              setExistingFolder(folder);
              setOrgStyle('existing');
              setActiveTab('upload');
            }}
          />
        ) : (
          <>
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
              className={`rounded-3xl border-2 border-dashed p-6 text-center transition sm:p-9 ${
                isDragging
                  ? 'border-teal-500 bg-teal-50/80 shadow-inner'
                  : 'border-slate-300 bg-white shadow-sm hover:border-teal-400'
              }`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600">
                <UploadCloud className="h-7 w-7" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900 sm:text-lg">{t.dropTitle}</h2>
              <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                {t.dropSub} • <span className="font-semibold text-teal-700">Ctrl+V Paste</span>
              </p>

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
                <button
                  type="button"
                  disabled={loadingDemo}
                  onClick={handleLoadSampleDocs}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-bold text-amber-900 transition hover:bg-amber-100 active:scale-[0.98] disabled:opacity-60 sm:w-auto"
                >
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  {loadingDemo
                    ? '...'
                    : lang === 'hi'
                      ? 'डमी फ़ाइलें टेस्ट करें (Demo)'
                      : 'Try Sample Docs (Demo)'}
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
                        {t.successDesc} ({createdFolder.fullPath || createdFolder.folderName})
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
                    {masterSheetUrl && (
                      <a
                        href={masterSheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-4 text-sm font-bold text-teal-900 hover:bg-teal-50"
                      >
                        {lang === 'hi' ? 'Master Sheet खोलें' : 'Open Sheet'}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyWhatsAppSummary}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                    >
                      <Copy className="h-4 w-4 text-emerald-600" />
                      {copiedSummary
                        ? lang === 'hi'
                          ? 'कॉपी हो गया!'
                          : 'Copied!'
                        : lang === 'hi'
                          ? 'WhatsApp लिंक कॉपी करें'
                          : 'Copy WhatsApp Share'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('manage')}
                      className="min-h-[44px] rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                    >
                      {t.tabManage}
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="min-h-[44px] rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50"
                    >
                      {t.uploadMoreBtn}
                    </button>
                  </div>
                </div>

                {/* Saved files summary one-by-one */}
                {items.some((i) => i.uploadStatus === 'done') && (
                  <div className="mt-4 grid gap-2 border-t border-emerald-200/80 pt-3 sm:grid-cols-2 lg:grid-cols-3">
                    {items
                      .filter((i) => i.uploadStatus === 'done')
                      .map((saved) => (
                        <div
                          key={saved.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-xs"
                        >
                          <span className="truncate font-semibold text-slate-800">
                            ✓ {saved.name}
                          </span>
                          {saved.driveWebLink && (
                            <a
                              href={saved.driveWebLink}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 font-bold text-emerald-700 underline"
                            >
                              Open ↗
                            </a>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </section>
            )}

            {/* Staged Files Section */}
            {items.length === 0 ? (
              <p className="mt-8 text-center text-xs text-slate-400 sm:text-sm">{t.emptyHint}</p>
            ) : (
              <section className="mt-7 space-y-5">
                {/* Section Header + 1-Click Batch Automations */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="title-section font-bold text-slate-900">
                    {t.stagedTitle} ({items.length})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {imageCount > 0 && (
                      <button
                        type="button"
                        disabled={isUploading || autoCleaningAll}
                        onClick={handleAutoCleanAll}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 text-xs font-bold text-white shadow-sm transition hover:from-amber-600 hover:to-orange-600 disabled:opacity-50"
                      >
                        <Wand2 className="h-4 w-4" />
                        {autoCleaningAll
                          ? '...'
                          : lang === 'hi'
                            ? 'सभी ऑटो-क्रॉप और साफ़ करें'
                            : 'Auto-Clean All Docs'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={handleAutoNameAll}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      <Tag className="h-4 w-4 text-indigo-600" />
                      {lang === 'hi' ? 'ऑटो-नाम सेट करें' : 'Auto-Name All'}
                    </button>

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
                          {/* 1-Tap Document Type Auto-Name Pills */}
                          <div className="mt-1.5 flex flex-wrap gap-1 px-1">
                            {(['PAN', 'Aadhaar', 'Bill', 'Form', 'Photo'] as const).map((docTag) => (
                              <button
                                key={docTag}
                                type="button"
                                disabled={isUploading}
                                onClick={() => handleQuickDocTag(item.id, docTag)}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 transition hover:bg-teal-100 hover:text-teal-800"
                              >
                                {docTag}
                              </button>
                            ))}
                          </div>

                          {/* 1-Tap Format & KB Size Converter */}
                          {(item.kind === 'image' || item.kind === 'pdf') && (
                            <select
                              value=""
                              disabled={isUploading || convertingId === item.id}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const [fmt, kbStr] = val.split(':');
                                handleQuickConvertCard(
                                  item.id,
                                  fmt as TargetFormat,
                                  Number(kbStr)
                                );
                              }}
                              className="mt-2 min-h-[34px] w-full rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 text-[11px] font-bold text-indigo-900 outline-none"
                            >
                              <option value="">
                                {convertingId === item.id
                                  ? lang === 'hi'
                                    ? 'बदल रहे हैं...'
                                    : 'Converting...'
                                  : lang === 'hi'
                                    ? '⚡ फ़ॉर्मेट और साइज़ बदलें (JPG / PDF)'
                                    : '⚡ Convert Format & Size (JPG / PDF)'}
                              </option>
                              <option value="jpg:50">JPG • Max 50 KB (Photo)</option>
                              <option value="jpg:100">JPG • Max 100 KB</option>
                              <option value="jpg:200">JPG • Max 200 KB (Shop/Doc)</option>
                              <option value="pdf:200">PDF • Max 200 KB (ID/PAN)</option>
                              <option value="pdf:500">PDF • Max 500 KB (Bill/Gumasta)</option>
                              <option value="pdf:1024">PDF • Max 1 MB</option>
                            </select>
                          )}
                        </div>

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

                          {item.kind === 'pdf' && (item.pdfPageCount ?? 1) > 1 && (
                            <button
                              type="button"
                              disabled={isUploading || splittingId === item.id}
                              onClick={() => handleSplitPdf(item.id)}
                              title="Split PDF pages into separate images"
                              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Layers className="h-3.5 w-3.5" />
                              {splittingId === item.id ? '...' : lang === 'hi' ? 'पेज अलग करें' : 'Split'}
                            </button>
                          )}

                          {item.kind === 'image' && (
                            <button
                              type="button"
                              disabled={isUploading}
                              onClick={() => handleQuickRotate(item.id)}
                              title={t.rotate90}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                            >
                              <RotateCw className="h-3.5 w-3.5 text-teal-600" />
                              90°
                            </button>
                          )}

                          {item.cropped && (
                            <button
                              type="button"
                              disabled={isUploading}
                              onClick={() => handleResetCrop(item.id)}
                              title={t.resetBtn}
                              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {/* Smart Save & Folder Organization Bar */}
                <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-md sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 sm:text-base">
                      <FolderPlus className="h-5 w-5 text-teal-600" />
                      {t.saveWhereTitle}
                    </h3>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['client_first', t.styleClientFirst, User],
                          ['work_first', t.styleWorkFirst, Briefcase],
                          ['single', t.styleSingle, Folder],
                          ['existing', t.styleExisting, FolderOpen],
                        ] as const
                      ).map(([modeKey, label, Icon]) => (
                        <button
                          key={modeKey}
                          type="button"
                          onClick={() => {
                            if (modeKey === 'existing' && !existingFolder) {
                              setActiveTab('manage');
                              return;
                            }
                            setOrgStyle(modeKey);
                          }}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition ${
                            orgStyle === modeKey
                              ? 'bg-teal-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Organization Inputs */}
                  {orgStyle === 'existing' && existingFolder ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-teal-800">
                          {t.existingFolderSelected}
                        </p>
                        <p className="truncate text-sm font-extrabold text-teal-950">
                          📁 {existingFolder.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('manage')}
                        className="min-h-[38px] rounded-xl bg-white px-3.5 text-xs font-bold text-teal-700 ring-1 ring-teal-300 hover:bg-teal-50"
                      >
                        {t.changeFolder}
                      </button>
                    </div>
                  ) : orgStyle === 'single' ? (
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-slate-700">
                        {t.folderLabel}
                      </label>
                      <input
                        type="text"
                        value={folderName}
                        disabled={isUploading}
                        onChange={(e) => setFolderName(e.target.value)}
                        placeholder={t.folderPlaceholder}
                        className="min-h-[46px] w-full rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                      />
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Client Input + Recent Chips */}
                      <div className={orgStyle === 'work_first' ? 'sm:order-2' : ''}>
                        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <User className="h-3.5 w-3.5 text-teal-600" />
                          {t.clientLabel}
                        </label>
                        <input
                          type="text"
                          value={clientName}
                          disabled={isUploading}
                          onChange={(e) => setClientName(e.target.value)}
                          placeholder={t.clientPlaceholder}
                          className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                        />
                        {tagHistory.clients.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {tagHistory.clients.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setClientName(c)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  clientName === c
                                    ? 'bg-teal-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Work Input + Quick Chips */}
                      <div className={orgStyle === 'work_first' ? 'sm:order-1' : ''}>
                        <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
                          {t.workLabel}
                        </label>
                        <input
                          type="text"
                          value={workName}
                          disabled={isUploading}
                          onChange={(e) => setWorkName(e.target.value)}
                          placeholder={t.workPlaceholder}
                          className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                        />
                        {tagHistory.works.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {tagHistory.works.map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => setWorkName(w)}
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                  workName === w
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {w}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Live Drive Path Preview */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-slate-500">{t.pathPreviewLabel}</span>
                    <span className="font-bold text-slate-800">📁 {plannedPathDisplay}</span>
                  </div>

                  {/* Merge & Save CTA Row */}
                  <div className="flex flex-col justify-between gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                    <div>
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
                        {isUploading ? t.savingBtn : `${t.saveAllBtn} (${items.length})`}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <CropModal
        key={cropTargetId ?? 'closed'}
        item={cropTarget}
        lang={lang}
        positionLabel={
          currentCropIndex >= 0 ? `${currentCropIndex + 1} / ${croppableItems.length}` : undefined
        }
        hasNext={Boolean(nextCroppableItem)}
        onClose={() => setCropTargetId(null)}
        onApply={handleApplyCrop}
        onNextFile={() => {
          if (nextCroppableItem) setCropTargetId(nextCroppableItem.id);
          else setCropTargetId(null);
        }}
        onAddCroppedPage={(croppedFile, previewUrl) => {
          setItems((prev) => [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              file: croppedFile,
              originalFile: croppedFile,
              name: croppedFile.name,
              kind: 'image',
              previewUrl,
              cropped: true,
              uploadStatus: 'idle',
              uploadProgress: 0,
            },
          ]);
        }}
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
