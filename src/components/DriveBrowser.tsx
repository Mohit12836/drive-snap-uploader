import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  UploadCloud,
} from 'lucide-react';
import type { DriveBrowserItem, DriveConfig, Lang, SavedFileRecord, SheetLogRow } from '../types';
import {
  createDriveFolder,
  fetchMasterSheetData,
  listDriveItems,
  requestGoogleAccessToken,
} from '../utils/driveService';

interface DriveBrowserProps {
  config: DriveConfig;
  lang: Lang;
  savedHistory: SavedFileRecord[];
  onOpenSetup: () => void;
  onSelectFolderForUpload: (folder: { id: string; name: string; url: string }) => void;
}

interface Crumb {
  id?: string;
  name: string;
}

const DEMO_FOLDERS: DriveBrowserItem[] = [
  {
    id: 'demo-f1',
    name: 'All_Clients / Rahul Sharma / GST Filing',
    isFolder: true,
    mimeType: 'application/vnd.google-apps.folder',
    url: '#demo',
    updatedAt: '2026-12-08T11:30:00Z',
  },
  {
    id: 'demo-f2',
    name: 'All_Work / Solar Subsidy / Verma Ji',
    isFolder: true,
    mimeType: 'application/vnd.google-apps.folder',
    url: '#demo',
    updatedAt: '2026-12-08T10:15:00Z',
  },
];

