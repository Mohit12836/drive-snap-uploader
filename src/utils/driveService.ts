import type {
  CreatedFolderResult,
  DriveBrowserItem,
  DriveConfig,
  PortalSetPreset,
  SheetLogRow,
} from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string; error_description?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

/**
 * Google Apps Script v3 bridge:
 * - Google Drive: nested Client/Work folders, file upload, live folder browsing
 * - Google Sheets: auto-creates "SnapDrive_Master_Database" in Drive with
 *   "Client_Uploads_Log" and "Portal_Sets_Config" tabs
 */
export const APPS_SCRIPT_TEMPLATE = `var MASTER_SHEET_NAME = "SnapDrive_Master_Database";

function doGet() {
  return jsonOut({ ok: true, message: "SnapDrive v3 (Drive + Sheets) is LIVE!" });
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.action === "ping") {
      var ss = getOrCreateMasterSheet();
      return jsonOut({ ok: true, message: "SnapDrive v3 connected!", sheetUrl: ss.getUrl() });
    }
    if (data.action === "createFolder") {
      var parent = data.parentFolderId
        ? DriveApp.getFolderById(data.parentFolderId)
        : DriveApp.getRootFolder();
      var folder = getOrCreateChildFolder(parent, data.folderName || ("Documents " + new Date().toISOString().slice(0, 10)));
      return jsonOut({
        ok: true,
        folderId: folder.getId(),
        folderName: folder.getName(),
        folderUrl: folder.getUrl()
      });
    }
    if (data.action === "ensureFolderPath") {
      var curr = data.parentFolderId
        ? DriveApp.getFolderById(data.parentFolderId)
        : DriveApp.getRootFolder();
      var parts = data.pathParts || [];
      for (var i = 0; i < parts.length; i++) {
        var clean = String(parts[i] || "").trim();
        if (clean) curr = getOrCreateChildFolder(curr, clean);
      }
      return jsonOut({
        ok: true,
        folderId: curr.getId(),
        folderName: curr.getName(),
        folderUrl: curr.getUrl(),
        fullPath: parts.join(" / ")
      });
    }
    if (data.action === "listItems") {
      var items = [];
      if (data.query && String(data.query).trim()) {
        var q = String(data.query).trim().replace(/'/g, "\\\\'");
        var fIt = DriveApp.searchFolders("title contains '" + q + "' and trashed = false");
        while (fIt.hasNext() && items.length < 40) {
          var fd = fIt.next();
          items.push({ id: fd.getId(), name: fd.getName(), isFolder: true, mimeType: "application/vnd.google-apps.folder", url: fd.getUrl(), updatedAt: fd.getLastUpdated().toISOString() });
        }
        var docIt = DriveApp.searchFiles("title contains '" + q + "' and trashed = false");
        while (docIt.hasNext() && items.length < 60) {
          var fl = docIt.next();
          items.push({ id: fl.getId(), name: fl.getName(), isFolder: false, mimeType: fl.getMimeType(), url: fl.getUrl(), thumbnailUrl: "https://drive.google.com/thumbnail?id=" + fl.getId() + "&sz=w400", size: fl.getSize(), updatedAt: fl.getLastUpdated().toISOString() });
        }
        return jsonOut({ ok: true, items: items });
      }
      var target = data.folderId ? DriveApp.getFolderById(data.folderId) : DriveApp.getRootFolder();
      var subFolders = target.getFolders();
      while (subFolders.hasNext() && items.length < 80) {
        var sf = subFolders.next();
        items.push({ id: sf.getId(), name: sf.getName(), isFolder: true, mimeType: "application/vnd.google-apps.folder", url: sf.getUrl(), updatedAt: sf.getLastUpdated().toISOString() });
      }
      var files = target.getFiles();
      while (files.hasNext() && items.length < 120) {
        var fi = files.next();
        items.push({ id: fi.getId(), name: fi.getName(), isFolder: false, mimeType: fi.getMimeType(), url: fi.getUrl(), thumbnailUrl: "https://drive.google.com/thumbnail?id=" + fi.getId() + "&sz=w400", size: fi.getSize(), updatedAt: fi.getLastUpdated().toISOString() });
      }
      return jsonOut({ ok: true, items: items, currentFolderName: target.getName(), currentFolderUrl: target.getUrl() });
    }
    if (data.action === "uploadFile") {
      var targetFolder = DriveApp.getFolderById(data.folderId);
      var bytes = Utilities.base64Decode(data.base64Data);
      var blob = Utilities.newBlob(bytes, data.mimeType || "application/octet-stream", data.fileName);
      var file = targetFolder.createFile(blob);
      return jsonOut({
        ok: true,
        fileId: file.getId(),
        fileUrl: file.getUrl()
      });
    }
    if (data.action === "logUpload") {
      var ss = getOrCreateMasterSheet();
      var logSheet = ss.getSheetByName("Client_Uploads_Log");
      logSheet.appendRow([
        new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        data.clientName || "-",
        data.workType || "-",
        data.folderPath || "-",
        Number(data.fileCount || 0),
        data.folderUrl || "",
        data.fileNames || "",
        data.fileLinks || ""
      ]);
      return jsonOut({ ok: true, sheetUrl: ss.getUrl() });
    }
    if (data.action === "saveSets") {
      var ss2 = getOrCreateMasterSheet();
      var setSheet = ss2.getSheetByName("Portal_Sets_Config");
      var lastRow = setSheet.getLastRow();
      if (lastRow > 1) {
        setSheet.getRange(2, 1, lastRow - 1, 5).clearContent();
      }
      var sets = data.sets || [];
      var nowStr = new Date().toISOString();
      var rows = [];
      for (var j = 0; j < sets.length; j++) {
        var st = sets[j];
        rows.push([st.id, st.name, st.workType, JSON.stringify(st.slots || []), nowStr]);
      }
      if (rows.length > 0) {
        setSheet.getRange(2, 1, rows.length, 5).setValues(rows);
      }
      return jsonOut({ ok: true, sheetUrl: ss2.getUrl() });
    }
    if (data.action === "getSheetData") {
      var ss3 = getOrCreateMasterSheet();
      var logS = ss3.getSheetByName("Client_Uploads_Log");
      var setS = ss3.getSheetByName("Portal_Sets_Config");
      var logVals = logS.getDataRange().getValues();
      var records = [];
      for (var r = logVals.length - 1; r >= 1 && records.length < 100; r--) {
        var row = logVals[r];
        if (!row[0] && !row[1]) continue;
        records.push({
          timestamp: String(row[0] || ""),
          clientName: String(row[1] || ""),
          workType: String(row[2] || ""),
          folderPath: String(row[3] || ""),
          fileCount: Number(row[4] || 0),
          folderUrl: String(row[5] || ""),
          fileNames: String(row[6] || ""),
          fileLinks: String(row[7] || "")
        });
      }
      var setVals = setS.getDataRange().getValues();
      var savedSets = [];
      for (var k = 1; k < setVals.length; k++) {
        var sr = setVals[k];
        if (!sr[0]) continue;
        try {
          savedSets.push({
            id: String(sr[0]),
            name: String(sr[1]),
            workType: String(sr[2] || sr[1]),
            slots: JSON.parse(String(sr[3] || "[]"))
          });
        } catch (parseErr) {}
      }
      return jsonOut({
        ok: true,
        sheetUrl: ss3.getUrl(),
        records: records,
        sets: savedSets.length > 0 ? savedSets : null
      });
    }
    return jsonOut({ ok: false, error: "Unknown action" });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function getOrCreateMasterSheet() {
  var existing = DriveApp.getFilesByName(MASTER_SHEET_NAME);
  var ss;
  if (existing.hasNext()) {
    ss = SpreadsheetApp.open(existing.next());
  } else {
    ss = SpreadsheetApp.create(MASTER_SHEET_NAME);
  }
  var logSheet = ss.getSheetByName("Client_Uploads_Log");
  if (!logSheet) {
    var first = ss.getSheets()[0];
    logSheet = first.getName() === "Sheet1" ? first.setName("Client_Uploads_Log") : ss.insertSheet("Client_Uploads_Log");
    logSheet.appendRow(["Date & Time", "Client Name", "Work / Set", "Drive Folder Path", "Files", "Folder Link", "File Names", "File Links"]);
    logSheet.getRange(1, 1, 1, 8).setFontWeight("bold").setBackground("#0f766e").setFontColor("#ffffff");
    logSheet.setFrozenRows(1);
  }
  var setSheet = ss.getSheetByName("Portal_Sets_Config");
  if (!setSheet) {
    setSheet = ss.insertSheet("Portal_Sets_Config");
    setSheet.appendRow(["Set ID", "Set Name", "Work Type", "Slots JSON", "Updated At"]);
    setSheet.getRange(1, 1, 1, 5).setFontWeight("bold").setBackground("#1e293b").setFontColor("#ffffff");
    setSheet.setFrozenRows(1);
  }
  return ss;
}

function getOrCreateChildFolder(parent, name) {
  var existing = parent.getFoldersByName(name);
  if (existing.hasNext()) return existing.next();
  return parent.createFolder(name);
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}`;

