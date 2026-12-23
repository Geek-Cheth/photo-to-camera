const $ = id => document.getElementById(id);
const themes = document.querySelectorAll('[data-mode]');
const storage = chrome.storage.local;
const toggle = $('toggle');
const frame = $('frame');
const hint = $('hint');
const file = $('file');
const preview = $('preview');
const settings = $('settings');
const upright = { rotation: 0, flipX: false, flipY: false };
let orientation = upright;
const options = document.querySelectorAll('input[name=framing]');
const descriptions = {
  original: 'Send the full photo at its saved pixel dimensions.',
  fit: 'Keep the whole photo with black bars as needed.',
  crop: 'Fill the camera frame by trimming the edges.',
};
let framing = 'original';
let site = '';
let tabId;
let photo = '';
let active = '';
let busy = true;

function setTheme(mode) {
  document.documentElement.dataset.theme = mode;
  for (const button of themes) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  }
}

function showSettings(open) {
  settings.setAttribute('aria-expanded', String(open));
  $('framing').hidden = !open;
}

settings.onclick = () => showSettings($('framing').hidden);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('framing').hidden) {
    event.preventDefault();
    showSettings(false);
    settings.focus();
  }
});

function showFraming() {
  frame.dataset.framing = framing;
  for (const option of options) option.checked = option.value === framing;
  $('framing-note').textContent = descriptions[framing];
  const { rotation, flipX, flipY } = orientation;
  const sideways = rotation % 180 !== 0;
  $('orientation').hidden = !photo;
  $('angle').textContent = rotation + '°';
  $('flip-x').setAttribute('aria-pressed', String(flipX));
  $('flip-y').setAttribute('aria-pressed', String(flipY));
  $('reset').disabled = busy || !(rotation || flipX || flipY);
  preview.classList.toggle('sideways', sideways);
  preview.style.transform = `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1}) rotate(${rotation}deg)`;
  const { naturalWidth: w, naturalHeight: h } = preview;
  $('size').textContent = framing === 'original'
    ? (w ? (sideways ? h + ' × ' + w : w + ' × ' + h) : '')
    : '16:9 preview';
}

function orient(next) {
  if (busy || !photo) return;
  const previous = orientation;
  orientation = next;
  showFraming();
  storage.set({ orientation }).catch(() => {
    if (orientation !== next) return;
    orientation = previous;
    render('Could not save photo orientation. Please try again.', true);
  });
}

function rotate(degrees) {
  const { rotation, flipX, flipY } = orientation;
  // Rotate the displayed image, including any flips already applied.
  orient({ rotation: (rotation + degrees + 360) % 360, flipX: flipY, flipY: flipX });
}

$('left').onclick = () => rotate(-90);
$('right').onclick = () => rotate(90);
$('flip-x').onclick = () => orient({ ...orientation, flipX: !orientation.flipX });
$('flip-y').onclick = () => orient({ ...orientation, flipY: !orientation.flipY });
$('reset').onclick = () => orient(upright);

preview.onload = showFraming;
for (const option of options) {
  option.onchange = async () => {
    framing = option.value;
    showFraming();
    try {
      await storage.set({ framing });
    } catch {
      const stored = await storage.get('framing');
      framing = Object.hasOwn(descriptions, stored.framing) ? stored.framing : 'original';
      render('Could not save camera framing. Please try again.', true);
    }
  };
}

function render(message, error = false) {
  const elsewhere = active && active !== site;
  const host = active || site;
  $('host').textContent = host ? new URL(host).host : 'Unavailable on this page';
  $('host').title = host;
  $('status').textContent = active ? 'Photo camera on' : 'Photo camera off';
  toggle.setAttribute('aria-checked', String(Boolean(active)));
  toggle.disabled = busy || (!active && (!site || !photo));
  $('choose').disabled = $('remove').disabled = busy;
  $('label').textContent = photo ? 'Replace photo' : 'Choose photo';
  frame.classList.toggle('loaded', Boolean(photo));
  $('live').hidden = !active;
  $('viewport').hidden = $('size').hidden = $('remove').hidden = !photo;
  if (!photo) preview.removeAttribute('src');
  else if (preview.src !== photo) preview.src = photo;
  showFraming();
  hint.classList.toggle('error', error);

  if (message) hint.textContent = message;
  else if (elsewhere) hint.textContent = 'Turn off the site above to switch sites. Replacing the photo updates that site live.';
  else if (active) hint.textContent = 'This site can read new photos immediately. Restart video here if the camera was already on.';
  else if (!site) hint.textContent = 'Open a supported HTTPS website to use your photo.';
  else if (!photo) hint.textContent = 'Drop a photo here or choose one from your device.';
  else hint.textContent = 'Turning on shares your photo with this site across tabs and visits, without a webcam prompt. Enable only on trusted sites.';
}

