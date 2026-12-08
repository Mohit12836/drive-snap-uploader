import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type {
  CreatedFolderResult,
  DriveConfig,
  Lang,
  PortalSetPreset,
  PortalSlot,
  StagedItem,
  TargetFormat,
} from '../types';
import { convertAndCompressFile } from '../utils/compressHelper';
import {
  ensureDriveFolderPath,
  fetchMasterSheetData,
  logUploadToMasterSheet,
  requestGoogleAccessToken,
  syncPortalSetsToSheet,
  uploadFileToDrive,
} from '../utils/driveService';

const CUSTOM_SETS_STORAGE_KEY = 'snapdrive_portal_sets_v3';

const DEFAULT_SETS: PortalSetPreset[] = [
  {
    id: 'mp-gumasta-prop',
    name: 'MP Gumasta (Proprietorship)',
    workType: 'MP Gumasta Proprietorship',
    slots: [
      { id: 'mpg-photo', label: 'Passport Photo (Applicant)', format: 'jpg', maxKB: 200 },
      { id: 'mpg-id', label: 'Photo ID (PAN / Voter / DL — No Aadhaar)', format: 'jpg', maxKB: 200 },
      { id: 'mpg-shop', label: 'Shop Photo with Name Board', format: 'pdf', maxKB: 200 },
      { id: 'mpg-emp-addr', label: 'Employer Address Proof (Bill / Rent / Deed)', format: 'pdf', maxKB: 500 },
      { id: 'mpg-shop-addr', label: 'Shop Location Address Proof (Bill / Rent)', format: 'pdf', maxKB: 500 },
      { id: 'mpg-forma', label: 'Signed Form-A (Blue Ink Sign & Seal)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-gumasta-partner',
    name: 'MP Gumasta (Partnership)',
    workType: 'MP Gumasta Partnership',
    slots: [
      { id: 'mgp-photo', label: 'Passport Photo (Applicant/Partner)', format: 'jpg', maxKB: 200 },
      { id: 'mgp-id', label: 'Photo ID (PAN / Voter / DL — No Aadhaar)', format: 'jpg', maxKB: 200 },
      { id: 'mgp-shop', label: 'Shop Photo with Name Board', format: 'pdf', maxKB: 200 },
      { id: 'mgp-emp-addr', label: 'Partner Address Proof', format: 'pdf', maxKB: 500 },
      { id: 'mgp-shop-addr', label: 'Shop Location Address Proof', format: 'pdf', maxKB: 500 },
      { id: 'mgp-deed', label: 'Copy of Partnership Deed', format: 'pdf', maxKB: 200 },
      { id: 'mgp-forma', label: 'Signed Form-A (Blue Ink Sign & Seal)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-gumasta-ltd',
    name: 'MP Gumasta (Company / Ltd)',
    workType: 'MP Gumasta Company',
    slots: [
      { id: 'mgl-photo', label: 'Passport Photo (Director)', format: 'jpg', maxKB: 200 },
      { id: 'mgl-id', label: 'Photo ID (PAN / Voter / DL — No Aadhaar)', format: 'jpg', maxKB: 200 },
      { id: 'mgl-shop', label: 'Shop/Office Photo with Name Board', format: 'pdf', maxKB: 200 },
      { id: 'mgl-emp-addr', label: 'Director Address Proof', format: 'pdf', maxKB: 500 },
      { id: 'mgl-shop-addr', label: 'Office Location Address Proof', format: 'pdf', maxKB: 500 },
      { id: 'mgl-moa', label: 'Memorandum of Association (MoA)', format: 'pdf', maxKB: 200 },
      { id: 'mgl-forma', label: 'Signed Form-A (Blue Ink Sign & Seal)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-contract-cc',
    name: 'MP Contract Labour (Contractor)',
    workType: 'MP Contract Labour Contractor',
    slots: [
      { id: 'cc-photo', label: 'Passport Photo (Applicant)', format: 'jpg', maxKB: 200 },
      { id: 'cc-id', label: 'ID Proof (Match Form — No Aadhaar)', format: 'pdf', maxKB: 200 },
      { id: 'cc-forma', label: 'Signed Form-A', format: 'pdf', maxKB: 200 },
      { id: 'cc-formv', label: 'Work Order & Form-V Certificate (PE)', format: 'pdf', maxKB: 200 },
      { id: 'cc-lic-fee', label: 'Challan / Receipt (License Fee)', format: 'pdf', maxKB: 200 },
      { id: 'cc-sec-fee', label: 'Challan / Receipt (Security ₹200/worker)', format: 'pdf', maxKB: 200 },
      { id: 'cc-deed', label: 'Partnership Deed / MoA (If Firm/Co)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-contract-cp',
    name: 'MP Contract Labour (Principal Employer)',
    workType: 'MP Contract Labour PE',
    slots: [
      { id: 'cp-photo', label: 'Passport Photo (Applicant)', format: 'jpg', maxKB: 200 },
      { id: 'cp-id', label: 'ID Proof (Match Form — No Aadhaar)', format: 'pdf', maxKB: 200 },
      { id: 'cp-addr', label: 'Establishment Address Proof', format: 'pdf', maxKB: 200 },
      { id: 'cp-forma', label: 'Signed Form-A', format: 'pdf', maxKB: 200 },
      { id: 'cp-challan', label: 'Challan / Cyber Treasury Receipt', format: 'pdf', maxKB: 200 },
      { id: 'cp-deed', label: 'Partnership Deed / MoA (If Firm/Co)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-bocw',
    name: 'MP BOCW (Construction)',
    workType: 'MP BOCW Construction',
    slots: [
      { id: 'bo-photo', label: 'Passport Photo (Applicant)', format: 'jpg', maxKB: 200 },
      { id: 'bo-id', label: 'ID Proof (Match Form — No Aadhaar)', format: 'pdf', maxKB: 200 },
      { id: 'bo-addr', label: 'Establishment Address Proof', format: 'pdf', maxKB: 200 },
      { id: 'bo-forma', label: 'Signed Form-A', format: 'pdf', maxKB: 200 },
      { id: 'bo-challan', label: 'Challan / Cyber Treasury Receipt', format: 'pdf', maxKB: 200 },
      { id: 'bo-deed', label: 'Partnership Deed / MoA (If Firm/Co)', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'mp-motor',
    name: 'MP Motor Transport',
    workType: 'MP Motor Transport',
    slots: [
      { id: 'mt-photo', label: 'Passport Photo (Applicant)', format: 'jpg', maxKB: 200 },
      { id: 'mt-id', label: 'ID Proof (Match Form — No Aadhaar)', format: 'pdf', maxKB: 200 },
      { id: 'mt-addr', label: 'Establishment Address Proof', format: 'pdf', maxKB: 200 },
      { id: 'mt-rto', label: 'RTO Vehicle RC Certificate', format: 'pdf', maxKB: 500 },
      { id: 'mt-veh', label: 'Vehicle List (Make, Year, Reg No)', format: 'pdf', maxKB: 200 },
      { id: 'mt-forma', label: 'Signed Form-A / Form-4', format: 'pdf', maxKB: 200 },
    ],
  },
  {
    id: 'gst',
    name: 'GST Registration',
    workType: 'GST Registration',
    slots: [
      { id: 'gst-photo', label: 'Owner Photo', format: 'jpg', maxKB: 100 },
      { id: 'gst-pan', label: 'PAN & Aadhaar', format: 'pdf', maxKB: 200 },
      { id: 'gst-bill', label: 'Electricity Bill / NOC', format: 'pdf', maxKB: 500 },
      { id: 'gst-bank', label: 'Bank Cheque / Passbook', format: 'pdf', maxKB: 500 },
    ],
  },
  {
    id: 'solar',
    name: 'Solar Subsidy',
    workType: 'Solar Subsidy',
    slots: [
      { id: 'sol-photo', label: 'Consumer Photo', format: 'jpg', maxKB: 100 },
      { id: 'sol-bill', label: 'Electricity Bill', format: 'pdf', maxKB: 300 },
      { id: 'sol-cheque', label: 'Cancelled Cheque', format: 'jpg', maxKB: 200 },
      { id: 'sol-roof', label: 'Roof / Site Photo', format: 'jpg', maxKB: 300 },
    ],
  },
  {
    id: 'kyc',
    name: 'Bank / Loan KYC',
    workType: 'Bank KYC',
    slots: [
      { id: 'kyc-photo', label: 'Passport Photo', format: 'jpg', maxKB: 50 },
      { id: 'kyc-sign', label: 'Signature', format: 'jpg', maxKB: 30 },
      { id: 'kyc-id', label: 'Aadhaar + PAN', format: 'pdf', maxKB: 300 },
      { id: 'kyc-stmt', label: 'Bank Statement / ITR', format: 'pdf', maxKB: 1024 },
    ],
  },
];

function loadSavedSets(): PortalSetPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_SETS;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

interface PreparedSlotFile {
  file: File;
  previewUrl: string;
  processing?: boolean;
  error?: string;
}

interface PortalSetsViewProps {
  lang: Lang;
  stagedItems: StagedItem[];
  config: DriveConfig;
  isDriveConfigured: boolean;
  initialClientName: string;
  onOpenSetup: () => void;
}

export function PortalSetsView({
  lang,
  stagedItems,
  config,
  isDriveConfigured,
  initialClientName,
  onOpenSetup,
}: PortalSetsViewProps) {
  const isHi = lang === 'hi';
  const [sets, setSets] = useState<PortalSetPreset[]>(loadSavedSets);
  const [activeSetId, setActiveSetId] = useState<string>(sets[0]?.id || 'mp-gumasta-prop');
  const [clientName, setClientName] = useState(initialClientName);
  const [editingSet, setEditingSet] = useState(false);

  const [newSetModal, setNewSetModal] = useState(false);
  const [newSetName, setNewSetName] = useState('');

  // slotId -> PreparedSlotFile
  const [slotFiles, setSlotFiles] = useState<Record<string, PreparedSlotFile>>({});
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [savedFolder, setSavedFolder] = useState<CreatedFolderResult | null>(null);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [sheetSyncNote, setSheetSyncNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_SETS_STORAGE_KEY, JSON.stringify(sets));
    } catch {
      // ignore
    }
  }, [sets]);

  // Pull cloud-saved Sets & Master Sheet URL on mount when Apps Script is connected
  useEffect(() => {
    if (!isDriveConfigured || config.mode !== 'apps_script') return;
    let active = true;
    fetchMasterSheetData(config)
      .then((res) => {
        if (!active) return;
        if (res.sheetUrl) setSheetUrl(res.sheetUrl);
        if (res.sets && res.sets.length > 0) {
          setSets(res.sets);
        }
      })
      .catch(() => {
        // Non-blocking: local sets still work
      });
    return () => {
      active = false;
    };
  }, [config, isDriveConfigured]);

  const handleSyncSetsToSheet = async (setsToSync = sets) => {
    if (!isDriveConfigured || config.mode !== 'apps_script') {
      onOpenSetup();
      return;
    }
    setSyncingSheet(true);
    setSheetSyncNote(null);
    try {
      const res = await syncPortalSetsToSheet(config, setsToSync);
      if (res.needsScriptUpdate) {
        setSheetSyncNote(
          isHi
            ? 'Sheet सिंक के लिए Apps Script को v3 कोड से अपडेट करें।'
            : 'Update Apps Script to v3 to sync sets to Google Sheet.'
        );
      } else {
        if (res.sheetUrl) setSheetUrl(res.sheetUrl);
        setSheetSyncNote(
          isHi ? '✓ सारे सेट Google Sheet में सेव हो गए!' : '✓ All Sets synced to Google Sheet!'
        );
      }
    } catch (err) {
      setSheetSyncNote(err instanceof Error ? err.message : 'Sheet sync failed');
    } finally {
      setSyncingSheet(false);
    }
  };

  const activeSet = sets.find((s) => s.id === activeSetId) || sets[0];

  const processFileForSlot = async (slot: PortalSlot, rawFile: File) => {
    setSlotFiles((prev) => ({
      ...prev,
      [slot.id]: { file: rawFile, previewUrl: '', processing: true },
    }));
    setSavedFolder(null);
    setDriveError(null);

    const safeClient = clientName
      .trim()
      .replace(/[^a-zA-Z0-9\s_-]/g, '')
      .replace(/\s+/g, '_');
    const safeLabel = slot.label
      .trim()
      .replace(/[^a-zA-Z0-9\s_-]/g, '')
      .replace(/\s+/g, '_');
    const outName = safeClient ? `${safeClient}_${safeLabel}` : safeLabel;

    try {
      const res = await convertAndCompressFile({
        file: rawFile,
        outputName: outName,
        targetFormat: slot.format,
        maxKB: slot.maxKB,
      });
      setSlotFiles((prev) => ({
        ...prev,
        [slot.id]: {
          file: res.file,
          previewUrl: res.previewUrl,
          processing: false,
        },
      }));
    } catch (err) {
      setSlotFiles((prev) => ({
        ...prev,
        [slot.id]: {
          file: rawFile,
          previewUrl: '',
          processing: false,
          error: err instanceof Error ? err.message : 'Conversion failed',
        },
      }));
    }
  };

  const handleUpdateSlot = (slotId: string, patch: Partial<PortalSlot>) => {
    setSets((prev) =>
      prev.map((s) =>
        s.id !== activeSet.id
          ? s
          : {
              ...s,
              slots: s.slots.map((sl) => (sl.id === slotId ? { ...sl, ...patch } : sl)),
            }
      )
    );
  };

  const handleAddSlotToActiveSet = () => {
    const newSlot: PortalSlot = {
      id: `slot-${Date.now()}`,
      label: isHi ? 'नया डॉक्यूमेंट' : 'New Document',
      format: 'pdf',
      maxKB: 200,
    };
    setSets((prev) =>
      prev.map((s) => (s.id === activeSet.id ? { ...s, slots: [...s.slots, newSlot] } : s))
    );
  };

  const handleRemoveSlot = (slotId: string) => {
    setSets((prev) =>
      prev.map((s) =>
        s.id === activeSet.id ? { ...s, slots: s.slots.filter((sl) => sl.id !== slotId) } : s
      )
    );
  };

  const handleCreateCustomSet = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSetName.trim();
    if (!clean) return;
    const created: PortalSetPreset = {
      id: `custom-${Date.now()}`,
      name: clean,
      workType: clean,
      isCustom: true,
      slots: [
        { id: `s1-${Date.now()}`, label: 'Photo', format: 'jpg', maxKB: 50 },
        { id: `s2-${Date.now()}`, label: 'ID Document', format: 'pdf', maxKB: 200 },
      ],
    };
    const nextSets = [...sets, created];
    setSets(nextSets);
    setActiveSetId(created.id);
    setNewSetName('');
    setNewSetModal(false);
    setEditingSet(true);
    if (isDriveConfigured && config.mode === 'apps_script') {
      handleSyncSetsToSheet(nextSets);
    }
  };

  const readyEntries = activeSet.slots
    .map((slot) => ({ slot, entry: slotFiles[slot.id] }))
    .filter((x) => x.entry && !x.entry.processing && !x.entry.error);

  const handleDownloadSet = () => {
    for (const { entry } of readyEntries) {
      const url = URL.createObjectURL(entry.file);
      const a = document.createElement('a');
      a.href = url;
      a.download = entry.file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const handleSaveSetToDrive = async () => {
    if (readyEntries.length === 0) return;
    if (!isDriveConfigured) {
      onOpenSetup();
      return;
    }

    setSavingToDrive(true);
    setDriveError(null);
    setSavedFolder(null);
    try {
      let token: string | undefined;
      if (config.mode === 'oauth') {
        token = await requestGoogleAccessToken(config.googleClientId);
      }
      const cName = clientName.trim() || 'Client';
      const pathParts = ['All_Clients', cName, activeSet.workType];
      const folder = await ensureDriveFolderPath(config, pathParts, token);

      const uploadedLinks: string[] = [];
      for (const { entry } of readyEntries) {
        const up = await uploadFileToDrive({
          config,
          folderId: folder.folderId,
          file: entry.file,
          fileName: entry.file.name,
          accessToken: token,
          onProgress: () => {},
        });
        uploadedLinks.push(`${entry.file.name}: ${up.fileUrl}`);
      }

      const logRes = await logUploadToMasterSheet(config, {
        clientName: cName,
        workType: activeSet.name,
        folderPath: folder.fullPath || folder.folderName,
        fileCount: readyEntries.length,
        folderUrl: folder.folderUrl,
        fileNames: readyEntries.map((r) => r.entry.file.name).join(', '),
        fileLinks: uploadedLinks.join('\n'),
      });
      if (logRes.sheetUrl) setSheetUrl(logRes.sheetUrl);

      setSavedFolder(folder);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Failed to save set to Google Drive.');
    } finally {
      setSavingToDrive(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Header Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900 sm:text-xl">
              <Layers className="h-5 w-5 text-teal-600" />
              {isHi
                ? 'अलग-अलग काम के रेडी सेट (Gumasta, GST, Solar, Custom)'
                : 'Portal Document Sets (Auto Format & Exact KB Size)'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {isHi
                ? 'हर काम का अलग फ़ॉर्मेट (JPG / PDF) और फ़िक्स साइज़ (50 KB, 200 KB, 500 KB) — 1 क्लिक में तैयार सेट पाएँ!'
                : 'Select a preset or create your own set — every file auto-converts to exact JPG/PDF and compresses under the KB limit.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingSheet}
              onClick={() => handleSyncSetsToSheet(sets)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {syncingSheet
                ? '...'
                : isHi
                  ? 'सेट Sheet में सेव करें'
                  : 'Save Sets to Sheet'}
            </button>

            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {isHi ? 'Master Sheet खोलें' : 'Open Master Sheet'}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                if (editingSet && isDriveConfigured && config.mode === 'apps_script') {
                  handleSyncSetsToSheet(sets);
                }
                setEditingSet((v) => !v);
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition ${
                editingSet
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editingSet
                ? isHi
                  ? 'एडिटिंग बंद करें'
                  : 'Done Editing'
                : isHi
                  ? 'सेट साइज़ एडिट करें'
                  : 'Edit Set Sizes'}
            </button>

            <button
              type="button"
              onClick={() => setNewSetModal(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 text-xs font-bold text-white hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              {isHi ? 'नया सेट बनाएँ' : 'New Custom Set'}
            </button>
          </div>
        </div>

        {sheetSyncNote && (
          <p className="mt-2 text-xs font-bold text-emerald-700">{sheetSyncNote}</p>
        )}

        {/* Preset Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {sets.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveSetId(s.id);
                setSavedFolder(null);
              }}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition sm:text-sm ${
                activeSet.id === s.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {s.name} ({s.slots.length})
            </button>
          ))}
        </div>

        {/* Client Name Input */}
        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 sm:items-end">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {isHi ? 'क्लाइंट का नाम (फ़ाइलों के नाम व Drive फ़ोल्डर के लिए):' : 'Client Name (for clean file names & Drive folder):'}
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span className="font-medium">{isHi ? 'Drive फ़ोल्डर पाथ:' : 'Drive Folder:'} </span>
            <span className="font-bold text-slate-900">
              📁 All_Clients / {clientName.trim() || 'Client'} / {activeSet.workType}
            </span>
          </div>
        </div>
      </div>

      {/* New Custom Set Quick Form */}
      {newSetModal && (
        <form
          onSubmit={handleCreateCustomSet}
          className="flex flex-col gap-2.5 rounded-2xl border border-teal-200 bg-teal-50/70 p-4 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={newSetName}
            onChange={(e) => setNewSetName(e.target.value)}
            placeholder={
              isHi
                ? 'नए सेट का नाम लिखें (जैसे: Passport, Udyam, Ration Card)...'
                : 'New Set Name (e.g. Passport, Udyam MSME)...'
            }
            className="min-h-[44px] flex-1 rounded-xl border border-teal-300 bg-white px-3.5 text-sm font-semibold outline-none"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-teal-600 px-5 text-xs font-bold text-white hover:bg-teal-700 sm:text-sm"
            >
              {isHi ? 'सेट बनाएँ' : 'Create Set'}
            </button>
            <button
              type="button"
              onClick={() => setNewSetModal(false)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
            >
              {isHi ? 'रद्द' : 'Cancel'}
            </button>
          </div>
        </form>
      )}

      {/* Slots Grid */}
      <div className="grid-auto-cards">
        {activeSet.slots.map((slot) => {
          const entry = slotFiles[slot.id];
          const underLimit = entry && !entry.processing && entry.file.size <= slot.maxKB * 1024;

          return (
            <article
              key={slot.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              {/* Slot Title & Rules */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  {editingSet ? (
                    <input
                      type="text"
                      value={slot.label}
                      onChange={(e) => handleUpdateSlot(slot.id, { label: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                    />
                  ) : (
                    <h3 className="text-sm font-extrabold text-slate-900">{slot.label}</h3>
                  )}

                  {editingSet && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(slot.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {editingSet ? (
                  <div className="mt-2 flex items-center gap-2">
                    <select
                      value={slot.format}
                      onChange={(e) =>
                        handleUpdateSlot(slot.id, { format: e.target.value as TargetFormat })
                      }
                      className="min-h-[36px] rounded-lg border border-slate-300 px-2 text-xs font-bold"
                    >
                      <option value="jpg">JPG</option>
                      <option value="pdf">PDF</option>
                    </select>
                    <div className="flex items-center gap-1">
                      <span className="text-xs text-slate-500">Max</span>
                      <input
                        type="number"
                        min={10}
                        max={10240}
                        value={slot.maxKB}
                        onChange={(e) =>
                          handleUpdateSlot(slot.id, {
                            maxKB: Math.max(10, Number(e.target.value) || 100),
                          })
                        }
                        className="min-h-[36px] w-20 rounded-lg border border-slate-300 px-2 text-xs font-bold"
                      />
                      <span className="text-xs font-semibold text-slate-600">KB</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                      {slot.format === 'jpg' ? (
                        <ImageIcon className="h-3 w-3" />
                      ) : (
                        <FileText className="h-3 w-3" />
                      )}
                      {slot.format.toUpperCase()}
                    </span>
                    <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      Max {slot.maxKB} KB
                    </span>
                  </div>
                )}
              </div>

              {/* Preview / Status Box */}
              {entry ? (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  {entry.processing ? (
                    <p className="py-4 text-center text-xs font-bold text-teal-700">
                      {isHi
                        ? `${slot.format.toUpperCase()} (≤ ${slot.maxKB} KB) में बदल रहे हैं...`
                        : `Converting & compressing ≤ ${slot.maxKB} KB...`}
                    </p>
                  ) : entry.error ? (
                    <p className="text-xs font-semibold text-rose-600">{entry.error}</p>
                  ) : (
                    <>
                      {entry.previewUrl && (
                        <img
                          src={entry.previewUrl}
                          alt={entry.file.name}
                          className="mx-auto h-28 w-full rounded-lg bg-white object-contain p-1"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-bold text-slate-800">{entry.file.name}</span>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-extrabold ${
                            underLimit
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatBytes(entry.file.size)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-xs text-slate-400">
                  {isHi ? 'नीचे से फ़ाइल चुनें' : 'Attach a file below'}
                </div>
              )}

              {/* Actions: Upload File OR Pick from Already-Cropped Files */}
              <div className="space-y-2">
                <div className="flex gap-2">
                  <label className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800">
                    <UploadCloud className="h-3.5 w-3.5" />
                    {isHi ? 'फ़ाइल चुनें' : 'Choose File'}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) processFileForSlot(slot, f);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {entry && (
                    <button
                      type="button"
                      onClick={() =>
                        setSlotFiles((prev) => {
                          const copy = { ...prev };
                          delete copy[slot.id];
                          return copy;
                        })
                      }
                      className="flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 px-2.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Pick directly from Upload & Crop tab */}
                {stagedItems.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const picked = stagedItems.find((it) => it.id === e.target.value);
                      if (picked) processFileForSlot(slot, picked.file);
                    }}
                    className="min-h-[36px] w-full rounded-xl border border-teal-200 bg-teal-50/60 px-2.5 text-xs font-semibold text-teal-900 outline-none"
                  >
                    <option value="">
                      {isHi
                        ? `↑ क्रॉप की हुई फ़ाइल से चुनें (${stagedItems.length})`
                        : `↑ Pick from cropped files (${stagedItems.length})`}
                    </option>
                    {stagedItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({formatBytes(it.file.size)})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </article>
          );
        })}

        {editingSet && (
          <button
            type="button"
            onClick={handleAddSlotToActiveSet}
            className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 p-4 text-sm font-bold text-teal-800 hover:bg-teal-50"
          >
            <Plus className="h-7 w-7" />
            {isHi ? '+ नया डॉक्यूमेंट स्लॉट जोड़ें' : '+ Add Document Slot'}
          </button>
        )}
      </div>

      {driveError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {driveError}
        </div>
      )}

      {savedFolder && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-extrabold text-emerald-950">
                {isHi
                  ? `पूरा ${activeSet.name} सेट Google Drive में सेव हो गया!`
                  : `Complete ${activeSet.name} saved to Google Drive!`}
              </p>
              <p className="text-xs text-emerald-800">
                📁 {savedFolder.fullPath || savedFolder.folderName}
              </p>
            </div>
          </div>
          <a
            href={savedFolder.folderUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 sm:text-sm"
          >
            {isHi ? 'Drive फ़ोल्डर खोलें' : 'Open Drive Folder'}
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      )}

      {/* Bottom Export / Save Set Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-md sm:flex-row sm:items-center sm:p-5">
        <p className="text-xs font-semibold text-slate-600 sm:text-sm">
          {isHi
            ? `तैयार फ़ाइलें: ${readyEntries.length} / ${activeSet.slots.length}`
            : `Ready Files: ${readyEntries.length} / ${activeSet.slots.length}`}
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={readyEntries.length === 0}
            onClick={handleDownloadSet}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
          >
            <Download className="h-4 w-4" />
            {isHi
              ? `पूरा सेट डाउनलोड करें (${readyEntries.length})`
              : `Download Ready Set (${readyEntries.length})`}
          </button>

          <button
            type="button"
            disabled={readyEntries.length === 0 || savingToDrive}
            onClick={handleSaveSetToDrive}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 px-6 text-sm font-extrabold text-white shadow-sm hover:from-teal-700 hover:to-emerald-700 disabled:opacity-50"
          >
            <CloudUpload className="h-5 w-5" />
            {savingToDrive
              ? isHi
                ? 'सेव हो रहा है...'
                : 'Saving Set...'
              : isHi
                ? `Drive में पूरा सेट सेव करें (${readyEntries.length})`
                : `Save Set to Google Drive (${readyEntries.length})`}
          </button>
        </div>
      </div>
    </section>
  );
}
