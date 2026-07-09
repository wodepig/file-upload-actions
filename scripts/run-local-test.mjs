import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMockCiServer } from './mock-ci-server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

async function loadDotEnv() {
  if (!existsSync(envPath)) {
    return {};
  }

  const content = await readFile(envPath, 'utf8');
  const values = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const equalsIndex = line.indexOf('=');
    if (equalsIndex === -1) {
      continue;
    }

    const key = line.slice(0, equalsIndex).trim();
    const value = stripQuotes(line.slice(equalsIndex + 1));
    values[key] = value;
  }
  return values;
}

function envValue(env, name, fallback = '') {
  const value = env[name];
  return value === undefined || value === '' ? fallback : value;
}

function envBool(env, name, fallback = false) {
  const value = envValue(env, name);
  if (!value) {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function parseArgs(argv, dotEnv) {
  const args = {
    useMockServer: envBool(dotEnv, 'LOCAL_TEST_USE_MOCK_SERVER', true),
    apiBaseUrl: envValue(dotEnv, 'LOCAL_TEST_API_BASE_URL'),
    apiToken: envValue(dotEnv, 'LOCAL_TEST_API_TOKEN', 'local-token'),
    type: envValue(dotEnv, 'LOCAL_TEST_TYPE', 'file'),
    sourceDir: envValue(dotEnv, 'LOCAL_TEST_SOURCE_DIR'),
    slug: envValue(dotEnv, 'LOCAL_TEST_SLUG'),
    version: envValue(dotEnv, 'LOCAL_TEST_VERSION', ''),
    channel: envValue(dotEnv, 'LOCAL_TEST_CHANNEL'),
    keep: envBool(dotEnv, 'LOCAL_TEST_KEEP', false),
    environment: envValue(dotEnv, 'LOCAL_TEST_ENVIRONMENT', 'prod'),
    publish: envValue(dotEnv, 'LOCAL_TEST_PUBLISH', 'true'),
    releaseNotes: envValue(dotEnv, 'LOCAL_TEST_RELEASE_NOTES', 'local mock release'),
    outputDir: envValue(dotEnv, 'LOCAL_TEST_OUTPUT_DIR', '.tmp/local-test/releases'),
    fileName: envValue(dotEnv, 'LOCAL_TEST_FILE_NAME'),
    visibility: envValue(dotEnv, 'LOCAL_TEST_VISIBILITY', 'signed'),
    storageConfigId: envValue(dotEnv, 'LOCAL_TEST_STORAGE_CONFIG_ID'),
    buildNumber: envValue(dotEnv, 'LOCAL_TEST_BUILD_NUMBER'),
    forceUpdate: envValue(dotEnv, 'LOCAL_TEST_FORCE_UPDATE', 'false'),
    platform: envValue(dotEnv, 'LOCAL_TEST_PLATFORM', 'win32'),
    arch: envValue(dotEnv, 'LOCAL_TEST_ARCH', 'x64'),
    packageType: envValue(dotEnv, 'LOCAL_TEST_PACKAGE_TYPE', 'full'),
    targets: envValue(dotEnv, 'LOCAL_TEST_TARGETS'),
    electronAutoDetectFiles: envValue(dotEnv, 'LOCAL_TEST_ELECTRON_AUTO_DETECT_FILES', 'true'),
    electronExtraFiles: envValue(dotEnv, 'LOCAL_TEST_ELECTRON_EXTRA_FILES')
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--type') args.type = argv[++index];
    else if (arg === '--source-dir') args.sourceDir = argv[++index];
    else if (arg === '--slug') args.slug = argv[++index];
    else if (arg === '--version') args.version = argv[++index];
    else if (arg === '--channel') args.channel = argv[++index];
    else if (arg === '--api-base-url') args.apiBaseUrl = argv[++index];
    else if (arg === '--api-token') args.apiToken = argv[++index];
    else if (arg === '--real-api') args.useMockServer = false;
    else if (arg === '--mock-api') args.useMockServer = true;
    else if (arg === '--keep') args.keep = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }

  if (args.type !== 'file' && args.type !== 'electron') {
    throw new Error('--type must be file or electron');
  }

  args.slug ||= args.type === 'electron' ? 'local-electron-app' : 'local-file-project';
  args.channel ||= args.type === 'electron' ? 'latest' : 'stable';
  args.outputDir = path.resolve(root, args.outputDir);
  args.fileName ||= `${args.slug}-${args.version}.zip`;

  if (!args.useMockServer && !args.apiBaseUrl) {
    throw new Error('LOCAL_TEST_API_BASE_URL is required when LOCAL_TEST_USE_MOCK_SERVER=false');
  }

  return args;
}

function printHelp() {
  console.log(`
Usage:
  npm run test:local -- [options]

Options:
  --type file|electron       Release type. Default: file
  --source-dir <dir>         Directory to package. Default: generated sample directory
  --slug <slug>              App/file slug. Default depends on type
  --version <version>        Version sent to prepare/complete. Default: 1.2.3
  --channel <channel>        Channel. Default: stable for file, latest for electron
  --real-api                 Use LOCAL_TEST_API_BASE_URL instead of the mock server
  --mock-api                 Force the built-in mock server
  --keep                     Keep generated sample files and output

Examples:
  npm run test:local
  npm run test:local -- --type electron
  npm run test:local -- --type file --source-dir ./dist/resources --slug resource-pack

Config:
  Copy .env.example to .env and edit LOCAL_TEST_* values.
  Command line options override .env values.
`);
}

async function prepareSampleSource(args) {
  if (args.sourceDir) {
    return path.resolve(root, args.sourceDir);
  }

  const sampleDir = path.join(root, '.tmp', 'local-test', args.type, 'source');
  await rm(sampleDir, { recursive: true, force: true });
  await mkdir(sampleDir, { recursive: true });
  await writeFile(path.join(sampleDir, 'hello.txt'), `local ${args.type} test\n`, 'utf8');
  await mkdir(path.join(sampleDir, 'nested'), { recursive: true });
  await writeFile(path.join(sampleDir, 'nested', 'payload.json'), JSON.stringify({ ok: true }, null, 2), 'utf8');

  if (args.type === 'electron') {
    await writeFile(path.join(sampleDir, 'latest.yml'), 'version: 1.2.3\npath: app.zip\n', 'utf8');
    await writeFile(path.join(sampleDir, 'app.zip.blockmap'), 'mock blockmap\n', 'utf8');
  }

  return sampleDir;
}

function actionEnv(args, baseUrl, sourceDir, outputFile) {
  const env = {
    ...process.env,
    INPUT_API_BASE_URL: baseUrl,
    INPUT_API_TOKEN: args.apiToken,
    INPUT_TYPE: args.type,
    INPUT_SLUG: args.slug,
    INPUT_SOURCE_DIR: sourceDir,
    INPUT_VERSION: args.version,
    INPUT_CHANNEL: args.channel,
    INPUT_ENVIRONMENT: args.environment,
    INPUT_PUBLISH: args.publish,
    INPUT_RELEASE_NOTES: args.releaseNotes,
    INPUT_OUTPUT_DIR: args.outputDir,
    INPUT_FILE_NAME: args.fileName,
    INPUT_VISIBILITY: args.visibility,
    INPUT_STORAGE_CONFIG_ID: args.storageConfigId,
    INPUT_BUILD_NUMBER: args.buildNumber,
    INPUT_FORCE_UPDATE: args.forceUpdate,
    INPUT_PLATFORM: args.platform,
    INPUT_ARCH: args.arch,
    INPUT_PACKAGE_TYPE: args.packageType,
    INPUT_ELECTRON_AUTO_DETECT_FILES: args.type === 'electron' ? args.electronAutoDetectFiles : 'false',
    INPUT_ELECTRON_EXTRA_FILES: args.electronExtraFiles,
    GITHUB_RUN_NUMBER: '1',
    GITHUB_OUTPUT: outputFile
  };

  if (args.type === 'electron' && args.targets) {
    env.INPUT_TARGETS = args.targets;
  }

  return env;
}

function runAction(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'dist', 'index.js')], {
      cwd: root,
      env,
      stdio: 'inherit'
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Action exited with code ${code}`));
    });
  });
}

async function main() {
  const dotEnv = await loadDotEnv();
  const args = parseArgs(process.argv.slice(2), dotEnv);
  if (args.help) {
    printHelp();
    return;
  }

  if (!existsSync(path.join(root, 'dist', 'index.js'))) {
    throw new Error('dist/index.js does not exist. Run npm run build first.');
  }

  const sourceDir = await prepareSampleSource(args);
  const outputFile = path.join(root, '.tmp', 'local-test', args.type, 'github-output.txt');
  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, '', 'utf8');

  const mock = args.useMockServer ? createMockCiServer() : undefined;
  const { baseUrl } = mock ? await mock.listen() : { baseUrl: args.apiBaseUrl.replace(/\/+$/, '') };
  console.log(`${mock ? 'Mock' : 'Real'} CI/CD API: ${baseUrl}`);
  console.log(`Source dir: ${sourceDir}`);

  try {
    await runAction(actionEnv(args, baseUrl, sourceDir, outputFile));

    const outputs = await readFile(outputFile, 'utf8');
    console.log('\nGitHub output file:');
    console.log(outputs.trim() || '(empty)');
    if (mock) {
      console.log(`\nMock uploaded objects: ${mock.uploads.size}`);
      console.log(`Mock completed releases: ${mock.releases.length}`);
      console.log(JSON.stringify(mock.releases.at(-1), null, 2));
    }
  } finally {
    if (mock) {
      await mock.close();
    }
    if (!args.keep && !args.sourceDir) {
      await rm(path.join(root, '.tmp', 'local-test', args.type, 'source'), { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exitCode = 1;
});
