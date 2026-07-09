import * as core from '@actions/core';
import path from 'node:path';
import { zipDirectory } from './archive.js';
import { CiCdClient, uploadObject } from './client.js';
import { autoDetectElectronFiles, contentType, metadataFor } from './files.js';
import { readConfig } from './inputs.js';
import {
  ActionConfig,
  ElectronFileInput,
  ElectronPrepareResponse,
  ElectronUploadedFileMetadata,
  ElectronUploadTask,
  FilePrepareResponse
} from './types.js';

function defaultZipName(config: ActionConfig): string {
  const versionPart = config.version || process.env.GITHUB_RUN_NUMBER || Date.now().toString();
  return `${config.slug}-${versionPart}.zip`;
}

function compactObject<T extends Record<string, unknown>>(object: T): Partial<T> {
  return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined && value !== '')) as Partial<T>;
}

async function runFileRelease(config: ActionConfig, client: CiCdClient, artifactPath: string): Promise<void> {
  const fileName = path.basename(artifactPath);
  const mimeType = contentType(fileName, 'application/zip');
  const prepareBody = compactObject({
    version: config.version,
    channel: config.channel,
    environment: config.environment,
    releaseNotes: config.releaseNotes,
    visibility: config.visibility,
    fileName,
    contentType: mimeType,
    storageConfigId: config.storageConfigId
  });

  core.info('Preparing normal file release');
  const prepared = await client.postJson<FilePrepareResponse>(
    `/api/ci/files/${encodeURIComponent(config.slug)}/releases/prepare`,
    prepareBody
  );

  core.info(`Uploading ${fileName}`);
  await uploadObject(artifactPath, prepared.upload);
  const uploaded = await metadataFor(artifactPath, prepared.upload, mimeType);
  const { sha512: _sha512, ...completeFile } = uploaded;

  const completeBody = compactObject({
    version: config.version ?? prepared.version.version,
    channel: config.channel ?? prepared.version.channel,
    environment: config.environment,
    publish: config.publish,
    file: completeFile
  });

  core.info('Completing normal file release');
  const completed = await client.postJson<{ version: { id: number; version: string }; published: unknown }>(
    `/api/ci/files/${encodeURIComponent(config.slug)}/releases/complete`,
    completeBody
  );

  core.setOutput('version_id', completed.version.id.toString());
  core.setOutput('version', completed.version.version);
  core.setOutput('published', completed.published ? 'true' : 'false');
}

async function runElectronRelease(config: ActionConfig, client: CiCdClient, artifactPath: string): Promise<void> {
  const autoDetectedFiles = config.electronAutoDetectFiles
    ? await autoDetectElectronFiles(config.sourceDir, config.platform, config.arch)
    : [];

  const allExtraFiles = [...config.electronExtraFiles, ...autoDetectedFiles];
  const primaryFile: ElectronFileInput = {
    platform: config.platform,
    arch: config.arch,
    packageType: config.packageType,
    fileName: path.basename(artifactPath),
    contentType: contentType(artifactPath, 'application/zip')
  };
  const files: ElectronFileInput[] = [
    primaryFile,
    ...allExtraFiles.map((file) => ({
      platform: file.platform ?? config.platform,
      arch: file.arch ?? config.arch,
      packageType: file.packageType ?? 'delta',
      fileName: path.basename(file.path),
      contentType: file.contentType ?? contentType(file.path)
    }))
  ];

  const prepareBody = compactObject({
    version: config.version,
    buildNumber: config.buildNumber,
    channel: config.channel,
    forceUpdate: config.forceUpdate,
    releaseNotes: config.releaseNotes,
    storageConfigId: config.storageConfigId,
    files
  });

  core.info(`Preparing Electron release with ${files.length} file(s)`);
  const prepared = await client.postJson<ElectronPrepareResponse>(
    `/api/ci/apps/${encodeURIComponent(config.slug)}/releases/prepare`,
    prepareBody
  );

  const uploadSources = new Map<string, string>([[primaryFile.fileName, artifactPath]]);
  for (const extra of allExtraFiles) {
    uploadSources.set(path.basename(extra.path), extra.path);
  }

  const uploadedFiles: ElectronUploadedFileMetadata[] = [];
  for (const task of prepared.uploadTasks) {
    const sourcePath = uploadSources.get(task.fileName);
    if (!sourcePath) {
      throw new Error(`No local source file found for upload task: ${task.fileName}`);
    }

    core.info(`Uploading ${task.packageType} package ${task.fileName}`);
    await uploadObject(sourcePath, task.upload);
    const uploaded = await metadataFor(sourcePath, task.upload, task.contentType ?? contentType(sourcePath));
    uploadedFiles.push({
      ...uploaded,
      platform: task.platform,
      arch: task.arch,
      packageType: task.packageType
    });
  }

  const completeBody = compactObject({
    version: config.version ?? prepared.version.version,
    channel: config.channel ?? prepared.version.channel,
    publish: config.publish,
    targets: config.targets,
    files: uploadedFiles
  });

  core.info('Completing Electron release');
  const completed = await client.postJson<{ version: { id: number; version: string }; published: unknown }>(
    `/api/ci/apps/${encodeURIComponent(config.slug)}/releases/complete`,
    completeBody
  );

  core.setOutput('version_id', completed.version.id.toString());
  core.setOutput('version', completed.version.version);
  core.setOutput('published', completed.published ? 'true' : 'false');
}

async function main(): Promise<void> {
  const config = readConfig();
  core.setSecret(config.apiBaseUrl);
  core.setSecret(config.apiToken);

  const fileName = config.fileName || defaultZipName(config);
  const artifactPath = await zipDirectory(config.sourceDir, config.outputDir, fileName);
  const client = new CiCdClient(config);

  core.setOutput('artifact_path', artifactPath);
  core.info(`Created archive ${artifactPath}`);

  if (config.type === 'file') {
    await runFileRelease(config, client, artifactPath);
    return;
  }

  await runElectronRelease(config, client, artifactPath);
}

main().catch((error) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