const DEMO_FILES: DriveBrowserItem[] = [
  {
    id: 'demo-1',
    name: 'Rahul_PAN_Card_cropped.jpg',
    isFolder: false,
    mimeType: 'image/jpeg',
    url: '#demo',
    size: 245760,
    updatedAt: '2026-12-08T11:31:00Z',
  },
  {
    id: 'demo-2',
    name: 'GST_Return_Dec2026.pdf',
    isFolder: false,
    mimeType: 'application/pdf',
    url: '#demo',
    size: 891200,
    updatedAt: '2026-12-08T11:32:00Z',
  },
  {
    id: 'demo-3',
    name: 'Electricity_Bill_Cropped.png',
    isFolder: false,
    mimeType: 'image/png',
    url: '#demo',
    size: 412000,
    updatedAt: '2026-12-08T11:33:00Z',
  },
  {
    id: 'demo-4',
    name: 'Client_Ledger_Sheet.xlsx',
    isFolder: false,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    url: '#demo',
    size: 64500,
    updatedAt: '2026-12-08T11:34:00Z',
  },
];

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileThumbCard({
  file,
  isHi,
  isDemo,
}: {
  file: DriveBrowserItem;
  isHi: boolean;
  isDemo?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const isPdf = file.mimeType.includes('pdf') || file.name.toLowerCase().endsWith('.pdf');
  const isImg =
    file.mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative flex h-40 items-center justify-center bg-slate-100">
        {file.thumbnailUrl && !imgFailed ? (
          <img
            src={file.thumbnailUrl}
            alt={file.name}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain p-1.5"
          />
        ) : isPdf ? (
          <div className="flex flex-col items-center gap-1.5 text-rose-600">
            <FileText className="h-11 w-11" />
            <span className="text-xs font-bold">PDF</span>
          </div>
        ) : isImg ? (
          <div className="flex flex-col items-center gap-1.5 text-teal-600">
            <ImageIcon className="h-11 w-11" />
            <span className="text-xs font-bold">IMAGE</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-indigo-600">
            <FileSpreadsheet className="h-11 w-11" />
            <span className="text-xs font-bold uppercase">
              {file.name.split('.').pop() || 'DOC'}
            </span>
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex gap-1.5">
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold text-white shadow-sm ${
              isPdf ? 'bg-rose-600' : isImg ? 'bg-teal-600' : 'bg-indigo-600'
            }`}
          >
            {isPdf ? 'PDF' : isImg ? 'IMAGE' : 'DOC'}
          </span>
          {isDemo && (
            <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
              DEMO
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900" title={file.name}>
            {file.name}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {[
              formatBytes(file.size),
              file.updatedAt ? new Date(file.updatedAt).toLocaleDateString() : '',
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
        </div>

        {isDemo ? (
          <span className="inline-flex min-h-[36px] items-center justify-center rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-600">
            {isHi ? 'डेमो फ़ाइल (दिखाने के लिए)' : 'Sample Preview Card'}
          </span>
        ) : (
          <a
            href={file.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            {isHi ? 'Drive में खोलें' : 'Open File'} <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}

export function DriveBrowser({
  config,
  lang,
  savedHistory,
  onOpenSetup,
  onSelectFolderForUpload,
}: DriveBrowserProps) {
  const isHi = lang === 'hi';
  const [crumbs, setCrumbs] = useState<Crumb[]>([
    { name: isHi ? 'My Drive (मुख्य)' : 'My Drive (Root)' },
  ]);
  const [items, setItems] = useState<DriveBrowserItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsUpdate, setNeedsUpdate] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [sheetRows, setSheetRows] = useState<SheetLogRow[]>([]);

  const currentCrumb = crumbs[crumbs.length - 1];

  const loadFolder = useCallback(
    async (folderId?: string, query?: string) => {
      setLoading(true);
      setError(null);
      setNeedsUpdate(false);
      try {
        let token: string | undefined;
        if (config.mode === 'oauth') {
          token = await requestGoogleAccessToken(config.googleClientId);
        }
        const [res, sheetRes] = await Promise.all([
          listDriveItems(config, { folderId, query }, token),
          config.mode === 'apps_script'
            ? fetchMasterSheetData(config).catch(() => ({ records: [], sets: null, sheetUrl: undefined }))
            : Promise.resolve({ records: [] as SheetLogRow[], sets: null, sheetUrl: undefined }),
        ]);
        if (sheetRes.sheetUrl) setSheetUrl(sheetRes.sheetUrl);
        if (sheetRes.records.length > 0) setSheetRows(sheetRes.records);

        if (res.needsScriptUpdate) {
          setNeedsUpdate(true);
          setItems([]);
          return;
        }
        setShowDemo(false);
        setItems(res.items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load Drive folders');
      } finally {
        setLoading(false);
      }
    },
    [config]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFolder(currentCrumb.id, '');
    });
    return () => {
      active = false;
    };
  }, [currentCrumb.id, loadFolder]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadFolder(undefined, searchQuery);
  };

  const handleCreateSubfolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    setCreating(true);
    setError(null);
    try {
      let token: string | undefined;
      if (config.mode === 'oauth') {
        token = await requestGoogleAccessToken(config.googleClientId);
      }
      const targetConfig = currentCrumb.id
        ? { ...config, parentFolderId: currentCrumb.id }
        : config;
      await createDriveFolder(targetConfig, clean, token);
      setNewFolderName('');
      await loadFolder(currentCrumb.id, '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create folder');
    } finally {
      setCreating(false);
    }
  };

  const displayFolders = showDemo ? DEMO_FOLDERS : items.filter((i) => i.isFolder);
  const displayFiles = showDemo ? DEMO_FILES : items.filter((i) => !i.isFolder);

  return (
    <section className="space-y-6">
      {/* Master Google Sheet Client Records */}
      {(sheetUrl || sheetRows.length > 0) && (
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Table2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                  {isHi
                    ? 'Google Sheet मास्टर रिकॉर्ड (Client_Uploads_Log)'
                    : 'Google Sheet Master Log (Client_Uploads_Log)'}
                </h2>
                <p className="text-xs text-slate-500">
                  {isHi
                    ? 'आपके सारे क्लाइंट, सेट और फ़ोल्डर लिंक इस शीट में ऑटो-सेव होते हैं।'
                    : 'Every client batch & portal set is logged automatically in Google Sheets.'}
                </p>
              </div>
            </div>

            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 sm:text-sm"
              >
                {isHi ? 'Google Sheet खोलें' : 'Open Master Sheet'}
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>

          {sheetRows.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-bold">{isHi ? 'क्लाइंट' : 'Client'}</th>
                    <th className="px-3 py-2 font-bold">{isHi ? 'काम / सेट' : 'Work / Set'}</th>
                    <th className="px-3 py-2 font-bold">{isHi ? 'फ़ाइलें' : 'Files'}</th>
                    <th className="px-3 py-2 font-bold">{isHi ? 'समय' : 'Date'}</th>
                    <th className="px-3 py-2 font-bold">{isHi ? 'लिंक' : 'Drive'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sheetRows.slice(0, 12).map((row, i) => (
                    <tr key={`${row.timestamp}-${i}`} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-bold text-slate-900">{row.clientName}</td>
                      <td className="px-3 py-2 text-slate-700">{row.workType}</td>
                      <td className="px-3 py-2 font-semibold text-teal-700">{row.fileCount}</td>
                      <td className="px-3 py-2 text-slate-500">{row.timestamp}</td>
                      <td className="px-3 py-2">
                        {row.folderUrl && (
                          <a
                            href={row.folderUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-emerald-700 underline"
                          >
                            Open <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Recently Saved Individual Files (From This App) */}
      {savedHistory.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 sm:text-lg">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              {isHi
                ? `हाल ही में सेव की गई फ़ाइलें (${savedHistory.length})`
                : `Recently Saved Files (${savedHistory.length})`}
            </h2>
          </div>

          <div className="grid-auto-cards">
            {savedHistory.map((rec) => (
              <article
                key={rec.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm"
              >
                <div className="relative flex h-36 items-center justify-center bg-slate-100">
                  {rec.thumbnailDataUrl ? (
                    <img
                      src={rec.thumbnailDataUrl}
                      alt={rec.name}
                      className="h-full w-full object-contain p-1.5"
                    />
                  ) : (
                    <FileText className="h-10 w-10 text-teal-600" />
                  )}
                  <span className="absolute left-2.5 top-2.5 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    ✓ SAVED
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between gap-2 p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{rec.name}</p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-teal-700">
                      📁 {rec.folderPath}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {formatBytes(rec.size)} • {new Date(rec.savedAt).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={rec.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      {isHi ? 'फ़ाइल खोलें' : 'View File'} <ExternalLink className="h-3 w-3" />
                    </a>
                    <a
                      href={rec.folderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      title={rec.folderPath}
                    >
                      📁
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Top Toolbar: Search + New Folder */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearch} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isHi
                    ? 'Client या काम का नाम सर्च करें (जैसे: Rahul या GST)...'
                    : 'Search any Client, Work, or Document name...'
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-300 pl-10 pr-3 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 sm:text-sm"
            >
              {isHi ? 'सर्च' : 'Search'}
            </button>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  loadFolder(currentCrumb.id, '');
                }}
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                {isHi ? 'रीसेट' : 'Clear'}
              </button>
            )}
          </form>

          <form onSubmit={handleCreateSubfolder} className="flex gap-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={isHi ? 'यहाँ नया फ़ोल्डर बनाएँ...' : 'Create new folder here...'}
              className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 sm:w-56"
            />
            <button
              type="submit"
              disabled={creating || !newFolderName.trim()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-600 px-4 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50 sm:text-sm"
            >
              <FolderPlus className="h-4 w-4" />
              {creating ? '...' : isHi ? 'बनाएँ' : 'New Folder'}
            </button>
          </form>
        </div>

        {/* Breadcrumb + Demo Preview Toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-600">
            {crumbs.length > 1 && (
              <button
                type="button"
                onClick={() => setCrumbs((prev) => prev.slice(0, -1))}
                className="mr-1 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {isHi ? 'पीछे' : 'Back'}
              </button>
            )}
            {crumbs.map((c, idx) => (
              <span key={`${c.name}-${idx}`} className="flex items-center gap-1.5">
                {idx > 0 && <span className="text-slate-400">/</span>}
                <button
                  type="button"
                  onClick={() => setCrumbs((prev) => prev.slice(0, idx + 1))}
                  className={`rounded-md px-2 py-1 transition ${
                    idx === crumbs.length - 1
                      ? 'bg-teal-50 font-bold text-teal-800'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  {c.name}
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                showDemo
                  ? 'bg-amber-500 text-white'
                  : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              {showDemo
                ? isHi
                  ? 'डेमो बंद करें'
                  : 'Hide Demo'
                : isHi
                  ? 'डमी फ़ाइलें देखें (Demo)'
                  : 'Show Demo Files'}
            </button>

            <button
              type="button"
              onClick={() => loadFolder(currentCrumb.id, searchQuery)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {isHi ? 'रिफ्रेश' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {needsUpdate && !showDemo && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">
            {isHi
              ? 'लाइव Drive फ़ोल्डर और फ़ाइलें देखने के लिए Apps Script कोड अपडेट करें:'
              : 'Update your Google Apps Script once to browse live Drive folders & files:'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenSetup}
              className="min-h-[40px] rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700"
            >
              {isHi ? 'अपडेटेड स्क्रिप्ट कॉपी करें' : 'Copy Updated Script'}
            </button>
            <button
              type="button"
              onClick={() => setShowDemo(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 text-xs font-bold text-amber-900 hover:bg-amber-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isHi ? 'तब तक डमी फ़ाइलें देखें' : 'Preview Demo Files Meanwhile'}
            </button>
          </div>
        </div>
      )}

      {error && !showDemo && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800 sm:flex-row sm:items-center sm:text-sm">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setShowDemo(true)}
            className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-800 ring-1 ring-rose-200 hover:bg-slate-50"
          >
            {isHi ? 'डमी प्रीव्यू देखें' : 'Preview Demo View'}
          </button>
        </div>
      )}

      {loading && !showDemo ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-medium text-slate-500">
          {isHi ? 'Google Drive फ़ोल्डर लोड हो रहे हैं...' : 'Loading Google Drive folders...'}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Folders Grid */}
          {displayFolders.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                {showDemo
                  ? isHi
                    ? `डमी फ़ोल्डर्स (${displayFolders.length})`
                    : `Sample Folders (${displayFolders.length})`
                  : isHi
                    ? `फ़ोल्डर्स (${displayFolders.length})`
                    : `Folders (${displayFolders.length})`}
              </h3>
              <div className="grid-auto-cards">
                {displayFolders.map((folder) => (
                  <div
                    key={folder.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:shadow-md"
                  >
                    <button
                      type="button"
                      disabled={showDemo}
                      onClick={() => {
                        setSearchQuery('');
                        setCrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
                      }}
                      className="flex items-start gap-3 text-left"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                        <Folder className="h-5 w-5 fill-amber-100" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{folder.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {showDemo
                            ? isHi
                              ? 'डेमो फ़ोल्डर'
                              : 'Sample folder layout'
                            : isHi
                              ? 'खोलने के लिए क्लिक करें'
                              : 'Click to open subfolder'}
                        </p>
                      </div>
                    </button>

                    {!showDemo && (
                      <div className="flex items-center gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectFolderForUpload({
                              id: folder.id,
                              name: folder.name,
                              url: folder.url,
                            })
                          }
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 text-xs font-bold text-white hover:bg-teal-700"
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                          {isHi ? 'यहाँ अपलोड करें' : 'Upload Here'}
                        </button>
                        <a
                          href={folder.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          title="Open in Google Drive"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Individual Saved File Cards Grid */}
          {displayFiles.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                {showDemo
                  ? isHi
                    ? `डमी सेव फ़ाइलें — एक-एक करके (${displayFiles.length})`
                    : `Sample Saved Files — One by One (${displayFiles.length})`
                  : isHi
                    ? `सेव किए गए डॉक्यूमेंट्स — एक-एक करके (${displayFiles.length})`
                    : `Saved Documents — One by One (${displayFiles.length})`}
              </h3>
              <div className="grid-auto-cards">
                {displayFiles.map((file) => (
                  <FileThumbCard key={file.id} file={file} isHi={isHi} isDemo={showDemo} />
                ))}
              </div>
            </div>
          )}

          {!showDemo && !needsUpdate && displayFolders.length === 0 && displayFiles.length === 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {isHi
                ? 'इस फ़ोल्डर में अभी कोई फ़ाइल या फ़ोल्डर नहीं है।'
                : 'No folders or documents found here yet.'}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
