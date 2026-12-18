import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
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

test('portrait requests get a centered crop at the requested resolution', async t => {
  const striped = await context.pages()[0].evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'blue';
    ctx.fillRect(0, 0, 1200, 600);
    ctx.fillStyle = 'red';
    ctx.fillRect(400, 0, 400, 600);
    return canvas.toDataURL('image/jpeg');
  });
  await configure(striped);
  const { page } = await capture(t, { video: { width: { exact: 320 }, height: { ideal: 640 } } });
  await expectPhoto(page, [255, 0, 0]);
  const result = await page.evaluate(() => {
    const video = document.querySelector('video');
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
    return [video.videoWidth, video.videoHeight, ctx.getImageData(0, 0, 1, 1).data[0]];
  });
  assert.deepEqual(result.slice(0, 2), [320, 640]);
  assert.ok(result[2] > 230, 'Top left corner should be within the red center stripe');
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
