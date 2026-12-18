import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { zipSync, unzipSync } from 'fflate';

const entries = {};
for (const file of await readdir('extension', { recursive: true, withFileTypes: true })) {
  if (!file.isFile() || file.name.startsWith('.')) continue;
  const path = file.parentPath + '/' + file.name;
  const key = path.replaceAll('\\', '/').slice('extension/'.length);
  entries[key] = await readFile(path);
}
const manifest = JSON.parse(entries['manifest.json']);
const archive = zipSync(entries, { level: 9 });
const output = `dist/photo-to-camera-${manifest.version}.zip`;
await mkdir('dist', { recursive: true });
await writeFile(output, archive);
const result = unzipSync(await readFile(output));
for (const [name, bytes] of Object.entries(entries)) {
  if (!bytes.equals(result[name])) throw new Error(`Archive mismatch: ${name}`);
}
console.log(output, Object.keys(result));
