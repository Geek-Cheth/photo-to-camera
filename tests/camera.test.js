import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { fixtureExtension } from '../scripts/fixture.js';
import { rm } from 'node:fs/promises';
import { chromium } from 'playwright';

const extension = await fixtureExtension('http://127.0.0.1/*');
const servers = [];
let context, worker, origin, otherOrigin, red, blue;

async function fixture() {
  const server = createServer((_, response) => {
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><video muted autoplay playsinline></video>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  origin = await fixture();
  otherOrigin = await fixture();
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
  });
  worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  [red, blue] = await context.pages()[0].evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d');
    return ['red', 'blue'].map(color => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg');
    });
  });
});

beforeEach(async () => {
  await worker.evaluate(() => chrome.storage.local.remove('framing'));
});

after(async () => {
  for (const server of servers) server.close();
  await context?.close();
  await rm(extension, { recursive: true, force: true });
});

async function configure(image, enabledOrigin = origin) {
  await worker.evaluate(async settings => {
    const installed = await chrome.scripting.getRegisteredContentScripts();
    if (settings.enabledOrigin && !installed.length) {
      await chrome.scripting.registerContentScripts(scripts.map(script => ({
        ...script, matches: [hostPattern(settings.enabledOrigin)], runAt: 'document_start',
      })));
    }
    await chrome.storage.local.set(settings);
  }, { image, enabledOrigin });
}

async function capture(t, constraints, url = origin) {
  const page = await context.newPage();
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  await page.goto(url);
  const tracks = await page.evaluate(async constraints => {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    document.querySelector('video').srcObject = stream;
    const devices = await navigator.mediaDevices.enumerateDevices();
    return stream.getTracks().map(track => ({
      kind: track.kind,
      state: track.readyState,
      native: devices.some(device => device.kind === track.kind + 'input'
        && device.deviceId === track.getSettings().deviceId),
    }));
  }, constraints);
  const expected = ['audio', 'video'].filter(kind => constraints[kind]);
  assert.deepEqual(tracks.map(track => track.kind).sort(), expected);
  for (const track of tracks) {
    assert.equal(track.state, 'live');
    if (track.kind === 'audio') assert.ok(track.native, 'Expected a native microphone');
  }
  return { page, video: tracks.find(track => track.kind === 'video') };
}

async function expectPhoto(page, rgb) {
  await page.waitForFunction(expected => {
    const video = document.querySelector('video');
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return false;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(video, Math.floor(video.videoWidth / 2), Math.floor(video.videoHeight / 2),
      1, 1, 0, 0, 1, 1);
    const pixel = ctx.getImageData(0, 0, 1, 1).data;
    return expected.every((value, i) => Math.abs(pixel[i] - value) < 20);
  }, rgb);
}

test('disabled camera uses the native device even with a saved photo', async t => {
  await configure(red, '');
  const { video } = await capture(t, { video: true });
  assert.ok(video.native);
});

test('only the enabled origin receives the photo', async t => {
  await configure(red);
  const { page } = await capture(t, { video: true });
  await expectPhoto(page, [255, 0, 0]);
  const { video } = await capture(t, { video: true }, otherOrigin);
  assert.ok(video.native);
});

test('replacing the photo updates the running stream', async t => {
  await configure(red);
  const { page } = await capture(t, { video: true });
  await expectPhoto(page, [255, 0, 0]);
  await configure(blue);
  await expectPhoto(page, [0, 0, 255]);
});

test('disabling ends the photo track and its clones but keeps the microphone live', async t => {
  await configure(red);
  const { page } = await capture(t, { video: true, audio: true });
  await expectPhoto(page, [255, 0, 0]);
  const tracks = await page.evaluateHandle(() => {
    const stream = document.querySelector('video').srcObject;
    const [original] = stream.getVideoTracks();
    return [original, original.clone(), stream.clone().getVideoTracks()[0]];
  });
  assert.ok(await tracks.evaluate(list => new Set(list).size === 3
    && list.every(track => track.readyState === 'live')));
  await configure(red, '');
  await page.waitForFunction(list => list.every(track => track.readyState === 'ended'), tracks);
  assert.equal(await page.evaluate(() =>
    document.querySelector('video').srcObject.getAudioTracks()[0].readyState), 'live');
});

test('audio-only requests use the native microphone while enabled', async t => {
  await configure(red);
  await capture(t, { audio: true });
});

