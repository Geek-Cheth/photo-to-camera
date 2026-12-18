// Keep photo data in extension contexts. Only answer a top-level document
// whose browser-reported origin matches the site selected in the popup.
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== 'read-camera' || sender.frameId !== 0 || !sender.tab) return;
  (async () => {
    const { enabledOrigin } = await chrome.storage.local.get('enabledOrigin');
    if (!enabledOrigin || sender.origin !== enabledOrigin) {
      return { enabled: false, image: null };
    }
    const current = await chrome.storage.local.get(['enabledOrigin', 'image']);
    if (current.enabledOrigin !== enabledOrigin) return { enabled: false, image: null };
    return { enabled: true, image: current.image };
  })().then(reply, () => reply({ enabled: true, image: null }));
  return true;
});

async function updateBadge() {
  const { enabledOrigin } = await chrome.storage.local.get('enabledOrigin');
  await chrome.action.setBadgeBackgroundColor({ color: '#087762' });
  await chrome.action.setBadgeText({ text: enabledOrigin ? 'ON' : '' });
}

chrome.runtime.onInstalled.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'local' || !(changes.image || changes.enabledOrigin)) return;
  if (changes.enabledOrigin) updateBadge();
  // Send only a notification. The receiving document must request its own state.
  for (const { id } of await chrome.tabs.query({})) {
    chrome.tabs.sendMessage(id, 'camera-changed', { frameId: 0 }).catch(() => {
      // Browser pages and tabs opened before installation have no bridge.
    });
  }
});
