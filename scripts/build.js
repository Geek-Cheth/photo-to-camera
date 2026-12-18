import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { zipSync, unzipSync } from 'fflate';
import bundle from 'playwright-core/lib/utilsBundle';

const manifest = JSON.parse(await readFile('extension/manifest.json'));
const pkg = JSON.parse(await readFile('package.json'));
assert.equal(manifest.version, pkg.version);
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.name, 'Photo to Camera');
assert.ok(manifest.description.length <= 132);
assert.equal(manifest.host_permissions, undefined);
assert.equal(manifest.content_scripts, undefined);
assert.deepEqual(manifest.permissions.toSorted(), ['activeTab', 'scripting', 'storage']);
assert.deepEqual(manifest.optional_host_permissions, ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*']);
assert.equal(pkg.license, 'GPL-3.0-only');

const files = [
  'LICENSE.txt', 'NOTICE.txt', 'manifest.json', manifest.background.service_worker,
  manifest.action.default_popup, 'popup.js', 'popup.css', 'access.js', 'camera.js',
  'bridge.js', 'landscape.svg', ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon),
];
const entries = {};
for (const name of [...new Set(files)].sort()) {
  assert.match(name, /^(icons\/)?[a-z0-9-]+\.[a-z]+$/i);
  entries[name] = await readFile('extension/' + name);
}
assert.deepEqual(entries['LICENSE.txt'], await readFile('LICENSE'));
assert.ok(entries['NOTICE.txt'].includes('/tree/v' + manifest.version));
assert.deepEqual(entries[manifest.icons[128]], await readFile('store/artwork/store-icon.png'));

function checkPng(data, width, height, type) {
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20), data[24], data[25]], [width, height, 8, type]);
}
for (const [size, name] of Object.entries(manifest.icons)) checkPng(entries[name], +size, +size, 6);
const { data } = bundle.PNG.sync.read(entries[manifest.icons[128]]);
const occupied = [];
for (let i = 0; i < 128 * 128; i++) {
  if (data[i * 4 + 3]) occupied.push([i % 128, Math.floor(i / 128)]);
}
for (const axis of [0, 1]) {
  const values = occupied.map(point => point[axis]);
  assert.deepEqual([Math.min(...values), Math.max(...values)], [16, 111]);
}
checkPng(await readFile('store/artwork/small-tile.png'), 440, 280, 2);
checkPng(await readFile('store/artwork/marquee.png'), 1400, 560, 2);
const screens = (await readdir('store/screenshots')).filter(name => name.endsWith('.png'));
assert.ok(screens.length >= 1 && screens.length <= 5);
for (const file of screens) checkPng(await readFile('store/screenshots/' + file), 1280, 800, 2);

// Use a fixed ZIP timestamp and sorted file order for reproducible builds.
const archive = zipSync(entries, { level: 9, mtime: new Date(2020, 0, 1) });
const output = 'photo-to-camera-' + manifest.version + '.zip';
await mkdir('dist', { recursive: true });
await writeFile('dist/' + output, archive);
const result = unzipSync(await readFile('dist/' + output));
assert.deepEqual(Object.keys(result), Object.keys(entries));
for (const [name, bytes] of Object.entries(entries)) assert.ok(bytes.equals(result[name]), name);
const line = createHash('sha256').update(archive).digest('hex') + '  ' + output + '\n';
await writeFile('dist/SHA256SUMS', line);
console.log(line.trim());
