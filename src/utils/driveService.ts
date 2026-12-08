import type { CreatedFolderResult, DriveConfig } from '../types';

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
 * Ready-to-copy Google Apps Script bridge so users can connect Drive in 2 minutes
 * without creating a Google Cloud Console project.
 */
export const APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.action === "ping") {
      return jsonOut({ ok: true, message: "SnapDrive connected!" });
    }
    if (data.action === "createFolder") {
      var parent = data.parentFolderId
        ? DriveApp.getFolderById(data.parentFolderId)
        : DriveApp.getRootFolder();
      var folder = parent.createFolder(data.folderName || ("Documents " + new Date().toISOString().slice(0, 10)));
      return jsonOut({
        ok: true,
        folderId: folder.getId(),
        folderName: folder.getName(),
        folderUrl: folder.getUrl()
      });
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
    return jsonOut({ ok: false, error: "Unknown action" });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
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

export async function testAppsScriptConnection(scriptUrl: string): Promise<void> {
  await callAppsScript(scriptUrl, { action: 'ping' });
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

  const metadata: Record<string, unknown> = {
    name: folderName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) metadata.parents = [parentId];

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to create Drive folder (${res.status}): ${text}`);
  }
  const json = await res.json();
  return {
    folderId: json.id,
    folderName: json.name,
    folderUrl: json.webViewLink || `https://drive.google.com/drive/folders/${json.id}`,
  };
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

  // Resumable upload session supports large PDFs/documents cleanly with live progress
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
