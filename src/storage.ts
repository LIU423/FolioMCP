import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export async function atomicWrite(path: string, data: string) {
  const parent = dirname(path);
  await mkdir(parent, { recursive: true });
  const pending = join(parent, `.save-${randomUUID()}.tmp`);
  try {
    await writeFile(pending, data, { flag: 'wx' });
    await rename(pending, path);
  } finally {
    await rm(pending, { force: true });
  }
}
