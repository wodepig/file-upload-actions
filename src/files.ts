import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import * as glob from '@actions/glob';
import { lookup } from 'mime-types';
import { ElectronExtraFile, ElectronPackageType, UploadedFileMetadata, UploadInstruction } from './types.js';

export function contentType(fileName: string, fallback = 'application/octet-stream'): string {
  return lookup(fileName) || fallback;
}

export async function fileHashes(filePath: string): Promise<{ sha256: string; sha512: string }> {
  const sha256 = createHash('sha256');
  const sha512 = createHash('sha512');

  await new Promise<void>((resolve, reject) => {
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => {
      sha256.update(chunk);
      sha512.update(chunk);
    });
    stream.on('end', resolve);
    stream.on('error', reject);
  });

  return {
    sha256: sha256.digest('hex'),
    sha512: sha512.digest('hex')
  };
}

export async function metadataFor(
  filePath: string,
  upload: UploadInstruction,
  mimeType = contentType(filePath)
): Promise<UploadedFileMetadata> {
  const stats = await stat(filePath);
  const hashes = await fileHashes(filePath);

  return {
    fileName: path.basename(filePath),
    objectKey: upload.objectKey,
    bucket: upload.bucket,
    endpoint: upload.endpoint,
    storageConfigId: upload.storageConfigId,
    size: stats.size,
    sha256: hashes.sha256,
    sha512: hashes.sha512,
    mimeType
  };
}

function inferPackageType(filePath: string): ElectronPackageType {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.blockmap')) {
    return 'blockmap';
  }
  if (lower.endsWith('.yml') || lower.endsWith('.yaml') || lower.endsWith('.json')) {
    return 'metadata';
  }
  if (lower.includes('delta') || lower.endsWith('.diff') || lower.endsWith('.patch')) {
    return 'delta';
  }
  return 'full';
}

export async function autoDetectElectronFiles(
  sourceDir: string,
  platform: string,
  arch: string
): Promise<ElectronExtraFile[]> {
  const patterns = [
    `${sourceDir.replace(/\\/g, '/')}/**/*.blockmap`,
    `${sourceDir.replace(/\\/g, '/')}/**/latest*.yml`,
    `${sourceDir.replace(/\\/g, '/')}/**/latest*.yaml`,
    `${sourceDir.replace(/\\/g, '/')}/**/*delta*`,
    `${sourceDir.replace(/\\/g, '/')}/**/*.patch`,
    `${sourceDir.replace(/\\/g, '/')}/**/*.diff`
  ];
  const globber = await glob.create(patterns.join('\n'), {
    followSymbolicLinks: false,
    matchDirectories: false
  });
  const found = await globber.glob();
  const unique = [...new Set(found.map((item) => path.resolve(item)))];

  return unique.map((filePath) => ({
    path: filePath,
    platform,
    arch,
    packageType: inferPackageType(filePath),
    contentType: contentType(filePath)
  }));
}