test('popup picks, persists, enables and removes a photo for the current tab', async t => {
  await worker.evaluate(async () => {
    await chrome.scripting.unregisterContentScripts();
    await chrome.storage.local.clear();
    // A required test grant cannot be revoked by the extension. Record
    // the release request instead and check the exact host below.
    chrome.permissions.remove = async args => {
      globalThis.removedGrant = args;
      return true;
    };
  });
  const page = await context.newPage();
  t.after(() => page.close());
  await page.goto(origin);
  await page.bringToFront();
  // An inactive extension page lets the popup query the actual active website.
  async function openPopup() {
    const opened = context.waitForEvent('page');
    await worker.evaluate(() => chrome.tabs.create({ url: chrome.runtime.getURL('popup.html'), active: false }));
    const popup = await opened;
    popup.setDefaultTimeout(8000);
    await popup.waitForSelector('#hint:not(:empty)');
    assert.equal(await popup.locator('#host').textContent(), new URL(origin).host);
    return popup;
  }
  const popup = await openPopup();
  assert.ok(await popup.getByRole('switch').isDisabled());
  await popup.getByRole('button', { name: 'Dark theme' }).click();
  const input = popup.locator('#file');
  await input.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('invalid') });
  await popup.waitForSelector('#hint.error');
  assert.ok(await popup.getByRole('switch').isDisabled());
  await input.setInputFiles({
    name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(red.split(',')[1], 'base64'),
  });
  await popup.getByRole('switch').click();
  await popup.waitForSelector('[role=switch][aria-checked=true]:enabled');
  await popup.close();
  await page.evaluate(async () => {
    document.querySelector('video').srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
  });
  await expectPhoto(page, [255, 0, 0]);
  const reopened = await openPopup();
  t.after(() => reopened.close());
  assert.equal(await reopened.locator('html').getAttribute('data-theme'), 'dark');
  assert.ok(await reopened.getByRole('switch').isChecked());
  await reopened.getByRole('button', { name: 'Remove photo' }).click();
  await reopened.waitForSelector('[role=switch][aria-checked=false]:disabled');
  await page.waitForFunction(() =>
    document.querySelector('video').srcObject.getVideoTracks()[0].readyState === 'ended');
  assert.deepEqual(await worker.evaluate(() => chrome.storage.local.get()), { theme: 'dark' });
  assert.deepEqual(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
  assert.deepEqual(await worker.evaluate(() => globalThis.removedGrant), { origins: ['http://127.0.0.1/*'] });
});

test('a broken enabled image rejects capture without falling back to hardware', async t => {
  await configure('data:image/jpeg;base64,broken');
  const page = await context.newPage();
  t.after(() => page.close());
  await page.goto(origin);
  assert.equal(await page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true })
    .then(() => 'unexpected camera', error => error.name)), 'NotReadableError');
});

async function markedPhoto(width, height) {
  return context.pages()[0].evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    // Distinct corners expose mirroring, rotation and missing edges.
    for (const [x, y, color] of [[0, 0, 'red'], [1, 0, 'lime'], [0, 1, 'blue'], [1, 1, 'yellow']]) {
      ctx.fillStyle = color;
      ctx.fillRect(x * (width - 80), y * (height - 80), 80, 80);
    }
    // A centered 1:2 crop of the landscape photo keeps exactly these bands.
    ctx.fillStyle = 'cyan';
    ctx.fillRect(width / 2 - 100, 0, 100, height);
    ctx.fillStyle = 'magenta';
    ctx.fillRect(width / 2, 0, 100, height);
    return canvas.toDataURL('image/jpeg');
  }, { width, height });
}

function corners(left, top, right, bottom) {
  return [
    [left + 8, top + 8, [255, 0, 0]], [right - 8, top + 8, [0, 255, 0]],
    [left + 8, bottom - 8, [0, 0, 255]], [right - 8, bottom - 8, [255, 255, 0]],
  ];
}

async function expectFrame(page, width, height, samples) {
  await page.waitForFunction(({ width, height, samples }) => {
    const video = document.querySelector('video');
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        video.videoWidth !== width || video.videoHeight !== height) return false;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    return samples.every(([x, y, rgb]) => {
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      return rgb.every((value, i) => Math.abs(pixel[i] - value) < 20);
    });
  }, { width, height, samples });
}

test('crop centers the photo at the requested portrait resolution', async t => {
  await configure(await markedPhoto(800, 400));
  await worker.evaluate(() => chrome.storage.local.set({ framing: 'crop' }));
  const { page } = await capture(t, { video: { width: { exact: 320 }, height: { ideal: 640 } } });
  await expectFrame(page, 320, 640, [
    [8, 8, [0, 255, 255]], [312, 8, [255, 0, 255]],
    [8, 632, [0, 255, 255]], [312, 632, [255, 0, 255]],
  ]);
});

test('fit moves the black bars when a portrait photo replaces a landscape photo', async t => {
  await configure(await markedPhoto(800, 400));
  await worker.evaluate(() => chrome.storage.local.set({ framing: 'fit' }));
  const { page } = await capture(t, { video: { width: 400, height: 400 } });
  const black = [0, 0, 0];
  await expectFrame(page, 400, 400, [
    ...corners(0, 100, 400, 300),
    [200, 8, black], [200, 92, black], [200, 308, black], [200, 392, black],
  ]);
  await configure(await markedPhoto(400, 800));
  await expectFrame(page, 400, 400, [
    ...corners(100, 0, 300, 400),
    [8, 200, black], [92, 200, black], [308, 200, black], [392, 200, black],
  ]);
});

