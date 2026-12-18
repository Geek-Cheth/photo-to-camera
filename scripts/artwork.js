import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import bundle from 'playwright-core/lib/utilsBundle';

const icon = await readFile('assets/icon.svg', 'utf8');
const landscape = await readFile('extension/landscape.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chromium' });

try {
  await mkdir('store/artwork', { recursive: true });
  const page = await browser.newPage({ colorScheme: 'light' });

  for (const [name, width, height] of [
    ['small-tile', 440, 280],
    ['marquee', 1400, 560],
    ['store-icon', 128, 128],
  ]) {
    const data = await page.evaluate(async ({ icon, landscape, width, height }) => {
      const canvas = document.createElement('canvas');
      const scale = 4;
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);

      async function paint(svg, x, y, w, h) {
        const img = new Image();
        img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
        await img.decode();
        ctx.drawImage(img, x, y, w, h);
      }

      if (width === height) {
        await paint(icon, 16, 16, 96, 96);
      } else {
        // Compose both landscapes on a 280-unit high artboard.
        const wide = width === 1400;
        const w = wide ? 700 : 440;
        ctx.scale(height / 280, height / 280);
        const sky = ctx.createLinearGradient(0, 0, 0, 210);
        sky.addColorStop(0, '#8bcfc8');
        sky.addColorStop(.6, '#fff4d8');
        sky.addColorStop(1, '#ffc182');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, 280);

        const svg = new DOMParser().parseFromString(landscape, 'image/svg+xml');
        const scene = svg.documentElement;
        scene.setAttribute('preserveAspectRatio', 'none');
        scene.querySelector('[fill="url(#sky)"]').remove();
        scene.querySelector('circle').remove();
        const birds = scene.querySelector('#birds');
        birds.remove();

        // Keep the pines upright while extending the shoreline for the marquee.
        if (wide) {
          const grove = scene.querySelector('#grove');
          grove.setAttribute('transform', 'scale(.62 1)');
          const copy = grove.cloneNode(true);
          copy.removeAttribute('id');
          copy.setAttribute('transform', 'translate(53 19) scale(.5 .79)');
          grove.removeAttribute('id');
          grove.outerHTML = `<g id="grove">${grove.outerHTML}${copy.outerHTML}</g>`;
          const peaks = scene.querySelector('#peaks');
          peaks.setAttribute('transform', 'translate(0 47) scale(1 .82)');
        }
        // Join each grove to its bank, including trees that extend over the lake.
        scene.querySelectorAll('#near use, #front use').forEach((trees, i) => {
          const rise = [23, 13, 36, 16, 20][i];
          trees.setAttribute('transform', `translate(0 -${rise}) ${trees.getAttribute('transform')}`);
        });
        scene.querySelector('#near path').setAttribute('d',
          'M0 201Q90 205 172 261L204 270L0 360ZM656 192Q530 195 493 263L481 273L656 370Z');
        scene.querySelector('#front path').setAttribute('d',
          'M0 257Q150 291 248 369H0ZM656 259Q510 303 436 369H656Z');
        const sunX = wide ? 596 : 392;
        const radius = wide ? 44 : 28;
        const glow = ctx.createRadialGradient(sunX, 146, radius, sunX, 146, 155);
        glow.addColorStop(0, '#ffcf70aa');
        glow.addColorStop(1, '#ffd68600');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, 280);
        const sun = ctx.createLinearGradient(0, 100, 0, 174);
        sun.addColorStop(0, '#ff772e');
        sun.addColorStop(1, '#ffae53');
        ctx.fillStyle = sun;
        ctx.beginPath();
        ctx.arc(sunX, 146, radius, 0, 2 * Math.PI);
        ctx.fill();
        await paint(scene.outerHTML, 0, 94, w, 186);
        await paint(`<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="94 51 68 38">${birds.outerHTML}</svg>`,
          wide ? 80 : 30, wide ? 88 : 89, wide ? 48 : 33, wide ? 27 : 18);

        const size = wide ? 70 : 64;
        await paint(icon, (w - size) / 2, 26, size, size);
        const fontSize = wide ? 39 : 30;
        ctx.font = `bold ${fontSize}px "DejaVu Sans", system-ui, sans-serif`;
        ctx.letterSpacing = `${-fontSize * .045}px`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#003e39';
        ctx.fillText('Photo to Camera', w / 2, wide ? 141 : 129);
      }

      const output = document.createElement('canvas');
      output.width = width;
      output.height = height;
      const result = output.getContext('2d');
      result.imageSmoothingQuality = 'high';
      result.drawImage(canvas, 0, 0, width, height);
      return output.toDataURL().split(',')[1];
    }, { icon, landscape, width, height });

    // Chromium's canvas encoder always includes an alpha channel.
    const { PNG } = bundle;
    const png = PNG.sync.read(Buffer.from(data, 'base64'));
    const colorType = width === height ? 6 : 2;
    const result = PNG.sync.write(png, { colorType });
    await writeFile(`store/artwork/${name}.png`, result);
    if (name === 'store-icon') await writeFile('extension/icons/store.png', result);
  }
} finally {
  await browser.close();
}
