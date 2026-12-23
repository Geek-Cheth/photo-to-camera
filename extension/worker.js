importScripts('access.js');

const storage = chrome.storage.local;
storage.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

async function stateFor(origin) {
  const { enabledOrigin } = await storage.get('enabledOrigin');
  if (!origin || origin !== enabledOrigin) return { enabled: false, image: null };
  const current = await storage.get(['enabledOrigin', 'image', 'framing', 'orientation']);
  if (current.enabledOrigin !== origin) return { enabled: false, image: null };
  const { image, framing, orientation } = current;
  return { enabled: true, image, framing, orientation };
}

const scripts = [
  { id: 'photo-bridge', js: ['bridge.js'], world: 'ISOLATED' },
  { id: 'photo-camera', js: ['camera.js'], world: 'MAIN' },
];

async function notifyTabs() {
  // No image or URL is broadcast. Each bridge requests its own state.
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(({ id }) =>
    chrome.tabs.sendMessage(id, 'camera-changed', { frameId: 0 }).catch(() => {})));
}

async function badge() {
  const { enabledOrigin } = await storage.get('enabledOrigin');
  await chrome.action.setBadgeBackgroundColor({ color: '#087762' });
  await chrome.action.setBadgeText({ text: enabledOrigin ? 'ON' : '' });
}

async function disable(removePhoto = false) {
  const { enabledOrigin } = await storage.get('enabledOrigin');
  await chrome.storage.session.remove('pending');
  await storage.remove(removePhoto ? ['enabledOrigin', 'image', 'orientation'] : ['enabledOrigin']);
  await notifyTabs();
  await chrome.scripting.unregisterContentScripts();
  if (enabledOrigin) await chrome.permissions.remove({ origins: [hostPattern(enabledOrigin)] });
  await badge();
}

async function enable(origin, tabId) {
  const pattern = hostPattern(origin);
  const { image, enabledOrigin } = await storage.get(['image', 'enabledOrigin']);
  if (enabledOrigin === origin) return;
  if (!image || enabledOrigin || !await chrome.permissions.contains({ origins: [pattern] })) {
    throw new Error('Missing photo or site permission');
  }
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || new URL(tab.url).origin !== origin) throw new Error('Site changed');
    await chrome.scripting.unregisterContentScripts();
    await chrome.scripting.registerContentScripts(scripts.map(script => ({
      ...script, matches: [pattern], runAt: 'document_start', persistAcrossSessions: true,
    })));
    await storage.set({ enabledOrigin: origin });
    // Registration covers future navigations. Attach to already-open tabs too.
    const tabs = await chrome.tabs.query({ url: pattern });
    async function attach(id) {
      for (const { js, world } of scripts) {
        await chrome.scripting.executeScript({ target: { tabId: id }, files: js, world, injectImmediately: true });
      }
    }
    await attach(tabId);
    await Promise.allSettled(tabs.filter(t => t.id !== tabId && !t.discarded &&
      t.url && new URL(t.url).origin === origin).map(t => attach(t.id)));
    await badge();
  } catch (error) {
    await disable();
    await chrome.permissions.remove({ origins: [pattern] });
    throw error;
  }
}

// Serialize popup operations across windows. Only the extension popup may
// change the enabled site. Content scripts can only read their own state.
let operations = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message === 'read-camera' && sender.tab && sender.frameId === 0) {
    stateFor(sender.origin).then(reply, () => reply({ enabled: true, image: null }));
    return true;
  }
  if (sender.url !== chrome.runtime.getURL('popup.html')) return;
  operations = operations.then(async () => {
    if (message.action === 'enable') {
      await chrome.storage.session.remove('pending');
      await enable(message.origin, message.tabId);
    } else if (message.action === 'disable') await disable(message.removePhoto);
    else throw new Error('Unknown operation');
    reply(true);
  }).catch(() => reply(false));
  return true;
});

// A permission grant alone must never enable a camera. Match it to the
// short-lived switch click, then recheck the tab and origin inside enable().
async function finishGrant(origins) {
  const { pending } = await chrome.storage.session.get('pending');
  if (!pending || !origins?.includes(hostPattern(pending.origin))) return;
  await chrome.storage.session.remove('pending');
  if (pending.expires > Date.now()) await enable(pending.origin, pending.tabId);
}

chrome.permissions.onAdded.addListener(({ origins }) => {
  operations = operations.then(() => finishGrant(origins)).catch(() => badge());
});

async function reconcile() {
  const { enabledOrigin } = await storage.get('enabledOrigin');
  if (enabledOrigin && !await chrome.permissions.contains({ origins: [hostPattern(enabledOrigin)] })) {
    await disable();
  } else {
    await badge();
  }
}

chrome.runtime.onInstalled.addListener(reconcile);
chrome.runtime.onStartup.addListener(reconcile);
chrome.permissions.onRemoved.addListener(reconcile);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.image || changes.enabledOrigin || changes.framing || changes.orientation)) notifyTabs();
});
