import { createWriteStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import archiver from 'archiver';

export async function zipDirectory(sourceDir: string, outputDir: string, fileName: string): Promise<string> {
  const sourceStats = await stat(sourceDir);
  if (!sourceStats.isDirectory()) {
    throw new Error(`source_dir must be a directory: ${sourceDir}`);
  }

  await mkdir(outputDir, { recursive: true });
  const zipPath = path.resolve(outputDir, fileName);

  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', resolve);
    output.on('error', reject);
    archive.on('warning', (error) => {
      if (error.code === 'ENOENT') {
        console.warn(error.message);
        return;
      }
      reject(error);
    });
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize().catch(reject);
  });

  return zipPath;
}
