import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { fixtureExtension } from './fixture.js';

const output = new URL('../store/screenshots/', import.meta.url);
const origin = 'https://camera.example';
const lake = await readFile(new URL('../extension/landscape.svg', import.meta.url), 'utf8');
const svgURL = svg => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');

// An original illustration for the first photo. Both photos go through the file picker.
const coast = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540">
  <defs>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="#798dc7"/><stop offset=".48" stop-color="#ffa796"/>
      <stop offset="1" stop-color="#ffe4a4"/>
    </linearGradient>
    <linearGradient id="sea" x2="0" y2="1">
      <stop stop-color="#f89a78"/><stop offset=".56" stop-color="#9f7590"/>
      <stop offset="1" stop-color="#405584"/>
    </linearGradient>
    <radialGradient id="glow">
      <stop stop-color="#ffee99"/><stop offset="1" stop-color="#ffaf66" stop-opacity="0"/>
    </radialGradient>
    <path id="bird" d="M0 0q14 -3 23 6 4 -11 18 -15" stroke="#393554" fill="none" stroke-width="4" stroke-linecap="round"/>
  </defs>
  <path fill="url(#sky)" d="M0 0h960v350H0z"/>
  <circle fill="url(#glow)" cx="683" cy="238" r="250"/>
  <circle fill="#fff8cf" cx="683" cy="238" r="77"/>
  <path fill="#ffe5c1" opacity=".45" d="M0 116l192 8-192 6zm960 -37-244 22 244-6zm0 56-136 3 136-13zM339 194l169 3-98 5z"/>
  <use href="#bird" x="447" y="106"/><use href="#bird" transform="translate(500 75) scale(.7)"/>
  <use href="#bird" transform="translate(524 133) scale(.55)"/>
  <path fill="#e6897a" d="M960 214l-58 11-65 32-68 10-78 44-66 20H0v20h960z"/>
  <path fill="#a46279" d="M960 236l-57 27-66 8-69 39-113 25H0v20h960z"/>
  <path fill="#654e76" d="M960 277l-71 14-69 30-86 16H960zM0 190l165 30 74 50 104 11 66 40 152 19H0z"/>
  <path fill="url(#sea)" d="M0 337h960v203H0z"/>
  <path fill="#ffda92" d="M595 338h165l-72 8 88 7-115 7 78 4-81 6 100 10-85 4 6 6-98-6 72-7-39-4 30-6-71-8 78-6z"/>
  <path fill="none" stroke="#ffdf9d" stroke-linecap="round" stroke-width="5"
    d="M625 397h99m-3 10h67m-218 11h130m-52 17h89m-141 18h85m-6 23h44m-97 28h33"/>
  <path stroke="#ffceb6" opacity=".65" stroke-width="3" stroke-linecap="round"
    d="M467 359h52m281-8h94m-348 43h27m218-9h48m-21 43h88m-425-2h46m-28 51h102m181 8h82m-152 39h36"/>
  <g transform="translate(254 71)">
    <path fill="#ffedc5" d="M-22 61h44l14 150h-72z"/>
    <path fill="#be5659" d="M-25 94h50l4 39h-58zM-32 172h64l4 39h-72z"/>
    <path fill="#372e55" opacity=".55" d="M-22 61H2l-8 150h-30z"/>
    <path fill="#242644" d="M-32 64h64v8h-64zm11-38h42v38h-42zM0 4l29 23h-58zM-5 144H5v16H-5z"/>
    <path fill="#fff69c" d="M-15 32h12v24h-12zM2 32h13v24H2z"/>
    <path stroke="#242644" stroke-width="4" d="M0 0v15m-33 54V49h66v20" fill="none"/>
    <path fill="#f9ba83" d="M33 166h65v41H33z"/>
    <path fill="#432f49" d="M29 169l11-23h48l15 23zm15 11h10v15H44zm28 0h10v15H72z"/>
  </g>
  <path fill="#443956" d="M0 243l122 3 85 22 161 2 36 35 8 52 91 58H0z"/>
  <path fill="#a95c63" d="M367 270l37 35 8 52 91 58-60-14-53-36-14-54-26-18z"/>
  <path fill="#292846" d="M0 217l139 47 99 40 73 3 37 21 15 62 103 34 41 46H0z"/>
  <path fill="#141e37" d="M0 283l111 22 35 65 138 47 52 59 120 39 44 25H0zM460 540l40-32 71 9 23 23zm78-88 15-11 35 11z"/>
