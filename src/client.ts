import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import * as core from '@actions/core';
import path from 'node:path';
import { ActionConfig } from './types.js';

export class CiCdClient {
  constructor(private readonly config: Pick<ActionConfig, 'apiBaseUrl' | 'apiToken'>) {}

  async postJson<TResponse>(pathname: string, body: unknown): Promise<TResponse> {
    const response = await fetch(`${this.config.apiBaseUrl}${pathname}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    return parseResponse<TResponse>(response);
  }
}

export async function uploadObject(
  filePath: string,
  upload: {
    method: 'PUT' | 'POST';
    uploadUrl: string;
    headers?: Record<string, string>;
    fields?: Record<string, string>;
  }
): Promise<void> {
  core.setSecret(upload.uploadUrl);
  for (const value of Object.values(upload.headers ?? {})) {
    core.setSecret(value);
  }
  for (const value of Object.values(upload.fields ?? {})) {
    core.setSecret(value);
  }

  if (upload.method === 'PUT') {
    const response = await fetch(upload.uploadUrl, {
      method: 'PUT',
      headers: upload.headers,
      body: createReadStream(filePath) as unknown as BodyInit,
      duplex: 'half'
    } as RequestInit & { duplex: 'half' });
    await parseResponse<void>(response, false);
    return;
  }

  const form = new FormData();
  for (const [key, value] of Object.entries(upload.fields ?? {})) {
    form.append(key, value);
  }
  const bytes = await readFile(filePath);
  form.append('file', new Blob([bytes]), path.basename(filePath));

  const response = await fetch(upload.uploadUrl, {
    method: 'POST',
    body: form
  });
  await parseResponse<void>(response, false);
}

async function parseResponse<T>(response: Response, expectJson = true): Promise<T> {
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`HTTP ${response.status} ${response.statusText}: ${text}`);
  }

  if (!expectJson || response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