/** Extracts a Google Drive Folder ID whether the user pastes a full URL or raw ID. */
export function extractFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

export async function requestGoogleAccessToken(clientId: string): Promise<string> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Google OAuth Client ID is required.');

  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Sign-In script is still loading. Please wait a second and try again.');
  }

  return new Promise((resolve, reject) => {
    const client = window.google!.accounts!.oauth2!.initTokenClient({
      client_id: cleanId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google sign-in cancelled'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function callAppsScript<T>(scriptUrl: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(scriptUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Apps Script returned ${res.status}. Open Apps Script → Deploy → Manage deployments → Edit → set "Who has access" to "Anyone" and click Deploy.`
      );
    }
    throw new Error(`Apps Script HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data.ok) {
    throw new Error(data.error || 'Apps Script returned an error');
  }
  return data as T;
}

export async function testAppsScriptConnection(
  scriptUrl: string
): Promise<{ sheetUrl?: string }> {
  const res = await callAppsScript<{ sheetUrl?: string }>(scriptUrl, { action: 'ping' });
  return { sheetUrl: res.sheetUrl };
}

export async function logUploadToMasterSheet(
  config: DriveConfig,
  payload: {
    clientName: string;
    workType: string;
    folderPath: string;
    fileCount: number;
    folderUrl: string;
    fileNames: string;
    fileLinks: string;
  }
): Promise<{ sheetUrl?: string }> {
  if (config.mode !== 'apps_script' || !config.appsScriptUrl.trim()) return {};
  try {
    const res = await callAppsScript<{ sheetUrl?: string }>(config.appsScriptUrl, {
      action: 'logUpload',
      ...payload,
    });
    return { sheetUrl: res.sheetUrl };
  } catch {
    // Non-blocking: older scripts without logUpload won't fail the Drive upload
    return {};
  }
}

export async function syncPortalSetsToSheet(
  config: DriveConfig,
  sets: PortalSetPreset[]
): Promise<{ sheetUrl?: string; needsScriptUpdate?: boolean }> {
  if (config.mode !== 'apps_script' || !config.appsScriptUrl.trim()) return {};
  try {
    const res = await callAppsScript<{ sheetUrl?: string }>(config.appsScriptUrl, {
      action: 'saveSets',
      sets,
    });
    return { sheetUrl: res.sheetUrl };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Unknown action')) {
      return { needsScriptUpdate: true };
    }
    throw err;
  }
}

export async function fetchMasterSheetData(config: DriveConfig): Promise<{
  sheetUrl?: string;
  records: SheetLogRow[];
  sets: PortalSetPreset[] | null;
  needsScriptUpdate?: boolean;
}> {
  if (config.mode !== 'apps_script' || !config.appsScriptUrl.trim()) {
    return { records: [], sets: null };
  }
  try {
    const res = await callAppsScript<{
      sheetUrl?: string;
      records?: SheetLogRow[];
      sets?: PortalSetPreset[] | null;
    }>(config.appsScriptUrl, { action: 'getSheetData' });
    return {
      sheetUrl: res.sheetUrl,
      records: res.records || [],
      sets: res.sets || null,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Unknown action')) {
      return { records: [], sets: null, needsScriptUpdate: true };
    }
    throw err;
  }
}

async function oauthFindOrCreateFolder(
  token: string,
  name: string,
  parentId?: string
): Promise<CreatedFolderResult> {
  const escaped = name.replace(/'/g, "\\'");
  const parentClause = parentId ? `'${parentId}' in parents and ` : `'root' in parents and `;
  const q = encodeURIComponent(
    `${parentClause}name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=1`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (searchRes.ok) {
    const searchJson = await searchRes.json();
    if (searchJson.files?.length > 0) {
      const f = searchJson.files[0];
      return {
        folderId: f.id,
        folderName: f.name,
        folderUrl: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}`,
      };
    }
  }

  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) metadata.parents = [parentId];

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!createRes.ok) {
    const text = await createRes.text();
    throw new Error(`Failed to create Drive folder (${createRes.status}): ${text}`);
  }
  const json = await createRes.json();
  return {
    folderId: json.id,
    folderName: json.name,
    folderUrl: json.webViewLink || `https://drive.google.com/drive/folders/${json.id}`,
  };
}