</svg>`;

// Keep the demo separate from the popup. The image beside the video is a
// full-resolution capture of the extension page, with no edits to its DOM.
const demo = `<!doctype html>
<style>
  body {
    margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center;
    gap: 52px; color-scheme: light dark; color: light-dark(#183f39, #eaf6f2);
    font: 18px system-ui, sans-serif;
    background: radial-gradient(ellipse at 5% 0%, light-dark(#fff6df, #264751), transparent 68%),
      linear-gradient(145deg, light-dark(#edf7ef, #152e33), light-dark(#b1d8cf, #06191d));
  }
  body.picker::before {
    content: ''; position: fixed; inset: -40px;
    background: url(${svgURL(lake)}) center / cover; filter: blur(26px); opacity: .65;
  }
  .picker main { display: none }
  #popup {
    position: relative; width: 496px; border-radius: 24px;
    box-shadow: 0 2px 5px #011f2021, 0 28px 60px -16px #001a1e45, 0 0 0 1px #819e9444;
  }
  .picker #popup { width: auto; height: 86vh; }
  main { width: 608px; }
  header, footer { display: flex; align-items: center; gap: 12px; }
  header { font-weight: 650; font-size: 24px; letter-spacing: -.7px; }
  footer { color: light-dark(#3d5a54, #b5cecb); font-size: 16px; }
  span { margin-left: auto; }
  #live { display: flex; align-items: center; gap: 9px; font-size: 17px; letter-spacing: 0; }
  #live::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: light-dark(#088366, #6bddba); }
  video { display: block; width: 100%; aspect-ratio: 16/9; border-radius: 22px; margin: 21px 0 17px; }
</style>
<body class="picker">
  <main>
    <header>
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
        <rect x="2" y="5" width="14" height="14" rx="3"/><path d="M16 10l6-4v12l-6-4"/>
      </svg>
      Camera preview <span id="live"></span>
    </header>
    <video muted autoplay playsinline></video>
    <footer>${new URL(origin).host}<span id="size"></span></footer>
  </main>
  <img id="popup">
</body>`;

async function choose(popup, svg) {
  const buffer = await popup.evaluate(async src => {
    const photo = new Image();
    photo.src = src;
    await photo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(',')[1];
  }, svgURL(svg));
  await popup.locator('#file').setInputFiles({
    name: 'landscape.png', mimeType: 'image/png', buffer: Buffer.from(buffer, 'base64'),
  });
  await popup.locator('#toggle:enabled').waitFor();
  await popup.locator('#preview').evaluate(photo => photo.decode());
}

async function capture(site, popup, name) {
  const screenshot = await popup.locator('body').screenshot({ animations: 'disabled' });
  await site.locator('#popup').evaluate(async (image, src) => {
    image.src = src;
    await image.decode();
  }, 'data:image/png;base64,' + screenshot.toString('base64'));
  const png = await site.screenshot({ scale: 'css' });
  // The PNG IHDR must describe a 1280 × 800, 8-bit truecolor image without alpha.
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [1280, 800, 8, 2]);
  await writeFile(new URL(name, output), png);
}

async function checkFeed(site, popup) {
  const expected = await popup.locator('#preview').evaluate(async image => {
    await image.decode();
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(image, 0, 0, 16, 9);
    return [...ctx.getImageData(0, 0, 16, 9).data];
  });
  await site.waitForFunction(expected => {
    const video = document.querySelector('video');
    if (video.readyState < 2 || video.srcObject.getVideoTracks()[0].readyState !== 'live') return false;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(video, 0, 0, 16, 9);
    const pixels = ctx.getImageData(0, 0, 16, 9).data;
    const error = pixels.reduce((sum, value, i) => sum + Math.abs(value - expected[i]), 0);
    if (error / pixels.length > 5) return false;
    document.querySelector('#live').textContent = 'Live';
    document.querySelector('#size').textContent = video.videoWidth + ' × ' + video.videoHeight;
    return true;
  }, expected);
}

await mkdir(output, { recursive: true });
const extension = await fixtureExtension(origin + '/*');
let context;
try {
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    colorScheme: 'light',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
      '--use-fake-device-for-media-stream'],
  });
  context.setDefaultTimeout(10_000);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const site = context.pages()[0];
  await site.route(origin + '/', route => route.fulfill({ contentType: 'text/html', body: demo }));
  await site.goto(origin);
  await site.bringToFront();
  const opened = context.waitForEvent('page');
  await worker.evaluate(() => chrome.tabs.create({ url: chrome.runtime.getURL('popup.html'), active: false }));
  const popup = await opened;
  await popup.locator('#hint:not(:empty)').waitFor();
  assert.equal(await popup.locator('#host').textContent(), new URL(origin).host);
  await popup.locator('[data-mode=light]').click();
  await capture(site, popup, '02-choose-photo.png');
  async function savePicker(theme) {
    await popup.locator('[data-mode=' + theme + ']').click();
    await popup.locator('body').screenshot({ path: 'assets/' + theme + '.png', scale: 'css' });
  }
  await savePicker('dark');
  await savePicker('light');

  await choose(popup, coast);
  await popup.getByRole('switch').click();
  await popup.locator('#toggle[aria-checked=true]:enabled').waitFor();
  await site.evaluate(async () => {
    const video = document.querySelector('video');
    document.body.classList.remove('picker');
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
    await video.play();
  });
  await checkFeed(site, popup);
  await capture(site, popup, '01-camera-preview.png');

  await site.emulateMedia({ colorScheme: 'dark' });
  await popup.emulateMedia({ colorScheme: 'dark' });
  await popup.locator('[data-mode=dark]').click();
  await choose(popup, lake);
  await checkFeed(site, popup);
  await popup.locator('#settings').click();
  await capture(site, popup, '03-dark-theme.png');
} finally {
  await context?.close();
  await rm(extension, { recursive: true, force: true });
}
