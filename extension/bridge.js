(() => {
  if (globalThis.photoCameraBridge) return;
  globalThis.photoCameraBridge = true;
  const origin = location.origin;
  let requested = false;
  let version = 0;

  async function respond(id) {
    const start = version;
    let state;
    try {
      state = await chrome.runtime.sendMessage('read-camera');
    } catch {
      // A disconnected extension must not silently start a hardware camera.
      state = { enabled: true, image: null };
    }
    if (start !== version) {
      if (id) return respond(id);
      return;
    }
    window.postMessage({ type: 'photo-camera:state', id, state }, origin);
  }

  window.addEventListener('message', ({ source, origin: from, data }) => {
    if (source !== window || from !== origin || data?.type !== 'photo-camera:request') return;
    if (typeof data.id !== 'string' || data.id.length > 128) return;
    requested = true;
    respond(data.id);
  });

  function refresh() {
    version++;
    if (requested) respond();
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message === 'camera-changed') refresh();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh();
  });
})();