async function change(action) {
  if (busy) return;
  busy = true;
  render();
  let message;
  let failed = false;
  try {
    message = await action();
  } catch (error) {
    failed = true;
    message = error instanceof TypeError ? error.message : 'Could not save changes. Please try again.';
  } finally {
    busy = false;
    render(message, failed);
  }
}

async function normalize(source) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(source.type))
    throw new TypeError('Choose a JPEG, PNG, WebP or AVIF image.');
  if (source.size > 25 * 1024 * 1024) throw new TypeError('Choose a photo under 25 MB.');
  const bitmap = await createImageBitmap(source).catch(() => {
    throw new TypeError('Could not open this photo. Try another image.');
  });
  try {
    // Preserve normal upload dimensions, including high-resolution portraits.
    // Bound the memory needed by the live canvas and the stored JPEG.
    const { width, height } = bitmap;
    const scale = Math.min(1, 8192 / Math.max(width, height), Math.sqrt(16_000_000 / (width * height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Leave room for the other preferences in chrome.storage.local.
    for (const quality of [0.91, 0.8, 0.65, 0.5, 0.35]) {
      const image = canvas.toDataURL('image/jpeg', quality);
      if (image.startsWith('data:image/jpeg;') && image.length <= storage.QUOTA_BYTES - 65536) {
        return { image, resized: scale < 1 };
      }
    }
    throw new TypeError('This image needs more storage. Choose a smaller photo.');
  } finally {
    bitmap.close();
  }
}

function choose(source) {
  if (!source) return;
  change(async () => {
    const { image, resized } = await normalize(source);
    await storage.set({ image, orientation: upright });
    orientation = upright;
    photo = image;
    if (resized) return 'Large photo scaled down. The full image is available in Original and Fit.';
  });
}

$('choose').onclick = () => file.click();
file.onchange = () => {
  choose(file.files[0]);
  file.value = '';
};
frame.ondragover = event => {
  event.preventDefault();
  frame.classList.add('drag');
};
frame.ondragleave = () => frame.classList.remove('drag');
frame.ondrop = event => {
  event.preventDefault();
  frame.classList.remove('drag');
  choose(event.dataTransfer.files[0]);
};

const stopped = 'Photo feed stopped. Restart the camera on the site to use your webcam.';
$('remove').onclick = () => change(async () => {
  const wasActive = active;
  await send({ action: 'disable', removePhoto: true });
  orientation = upright;
  active = photo = '';
  if (wasActive) return stopped;
});
async function send(message) {
  if (!await chrome.runtime.sendMessage(message)) {
    throw new TypeError('Could not update this site. Reload the page and try again.');
  }
}

toggle.onclick = () => change(async () => {
  if (active) {
    await send({ action: 'disable' });
    active = '';
    return stopped;
  }
  // Chrome can close the toolbar popup to display its permission dialog.
  // Let the worker finish that specific request even if this page goes away.
  const pending = { origin: site, tabId, expires: Date.now() + 120000 };
  const saving = chrome.storage.session.set({ pending });
  const granted = await chrome.permissions.request({ origins: [hostPattern(site)] });
  await saving;
  if (!granted) {
    await chrome.storage.session.remove('pending');
    throw new TypeError('Site access declined. Your photo camera is off.');
  }
  await send({ action: 'enable', origin: site, tabId });
  active = site;
});
for (const button of themes) {
  button.onclick = async () => {
    const theme = button.dataset.mode;
    setTheme(theme);
    await storage.set({ theme });
  };
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) {
    try {
      const url = new URL(tab.url);
      hostPattern(url.origin);
      if (!['chromewebstore.google.com', 'chrome.google.com', 'microsoftedge.microsoft.com'].includes(url.hostname)) {
        site = url.origin;
        tabId = tab.id;
      }
    } catch {
      // Browser pages and insecure origins cannot run the camera adapter.
    }
  }
  const { theme = 'system', image = '', enabledOrigin = '', framing: saved, orientation: pose } =
    await storage.get(['theme', 'image', 'enabledOrigin', 'framing', 'orientation']);
  if (Object.hasOwn(descriptions, saved)) framing = saved;
  if (image && pose) {
    orientation = {
      rotation: [90, 180, 270].includes(pose.rotation) ? pose.rotation : 0,
      flipX: pose.flipX === true,
      flipY: pose.flipY === true,
    };
  }
  photo = image;
  active = enabledOrigin;
  setTheme(theme);
  busy = false;
  render();
}
init().catch(() => render('Reopen the extension to load your settings.', true));