export async function createDriveFolder(
  config: DriveConfig,
  folderName: string,
  accessToken?: string
): Promise<CreatedFolderResult> {
  const parentId = extractFolderId(config.parentFolderId);

  if (config.mode === 'apps_script') {
    const res = await callAppsScript<{ folderId: string; folderName: string; folderUrl: string }>(
      config.appsScriptUrl,
      { action: 'createFolder', folderName, parentFolderId: parentId || undefined }
    );
    return {
      folderId: res.folderId,
      folderName: res.folderName,
      folderUrl: res.folderUrl || `https://drive.google.com/drive/folders/${res.folderId}`,
    };
  }

  if (!accessToken) throw new Error('Missing Google access token.');
  return oauthFindOrCreateFolder(accessToken, folderName, parentId || undefined);
}

/**
 * Resolves a multi-level folder path (e.g. ["All_Clients", "Rahul Sharma", "GST Filing"]),
 * reusing existing folders without creating duplicates.
 */
export async function ensureDriveFolderPath(
  config: DriveConfig,
  pathParts: string[],
  accessToken?: string
): Promise<CreatedFolderResult> {
  const cleanParts = pathParts.map((p) => p.trim()).filter(Boolean);
  if (cleanParts.length === 0) {
    return createDriveFolder(config, `Documents ${new Date().toISOString().slice(0, 10)}`, accessToken);
  }

  const parentId = extractFolderId(config.parentFolderId);

  if (config.mode === 'apps_script') {
    try {
      const res = await callAppsScript<{
        folderId: string;
        folderName: string;
        folderUrl: string;
        fullPath?: string;
      }>(config.appsScriptUrl, {
        action: 'ensureFolderPath',
        pathParts: cleanParts,
        parentFolderId: parentId || undefined,
      });
      return {
        folderId: res.folderId,
        folderName: res.folderName,
        folderUrl: res.folderUrl || `https://drive.google.com/drive/folders/${res.folderId}`,
        fullPath: res.fullPath || cleanParts.join(' / '),
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes('Unknown action')) {
        return createDriveFolder(config, cleanParts.join(' - '), accessToken);
      }
      throw err;
    }
  }

  if (!accessToken) throw new Error('Missing Google access token.');

  let currentParent = parentId || undefined;
  let lastResult: CreatedFolderResult | null = null;
  for (const part of cleanParts) {
    lastResult = await oauthFindOrCreateFolder(accessToken, part, currentParent);
    currentParent = lastResult.folderId;
  }
  return {
    ...lastResult!,
    fullPath: cleanParts.join(' / '),
  };
}

