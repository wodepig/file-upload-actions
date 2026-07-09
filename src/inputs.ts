import * as core from '@actions/core';
import { ElectronExtraFile, ElectronPackageType, ReleaseType, ActionConfig } from './types.js';

function optionalInput(name: string): string | undefined {
  const value = core.getInput(name, { required: false }).trim();
  return value.length > 0 ? value : undefined;
}

function booleanInput(name: string): boolean {
  return core.getBooleanInput(name, { required: false });
}

function numberInput(name: string): number | undefined {
  const value = optionalInput(name);
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function parseJsonArray<T>(name: string): T[] | undefined {
  const value = optionalInput(name);
  if (!value) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      throw new Error('not an array');
    }
    return parsed as T[];
  } catch (error) {
    throw new Error(`${name} must be a valid JSON array: ${(error as Error).message}`);
  }
}

function parseTargets(): Array<{ platform: string; arch: string }> | undefined {
  return parseJsonArray<{ platform: string; arch: string }>('targets');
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

function parseElectronExtraFiles(defaultPlatform: string, defaultArch: string): ElectronExtraFile[] {
  const value = optionalInput('electron_extra_files');
  if (!value) {
    return [];
  }

  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    const files = parseJsonArray<ElectronExtraFile>('electron_extra_files') ?? [];
    return files.map((file) => ({
      ...file,
      platform: file.platform ?? defaultPlatform,
      arch: file.arch ?? defaultArch,
      packageType: file.packageType ?? inferPackageType(file.path)
    }));
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((path) => ({
      path,
      platform: defaultPlatform,
      arch: defaultArch,
      packageType: inferPackageType(path)
    }));
}

function releaseType(value: string): ReleaseType {
  if (value === 'electron' || value === 'file') {
    return value;
  }
  throw new Error('type must be either electron or file');
}

function packageType(value: string): ElectronPackageType {
  if (value === 'full' || value === 'delta' || value === 'blockmap' || value === 'metadata') {
    return value;
  }
  throw new Error('package_type must be one of full, delta, blockmap, metadata');
}

export function readConfig(): ActionConfig {
  const platform = core.getInput('platform') || 'win32';
  const arch = core.getInput('arch') || 'x64';

  return {
    apiBaseUrl: core.getInput('api_base_url', { required: true }).replace(/\/+$/, ''),
    apiToken: core.getInput('api_token', { required: true }),
    type: releaseType(core.getInput('type', { required: true })),
    slug: core.getInput('slug', { required: true }),
    sourceDir: core.getInput('source_dir', { required: true }),
    outputDir: core.getInput('output_dir') || '.tmp/releases',
    fileName: optionalInput('file_name'),
    version: optionalInput('version'),
    buildNumber: optionalInput('build_number'),
    channel: optionalInput('channel'),
    environment: core.getInput('environment') || 'prod',
    publish: booleanInput('publish'),
    releaseNotes: optionalInput('release_notes'),
    storageConfigId: numberInput('storage_config_id'),
    visibility: (core.getInput('visibility') || 'signed') as 'signed' | 'public',
    forceUpdate: booleanInput('force_update'),
    platform,
    arch,
    packageType: packageType(core.getInput('package_type') || 'full'),
    targets: parseTargets(),
    electronExtraFiles: parseElectronExtraFiles(platform, arch),
    electronAutoDetectFiles: booleanInput('electron_auto_detect_files')
  };
}
