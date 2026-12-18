import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Headless Chromium cannot click the browser's host permission dialog.
// Pre-grant only the test host in a disposable copy, never the release.
export async function fixtureExtension(pattern) {
  const directory = await mkdtemp(join(tmpdir(), 'photo-camera-'));
  await cp(new URL('../extension/', import.meta.url), directory, { recursive: true });
  const path = join(directory, 'manifest.json');
  const manifest = JSON.parse(await readFile(path));
  manifest.host_permissions = [pattern];
  await writeFile(path, JSON.stringify(manifest));
  return directory;
}
