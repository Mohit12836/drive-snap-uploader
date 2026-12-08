import { useState } from 'react';
import { Check, Copy, ExternalLink, KeyRound, Sparkles, X } from 'lucide-react';
import type { DriveConfig, Lang } from '../types';
import { APPS_SCRIPT_TEMPLATE, testAppsScriptConnection } from '../utils/driveService';

interface DriveSetupModalProps {
  open: boolean;
  config: DriveConfig;
  lang: Lang;
  onClose: () => void;
  onSave: (next: DriveConfig) => void;
}

export function DriveSetupModal({ open, config, lang, onClose, onSave }: DriveSetupModalProps) {
  const [draft, setDraft] = useState<DriveConfig>(config);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    msg: string;
    sheetUrl?: string;
  } | null>(null);

  if (!open) return null;

  const isHi = lang === 'hi';

  const handleCopy = async () => {
    await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAppsScriptConnection(draft.appsScriptUrl);
      setTestResult({
        ok: true,
        msg: isHi
          ? 'कनेक्शन सफल! Google Drive और Master Sheet दोनों तैयार हैं।'
          : 'Connected! Google Drive & Master Sheet are ready.',
        sheetUrl: res.sheetUrl,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Connection failed',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isHi ? 'Google Drive कनेक्ट करें (1-बार सेटअप)' : 'Connect Google Drive (One-Time Setup)'}
            </h2>
            <p className="text-xs text-slate-500">
              {isHi
                ? 'सिर्फ 2 मिनट में अपने Google Drive को इस टूल से जोड़ें'
                : 'Choose the 2-minute Apps Script bridge (easiest) or Google OAuth Client ID'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 p-3 sm:px-5">
          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, mode: 'apps_script' }))}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition sm:text-sm ${
              draft.mode === 'apps_script'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-white text-slate-700 ring-1 ring-slate-200'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            {isHi ? 'आसान Apps Script (बिना Cloud)' : 'Easy Apps Script (Recommended)'}
          </button>

          <button
            type="button"
            onClick={() => setDraft((d) => ({ ...d, mode: 'oauth' }))}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition sm:text-sm ${
              draft.mode === 'oauth'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-white text-slate-700 ring-1 ring-slate-200'
            }`}
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            {isHi ? 'Google OAuth Client ID' : 'Google Sign-In (OAuth)'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
          {draft.mode === 'apps_script' ? (
            <>
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-xs leading-relaxed text-teal-950 sm:text-sm">
                <p className="font-bold">
                  {isHi ? '3 आसान स्टेप में कनेक्ट करें:' : 'Connect in 3 simple steps (100% Free, No Google Cloud):'}
                </p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                  <li>
                    {isHi ? 'खोलें: ' : 'Open '}
                    <a
                      href="https://script.google.com/home/start"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 underline"
                    >
                      script.google.com <ExternalLink className="h-3 w-3" />
                    </a>{' '}
                    → <strong>New Project</strong>
                  </li>
                  <li>
                    {isHi
                      ? 'नीचे वाला कोड कॉपी करके वहाँ पेस्ट करें और Save करें।'
                      : 'Copy the code below, paste it into the editor, and click Save.'}
                  </li>
                  <li>
                    <strong>Deploy → New deployment → Web app</strong> → Execute as: <strong>Me</strong> → Who has access: <strong>Anyone</strong> (<em>not</em> &quot;Only myself&quot; or &quot;Anyone with Google account&quot;) → Copy URL and paste below!
                  </li>
                </ol>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">Google Apps Script Code</span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? (isHi ? 'कॉपी हो गया!' : 'Copied!') : (isHi ? 'कोड कॉपी करें' : 'Copy Script')}
                  </button>
                </div>
                <pre className="max-h-36 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-200">
                  {APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  {isHi ? 'Apps Script Web App URL पेस्ट करें:' : 'Paste Apps Script Web App URL'}
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="url"
                    value={draft.appsScriptUrl}
                    onChange={(e) => setDraft((d) => ({ ...d, appsScriptUrl: e.target.value }))}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                  />
                  <button
                    type="button"
                    disabled={!draft.appsScriptUrl.trim() || testing}
                    onClick={handleTest}
                    className="min-h-[44px] rounded-xl bg-slate-800 px-4 text-xs font-bold text-white transition hover:bg-slate-900 disabled:opacity-50"
                  >
                    {testing ? '...' : isHi ? 'टेस्ट करें' : 'Test Link'}
                  </button>
                </div>
                {testResult && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <p
                      className={`text-xs font-semibold ${
                        testResult.ok ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {testResult.msg}
                    </p>
                    {testResult.sheetUrl && (
                      <a
                        href={testResult.sheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 underline"
                      >
                        Open Master Sheet <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                {isHi
                  ? 'Google Cloud Console से अपना Web OAuth Client ID डालें (Authorized JavaScript origin में इस वेबसाइट का URL जोड़ें)।'
                  : 'Paste your Google Cloud Web OAuth Client ID. Make sure this site origin is added under Authorized JavaScript Origins.'}
              </p>
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">Google OAuth Client ID</label>
                <input
                  type="text"
                  value={draft.googleClientId}
                  onChange={(e) => setDraft((d) => ({ ...d, googleClientId: e.target.value }))}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>
          )}

          {/* Optional Parent Folder */}
          <div className="border-t border-slate-200 pt-3">
            <label className="mb-1 block text-xs font-bold text-slate-700">
              {isHi
                ? 'पैरेंट फ़ोल्डर (वैकल्पिक — खाली छोड़ने पर My Drive में नया फ़ोल्डर बनेगा)'
                : 'Parent Folder Link or ID (Optional — leave blank for My Drive root)'}
            </label>
            <input
              type="text"
              value={draft.parentFolderId}
              onChange={(e) => setDraft((d) => ({ ...d, parentFolderId: e.target.value }))}
              placeholder="https://drive.google.com/drive/folders/... (optional)"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 px-5 py-3.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {isHi ? 'बंद करें' : 'Close'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[44px] rounded-xl bg-teal-600 px-6 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
          >
            {isHi ? 'सेटिंग्स सेव करें' : 'Save Connection'}
          </button>
        </div>
      </div>
    </div>
  );
}