test('original uses decoded dimensions by default and survives live changes on one track', async t => {
  await configure(await markedPhoto(400, 800));
  const { page } = await capture(t, { video: { width: { exact: 320 }, height: { exact: 640 } } });
  const track = await page.evaluateHandle(() => document.querySelector('video').srcObject.getVideoTracks()[0]);
  await expectFrame(page, 400, 800, corners(0, 0, 400, 800));
  await configure(await markedPhoto(800, 400));
  await expectFrame(page, 800, 400, corners(0, 0, 800, 400));

  await worker.evaluate(() => chrome.storage.local.set({ framing: 'fit' }));
  await expectFrame(page, 320, 640, [
    ...corners(0, 240, 320, 400), [160, 232, [0, 0, 0]], [160, 408, [0, 0, 0]],
  ]);
  await worker.evaluate(() => chrome.storage.local.set({ framing: 'crop' }));
  await expectFrame(page, 320, 640, [[8, 8, [0, 255, 255]], [312, 632, [255, 0, 255]]]);
  await worker.evaluate(() => chrome.storage.local.set({ framing: 'original' }));
  await expectFrame(page, 800, 400, corners(0, 0, 800, 400));
  assert.ok(await track.evaluate(original => original.readyState === 'live' &&
    document.querySelector('video').srcObject.getVideoTracks()[0] === original));
});

test('only a matching, unexpired grant completes a switch after the popup closes', async t => {
  const page = await context.newPage();
  t.after(() => page.close());
  await page.goto(origin);
  await page.bringToFront();
  const results = await worker.evaluate(async ({ origin, image }) => {
    await chrome.scripting.unregisterContentScripts();
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ image });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const pending = { origin, tabId: tab.id, expires: Date.now() - 1000 };
    const grant = [hostPattern(origin)];
    const read = async () => (await chrome.storage.local.get('enabledOrigin')).enabledOrigin || '';
    const states = [];
    await finishGrant(grant);
    states.push(await read());
    await chrome.storage.session.set({ pending });
    await finishGrant(grant);
    states.push(await read());
    pending.expires = Date.now() + 120000;
    await chrome.storage.session.set({ pending });
    await finishGrant(['https://other.example/*']);
    states.push(await read());
    await finishGrant(grant);
    states.push(await read());
    return states;
  }, { origin, image: red });
  assert.deepEqual(results, ['', '', '', origin]);
  await page.reload();
  await page.evaluate(async () => {
    document.querySelector('video').srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
  });
  await expectPhoto(page, [255, 0, 0]);
});

test('the gear preserves a tall upload and saves keyboard framing changes across popup visits', async t => {
  await worker.evaluate(() => chrome.storage.local.clear());
  const popup = await context.newPage();
  t.after(() => popup.close());
  popup.setDefaultTimeout(10000);
  await popup.goto(new URL('popup.html', worker.url()).href);
  await popup.waitForSelector('#hint:not(:empty)');
  const gear = popup.getByRole('button', { name: 'Camera framing settings' });
  assert.equal(await gear.getAttribute('aria-expanded'), 'false');
  await gear.click();
  const radio = name => popup.getByRole('radio', { name });
  assert.ok(await radio('Original').isChecked());
  const data = await markedPhoto(1200, 2400);
  await popup.locator('#file').setInputFiles({
    name: 'portrait.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data.split(',')[1], 'base64'),
  });
  await popup.getByText('1200 × 2400').waitFor();
  const preview = popup.locator('#preview');
  assert.equal(await preview.evaluate(img => getComputedStyle(img).objectFit), 'contain');
  const size = await preview.boundingBox();
  assert.ok(size.height <= 190 && size.y + size.height <= (await popup.locator('#choose').boundingBox()).y);
  assert.ok(await popup.evaluate(() => document.body.offsetHeight < 600 && document.body.scrollWidth <= 368));
  await radio('Fit').check();
  assert.equal(await preview.evaluate(img => getComputedStyle(img).backgroundColor), 'rgb(0, 0, 0)');
  await popup.keyboard.press('ArrowRight');
  assert.ok(await radio('Crop').isChecked());
  assert.equal(await preview.evaluate(img => getComputedStyle(img).objectFit), 'cover');
  await popup.keyboard.press('Escape');
  assert.equal(await gear.getAttribute('aria-expanded'), 'false');
  assert.ok(await gear.evaluate(button => button === document.activeElement));
  await popup.reload();
  await popup.waitForSelector('#hint:not(:empty)');
  await gear.click();
  assert.ok(await radio('Crop').isChecked());
  await radio('Original').check();
  await popup.getByText('1200 × 2400').waitFor();
  assert.equal(await worker.evaluate(async () => (await chrome.storage.local.get('framing')).framing), 'original');
});
