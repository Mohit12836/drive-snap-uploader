export type FileKind = 'image' | 'pdf' | 'doc';

export type UploadStatus = 'idle' | 'uploading' | 'done' | 'error';

export interface StagedItem {
  id: string;
  file: File;
  originalFile: File;
  name: string;
  kind: FileKind;
  previewUrl: string | null;
  pdfPageCount?: number;
  cropped: boolean;
  uploadStatus: UploadStatus;
  uploadProgress: number;
  driveFileId?: string;
  driveWebLink?: string;
  errorMessage?: string;
}

export type DriveMode = 'apps_script' | 'oauth';

export interface DriveConfig {
  mode: DriveMode;
  appsScriptUrl: string;
  googleClientId: string;
  parentFolderId: string;
}

export interface CreatedFolderResult {
  folderId: string;
  folderName: string;
  folderUrl: string;
  fullPath?: string;
}

export type OrganizationStyle = 'client_first' | 'work_first' | 'single' | 'existing';

export interface DriveBrowserItem {
  id: string;
  name: string;
  isFolder: boolean;
  mimeType: string;
  url: string;
  thumbnailUrl?: string;
  updatedAt?: string;
  size?: number;
}

export interface SavedFileRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  folderPath: string;
  folderUrl: string;
  fileUrl: string;
  thumbnailDataUrl?: string;
  savedAt: string;
}

export type TargetFormat = 'jpg' | 'pdf';

export interface PortalSlot {
  id: string;
  label: string;
  format: TargetFormat;
  maxKB: number;
}

export interface PortalSetPreset {
  id: string;
  name: string;
  workType: string;
  slots: PortalSlot[];
  isCustom?: boolean;
}

export interface SheetLogRow {
  timestamp: string;
  clientName: string;
  workType: string;
  folderPath: string;
  fileCount: number;
  folderUrl: string;
  fileNames: string;
  fileLinks: string;
}

export type Lang = 'en' | 'hi';