export async function listDriveItems(
  config: DriveConfig,
  options: { folderId?: string; query?: string },
  accessToken?: string
): Promise<{
  items: DriveBrowserItem[];
  currentFolderName?: string;
  currentFolderUrl?: string;
  needsScriptUpdate?: boolean;
}> {
  const rootFallbackId = extractFolderId(config.parentFolderId);
  const targetFolderId = options.folderId || rootFallbackId || undefined;

  if (config.mode === 'apps_script') {
    try {
      const res = await callAppsScript<{
        items: DriveBrowserItem[];
        currentFolderName?: string;
        currentFolderUrl?: string;
      }>(config.appsScriptUrl, {
        action: 'listItems',
        folderId: targetFolderId,
        query: options.query?.trim() || undefined,
      });
      return {
        items: res.items || [],
        currentFolderName: res.currentFolderName,
        currentFolderUrl: res.currentFolderUrl,
      };
    } catch (err) {
      if (err instanceof Error && err.message.includes('Unknown action')) {
        return { items: [], needsScriptUpdate: true };
      }
      throw err;
    }
  }

  if (!accessToken) throw new Error('Missing Google access token.');

  let q = 'trashed = false';
  if (options.query?.trim()) {
    const escaped = options.query.trim().replace(/'/g, "\\'");
    q = `name contains '${escaped}' and trashed = false`;
  } else if (targetFolderId) {
    q = `'${targetFolderId}' in parents and trashed = false`;
  } else {
    q = `'root' in parents and trashed = false`;
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=folder,modifiedTime desc&pageSize=80&fields=files(id,name,mimeType,webViewLink,thumbnailLink,modifiedTime,size)`;

  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Failed to list Drive items (${res.status}): ${txt}`);
  }
  const data = await res.json();
  const items: DriveBrowserItem[] = (data.files || []).map(
    (f: {
      id: string;
      name: string;
      mimeType: string;
      webViewLink?: string;
      thumbnailLink?: string;
      modifiedTime?: string;
      size?: string;
    }) => ({
      id: f.id,
      name: f.name,
      isFolder: f.mimeType === 'application/vnd.google-apps.folder',
      mimeType: f.mimeType,
      url:
        f.webViewLink ||
        (f.mimeType === 'application/vnd.google-apps.folder'
          ? `https://drive.google.com/drive/folders/${f.id}`
          : `https://drive.google.com/file/d/${f.id}/view`),
      thumbnailUrl: f.thumbnailLink || `https://drive.google.com/thumbnail?id=${f.id}&sz=w400`,
      updatedAt: f.modifiedTime,
      size: f.size ? Number(f.size) : undefined,
    })
  );

  return { items };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function uploadFileToDrive(params: {
  config: DriveConfig;
  folderId: string;
  file: File;
  fileName: string;
  accessToken?: string;
  onProgress: (pct: number) => void;
}): Promise<{ fileId: string; fileUrl: string }> {
  const { config, folderId, file, fileName, accessToken, onProgress } = params;
  const mimeType = file.type || 'application/octet-stream';

  if (config.mode === 'apps_script') {
    onProgress(15);
    const base64Data = await fileToBase64(file);
    onProgress(55);
    const res = await callAppsScript<{ fileId: string; fileUrl: string }>(config.appsScriptUrl, {
      action: 'uploadFile',
      folderId,
      fileName,
      mimeType,
      base64Data,
    });
    onProgress(100);
    return {
      fileId: res.fileId,
      fileUrl: res.fileUrl || `https://drive.google.com/file/d/${res.fileId}/view`,
    };
  }

  if (!accessToken) throw new Error('Missing Google access token.');

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: fileName,
        parents: [folderId],
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`Drive upload init failed (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) throw new Error('Drive did not return resumable upload Location header.');

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        try {
          const parsed = JSON.parse(xhr.responseText);
          resolve({
            fileId: parsed.id,
            fileUrl: parsed.webViewLink || `https://drive.google.com/file/d/${parsed.id}/view`,
          });
        } catch {
          resolve({ fileId: '', fileUrl: `https://drive.google.com/drive/folders/${folderId}` });
        }
      } else {
        reject(new Error(`Drive upload failed (${xhr.status}): ${xhr.responseText}`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to Google Drive.'));
    xhr.send(file);
  });
}
