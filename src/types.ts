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
}

export type Lang = 'en' | 'hi';
