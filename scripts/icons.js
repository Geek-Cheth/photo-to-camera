import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const svg = await readFile('assets/icon.svg', 'base64');
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  await mkdir('extension/icons', { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const png = await page.evaluate(async ({ size, svg }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;base64,' + svg;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.getContext('2d').drawImage(img, 0, 0, size, size);
      return canvas.toDataURL().split(',')[1];
    }, { size, svg });
    await writeFile(`extension/icons/${size}.png`, Buffer.from(png, 'base64'));
  }
} finally {
  await browser.close();
}
