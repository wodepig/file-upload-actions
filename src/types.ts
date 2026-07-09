export type ReleaseType = 'electron' | 'file';
export type UploadMethod = 'PUT' | 'POST';
export type ElectronPackageType = 'full' | 'delta' | 'blockmap' | 'metadata';

export interface UploadInstruction {
  method: UploadMethod;
  uploadUrl: string;
  objectKey: string;
  storageConfigId?: number | null;
  bucket?: string;
  endpoint?: string | null;
  headers?: Record<string, string>;
  fields?: Record<string, string>;
}

export interface ElectronFileInput {
  platform: string;
  arch: string;
  packageType: ElectronPackageType;
  fileName: string;
  contentType?: string;
}

export interface ElectronUploadTask extends ElectronFileInput {
  upload: UploadInstruction;
}

export interface ElectronPrepareResponse {
  version: {
    id: number;
    version: string;
    channel?: string;
  };
  uploadTasks: ElectronUploadTask[];
}

export interface FilePrepareResponse {
  version: {
    id: number;
    version: string;
    channel?: string;
    environment?: string;
  };
  upload: UploadInstruction;
}

export interface UploadedFileMetadata {
  fileName: string;
  objectKey: string;
  bucket?: string;
  endpoint?: string | null;
  storageConfigId?: number | null;
  size: number;
  sha256?: string;
  sha512?: string;
  mimeType?: string;
}

export interface ElectronUploadedFileMetadata extends UploadedFileMetadata {
  platform: string;
  arch: string;
  packageType: ElectronPackageType;
}

export interface ElectronExtraFile {
  path: string;
  platform?: string;
  arch?: string;
  packageType?: ElectronPackageType;
  contentType?: string;
}

export interface ActionConfig {
  apiBaseUrl: string;
  apiToken: string;
  type: ReleaseType;
  slug: string;
  sourceDir: string;
  outputDir: string;
  fileName?: string;
  version?: string;
  buildNumber?: string;
  channel?: string;
  environment: string;
  publish: boolean;
  releaseNotes?: string;
  storageConfigId?: number;
  visibility: 'signed' | 'public';
  forceUpdate: boolean;
  platform: string;
  arch: string;
  packageType: ElectronPackageType;
  targets?: Array<{ platform: string; arch: string }>;
  electronExtraFiles: ElectronExtraFile[];
  electronAutoDetectFiles: boolean;
}
