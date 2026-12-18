const $ = id => document.getElementById(id);
const themes = document.querySelectorAll('[data-mode]');
const storage = chrome.storage.local;
const toggle = $('toggle');
const frame = $('frame');
const hint = $('hint');
const file = $('file');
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
  $('preview').hidden = $('remove').hidden = !photo;
  if (!photo) $('preview').removeAttribute('src');
  else if ($('preview').src !== photo) $('preview').src = photo;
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
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.91);
  } finally {
    bitmap.close();
  }
}

function choose(source) {
  if (!source) return;
  change(async () => {
    const image = await normalize(source);
    await storage.set({ image });
    photo = image;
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
  const { theme = 'system', image = '', enabledOrigin = '' } = await storage.get(['theme', 'image', 'enabledOrigin']);
  photo = image;
  active = enabledOrigin;
  setTheme(theme);
  busy = false;
  render();
}
init().catch(() => render('Reopen the extension to load your settings.', true));
