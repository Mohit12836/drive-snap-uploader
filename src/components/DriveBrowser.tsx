import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  RefreshCw,
  Search,
  UploadCloud,
} from 'lucide-react';
import type { DriveBrowserItem, DriveConfig, Lang } from '../types';
import {
  createDriveFolder,
  listDriveItems,
  requestGoogleAccessToken,
} from '../utils/driveService';

interface DriveBrowserProps {
  config: DriveConfig;
  lang: Lang;
  onOpenSetup: () => void;
  onSelectFolderForUpload: (folder: { id: string; name: string; url: string }) => void;
}

interface Crumb {
  id?: string;
  name: string;
}

export function DriveBrowser({
  config,
  lang,
  onOpenSetup,
  onSelectFolderForUpload,
}: DriveBrowserProps) {
  const isHi = lang === 'hi';
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ name: isHi ? 'My Drive (मुख्य)' : 'My Drive (Root)' }]);
  const [items, setItems] = useState<DriveBrowserItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsUpdate, setNeedsUpdate] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);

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
        const res = await listDriveItems(config, { folderId, query }, token);
        if (res.needsScriptUpdate) {
          setNeedsUpdate(true);
          setItems([]);
          return;
        }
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

  const folders = items.filter((i) => i.isFolder);
  const files = items.filter((i) => !i.isFolder);

  return (
    <section className="space-y-4">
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

        {/* Breadcrumb Bar */}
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

      {/* Script Update Hint if older Apps Script is running */}
      {needsUpdate && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">
            {isHi
              ? 'लाइव फ़ोल्डर ब्राउज़र चलाने के लिए Apps Script कोड को 1 बार अपडेट करें:'
              : 'Update your Google Apps Script once to unlock live folder browsing:'}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            {isHi
              ? 'नीचे बटन दबाकर नया स्क्रिप्ट कोड कॉपी करें और Apps Script में पेस्ट करके Deploy करें।'
              : 'Click below to copy the updated script and re-deploy in Apps Script (same URL works!).'}
          </p>
          <button
            type="button"
            onClick={onOpenSetup}
            className="mt-3 min-h-[40px] rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700"
          >
            {isHi ? 'अपडेटेड स्क्रिप्ट देखें' : 'Open Setup & Copy Updated Script'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800 sm:text-sm">
          {error}
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-medium text-slate-500">
          {isHi ? 'Google Drive फ़ोल्डर लोड हो रहे हैं...' : 'Loading Google Drive folders...'}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Folders Grid */}
          {folders.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                {isHi ? `फ़ोल्डर्स (${folders.length})` : `Folders (${folders.length})`}
              </h3>
              <div className="grid-auto-cards">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300 hover:shadow-md"
                  >
                    <button
                      type="button"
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
                          {isHi ? 'खोलने के लिए क्लिक करें' : 'Click to open subfolder'}
                        </p>
                      </div>
                    </button>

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
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Files List */}
          {files.length > 0 && (
            <div>
              <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                {isHi ? `डॉक्यूमेंट्स (${files.length})` : `Documents (${files.length})`}
              </h3>
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {files.map((file) => (
                  <div
                    key={file.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <FileText className="h-5 w-5 shrink-0 text-teal-600" />
                      <span className="truncate text-sm font-medium text-slate-800">{file.name}</span>
                    </div>
                    <a
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      {isHi ? 'खोलें' : 'View'} <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!needsUpdate && folders.length === 0 && files.length === 0 && (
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
