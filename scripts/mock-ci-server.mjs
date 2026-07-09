import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const uploads = new Map();
const releases = [];
let versionId = 1000;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function json(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

function authOk(req) {
  return req.headers.authorization === `Bearer ${process.env.MOCK_CI_TOKEN || 'local-token'}`;
}

function uploadInstruction(req, fileName, contentType) {
  const objectKey = `mock/${randomUUID()}/${fileName}`;
  return {
    method: 'PUT',
    uploadUrl: `http://${req.headers.host}/upload/${encodeURIComponent(objectKey)}`,
    objectKey,
    storageConfigId: 1,
    bucket: 'mock-bucket',
    endpoint: `http://${req.headers.host}`,
    headers: {
      'Content-Type': contentType || 'application/octet-stream'
    }
  };
}

async function handlePrepare(req, res, kind, slug) {
  const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
  const id = ++versionId;
  const version = body.version || '0.0.1';
  const channel = body.channel || (kind === 'file' ? 'stable' : 'latest');

  if (kind === 'file') {
    if (!body.fileName) {
      return json(res, 400, { statusMessage: 'fileName is required' });
    }

    return json(res, 200, {
      project: {
        id: 1,
        name: slug,
        slug,
        defaultChannel: channel,
        enabled: true
      },
      version: {
        id,
        fileProjectId: 1,
        version,
        channel,
        environment: body.environment || 'prod',
        status: 'draft',
        visibility: body.visibility || 'signed',
        releaseNotes: body.releaseNotes || ''
      },
      upload: uploadInstruction(req, body.fileName, body.contentType)
    });
  }

  const files = Array.isArray(body.files) ? body.files : [];
  if (files.length === 0) {
    return json(res, 400, { statusMessage: 'files is required' });
  }

  return json(res, 200, {
    app: {
      id: 1,
      name: slug,
      slug,
      defaultChannel: channel,
      enabled: true
    },
    version: {
      id,
      appId: 1,
      version,
      versionNormalized: version,
      buildNumber: body.buildNumber || '',
      channel,
      status: 'draft',
      forceUpdate: Boolean(body.forceUpdate),
      releaseNotes: body.releaseNotes || ''
    },
    uploadTasks: files.map((file) => ({
      ...file,
      contentType: file.contentType || 'application/octet-stream',
      upload: uploadInstruction(req, file.fileName, file.contentType)
    }))
  });
}

async function handleComplete(req, res, kind, slug) {
  const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
  const id = body.versionId || ++versionId;
  const version = body.version || '0.0.1';
  const channel = body.channel || (kind === 'file' ? 'stable' : 'latest');

  if (kind === 'file') {
    const file = body.file;
    if (!file?.objectKey || !uploads.has(file.objectKey)) {
      return json(res, 400, { statusMessage: `missing uploaded object: ${file?.objectKey}` });
    }

    const uploaded = uploads.get(file.objectKey);
    if (file.size !== uploaded.size) {
      return json(res, 400, { statusMessage: `size mismatch for ${file.objectKey}` });
    }

    const result = {
      project: { id: 1, name: slug, slug },
      version: {
        id,
        fileProjectId: 1,
        version,
        channel,
        environment: body.environment || 'prod',
        status: 'draft',
        fileName: file.fileName,
        objectKey: file.objectKey,
        size: file.size,
        sha256: file.sha256,
        mimeType: file.mimeType,
        visibility: 'signed'
      },
      published: body.publish
        ? {
            id,
            fileProjectId: 1,
            version,
            channel,
            environment: body.environment || 'prod',
            status: 'published',
            fileName: file.fileName
          }
        : null
    };
    releases.push(result);
    return json(res, 200, result);
  }

  const files = Array.isArray(body.files) ? body.files : [];
  for (const file of files) {
    if (!file.objectKey || !uploads.has(file.objectKey)) {
      return json(res, 400, { statusMessage: `missing uploaded object: ${file.objectKey}` });
    }
  }

  const result = {
    app: { id: 1, name: slug, slug },
    version: { id, appId: 1, version, channel, status: 'draft' },
    files: files.map((file, index) => ({ id: 2000 + index, appId: 1, versionId: id, ...file })),
    published: body.publish
      ? {
          version: { id, version, channel },
          targets: body.targets || []
        }
      : null
  };
  releases.push(result);
  return json(res, 200, result);
}

async function handleUpload(req, res, objectKey) {
  const body = await readBody(req);
  uploads.set(objectKey, {
    size: body.length,
    contentType: req.headers['content-type'] || 'application/octet-stream'
  });
  res.writeHead(200);
  res.end('ok');
}

export function createMockCiServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host}`);

      if (req.method === 'GET' && url.pathname === '/api/ci/ping') {
        if (!authOk(req)) {
          return json(res, 401, { statusMessage: 'Invalid CI API token' });
        }
        return json(res, 200, { ok: true, scope: 'ci' });
      }

      if (req.method === 'PUT' && url.pathname.startsWith('/upload/')) {
        return handleUpload(req, res, decodeURIComponent(url.pathname.slice('/upload/'.length)));
      }

      if (!authOk(req)) {
        return json(res, 401, { statusMessage: 'Invalid CI API token' });
      }

      const filePrepare = url.pathname.match(/^\/api\/ci\/files\/([^/]+)\/releases\/prepare$/);
      if (req.method === 'POST' && filePrepare) {
        return handlePrepare(req, res, 'file', decodeURIComponent(filePrepare[1]));
      }

      const fileComplete = url.pathname.match(/^\/api\/ci\/files\/([^/]+)\/releases\/complete$/);
      if (req.method === 'POST' && fileComplete) {
        return handleComplete(req, res, 'file', decodeURIComponent(fileComplete[1]));
      }

      const appPrepare = url.pathname.match(/^\/api\/ci\/apps\/([^/]+)\/releases\/prepare$/);
      if (req.method === 'POST' && appPrepare) {
        return handlePrepare(req, res, 'electron', decodeURIComponent(appPrepare[1]));
      }

      const appComplete = url.pathname.match(/^\/api\/ci\/apps\/([^/]+)\/releases\/complete$/);
      if (req.method === 'POST' && appComplete) {
        return handleComplete(req, res, 'electron', decodeURIComponent(appComplete[1]));
      }

      return json(res, 404, { statusMessage: `Not found: ${req.method} ${url.pathname}` });
    } catch (error) {
      return json(res, 500, { statusMessage: error instanceof Error ? error.message : String(error) });
    }
  });

  return {
    server,
    uploads,
    releases,
    listen(port = 0) {
      return new Promise((resolve) => {
        server.listen(port, '127.0.0.1', () => {
          const address = server.address();
          if (!address || typeof address === 'string') {
            throw new Error('Unexpected server address');
          }
          resolve({
            port: address.port,
            baseUrl: `http://127.0.0.1:${address.port}`
          });
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mock = createMockCiServer();
  const { baseUrl } = await mock.listen(Number(process.env.PORT || 0));
  console.log(`Mock CI/CD API listening at ${baseUrl}`);
}
