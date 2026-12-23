(() => {
  'use strict';

  const devices = navigator.mediaDevices;
  if (!devices?.getUserMedia || devices.getUserMedia.photoCamera) return;

  const nativeGetUserMedia = devices.getUserMedia;
  const pending = new Map();
  const active = new Set();
  let revision = 0;

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (message?.type !== 'photo-camera:state') return;
    if (message.id !== undefined) {
      pending.get(message.id)?.(message.state);
      return;
    }

    if (typeof message.state?.enabled !== 'boolean') return;
    revision++;
    const state = cameraState(message.state);
    for (const update of active) update(state);
  });

  function cameraState(state) {
    // Do not retain or decode a photo supplied with a disabled state.
    if (!state.enabled) return { enabled: false };
    const { image, framing, orientation } = state;
    return {
      enabled: true,
      image,
      framing: framing === 'fit' || framing === 'crop' ? framing : 'original',
      rotation: [90, 180, 270].includes(orientation?.rotation) ? orientation.rotation : 0,
      flipX: orientation?.flipX === true,
      flipY: orientation?.flipY === true,
    };
  }

  function requestState() {
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      // Only an explicit disabled reply may open the physical camera.
      const timeout = setTimeout(() => finish(null), 3000);
      function finish(state) {
        clearTimeout(timeout);
        pending.delete(id);
        if (typeof state?.enabled !== 'boolean') {
          reject(new DOMException('Photo camera state unavailable.', 'NotReadableError'));
        } else {
          resolve(cameraState(state));
        }
      }
      pending.set(id, finish);
      try {
        window.postMessage({ type: 'photo-camera:request', id }, location.origin);
      } catch {
        finish(null);
      }
    });
  }

  function constrained(value, fallback, limit, floor = 1) {
    const target = typeof value === 'number' ? value : value?.exact ?? value?.ideal;
    const preferred = Number.isFinite(target) && target > 0 ? target : fallback;
    const min = Number.isFinite(value?.min) ? value.min : floor;
    const max = Number.isFinite(value?.max) ? value.max : limit;
    return Math.max(floor, Math.min(limit, max, Math.max(min, preferred)));
  }

  function frameSize(video) {
    const { width, height, aspectRatio } = video;
    const ratio = constrained(aspectRatio, 16 / 9, 1920, 1 / 1920);
    let h = constrained(height, 720, 1920);
    let w = constrained(width, h * ratio, 1920);
    h = constrained(height, w / ratio, 1920);
    if (aspectRatio) {
      // Adjust preferred dimensions for the ratio, preserving exact values and bounds.
      const target = constrained(aspectRatio, w / h, 1920, 1 / 1920);
      const required = (value, size) =>
        constrained({ exact: value?.exact, min: value?.min, max: value?.max }, size, 1920);
      w = required(width, Math.min(w, h * target));
      h = required(height, w / target);
      w = required(width, h * target);
    }
    return { width: Math.round(w), height: Math.round(h) };
  }

  async function decode(image) {
    const prefix = 'data:image/jpeg;base64,';
    try {
      if (typeof image === 'string' && image.startsWith(prefix)) {
        // Decode locally without fetching a URL or relying on the page's img-src policy.
        const raw = atob(image.slice(prefix.length));
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        return await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      }
    } catch {
      // Report the same error for missing and corrupt photos.
    }
    throw new DOMException('Photo camera image unavailable.', 'NotReadableError');
  }

  // Native MediaStream.clone() can bypass the track's JavaScript clone method.
  function watchStream(stream) {
    Object.defineProperty(stream, 'clone', {
      configurable: true,
      writable: true,
      value() {
        return watchStream(new MediaStream(this.getTracks().map((track) => track.clone())));
      },
    });
    return stream;
  }

  function photoStream(video, bitmap, state) {
    let frame;
    let canvas;
    let context;
    let scale;
    const tracks = new Set();
    let timer;
    let generation = 0;
    let incoming;

    function resize() {
      const sideways = state.rotation === 90 || state.rotation === 270;
      const photoWidth = sideways ? bitmap.height : bitmap.width;
      const photoHeight = sideways ? bitmap.width : bitmap.height;
      const original = state.framing === 'original';
      const width = original ? photoWidth : frame.width;
      const height = original ? photoHeight : frame.height;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const constrainScale = state.framing === 'fit' ? Math.min : Math.max;
      scale = original ? 1 : constrainScale(width / photoWidth, height / photoHeight);
    }

    function paint(heartbeat = false) {
      if (state.framing === 'fit') {
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      const width = bitmap.width * scale;
      const height = bitmap.height * scale;
      context.save();
      try {
        context.translate(canvas.width / 2, canvas.height / 2);
        // Canvas applies the rotation first, so flips act along the screen axes.
        context.scale(state.flipX ? -1 : 1, state.flipY ? -1 : 1);
        context.rotate(state.rotation * Math.PI / 180);
        if (heartbeat && state.framing === 'original') {
          // Redraw the first source pixel at its transformed position.
          context.drawImage(bitmap, 0, 0, 1, 1, -width / 2, -height / 2, 1, 1);
        } else {
          context.drawImage(bitmap, -width / 2, -height / 2, width, height);
        }
      } finally {
        context.restore();
      }
    }

    function watchTrack(track) {
      tracks.add(track);
      const clone = track.clone;
      Object.defineProperty(track, 'clone', {
        configurable: true,
        writable: true,
        value() {
          const copy = clone.call(this);
          if (tracks.has(this)) watchTrack(copy);
          return copy;
        },
      });
    }

    function close() {
      if (!bitmap) return;
      active.delete(update);
      clearInterval(timer);
      generation++;
      bitmap.close();
      bitmap = null;
      state = null;
      incoming = null;
      // Clear the backing canvas even if a site made a clone outside our wrappers.
      if (context) {
        context.fillStyle = '#000';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      for (const track of tracks) track.stop();
      tracks.clear();
    }

    async function update(nextState) {
      if (!nextState.image) return close();
      // Apply changes to an incoming photo when its existing decode finishes.
      if (nextState.image === incoming?.image) {
        incoming = nextState;
        return;
      }
      const current = ++generation;
      incoming = null;
      try {
        if (nextState.image !== state.image) {
          incoming = nextState;
          const next = await decode(nextState.image);
          if (generation !== current) {
            next.close();
            return;
          }
          bitmap.close();
          bitmap = next;
          state = incoming;
          incoming = null;
        } else if (nextState.framing === state.framing && nextState.rotation === state.rotation &&
                   nextState.flipX === state.flipX && nextState.flipY === state.flipY) {
          return;
        } else {
          state = nextState;
        }
        resize();
        paint();
      } catch {
        if (generation === current) close();
      }
    }

    try {
      frame = frameSize(video);
      canvas = document.createElement('canvas');
      resize();
      const fps = Math.round(constrained(video.frameRate, 30, 60));
      context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new DOMException('Photo canvas unavailable.', 'NotReadableError');
      const stream = canvas.captureStream(fps);
      const [track] = stream.getVideoTracks();
      if (!track) throw new DOMException('Photo track unavailable.', 'NotReadableError');
      watchTrack(track);
      paint();
      active.add(update);
      timer = setInterval(() => {
        // stop() does not fire an ended event.
        for (const track of tracks) {
          if (track.readyState === 'ended') tracks.delete(track);
        }
        if (tracks.size === 0) return close();
        try {
          paint(true);
        } catch {
          close();
        }
      }, 1000 / fps);
      return { stream: watchStream(stream), close };
    } catch (error) {
      close();
      throw error;
    }
  }

  function changed() {
    return new DOMException('Photo camera state changed during capture.', 'AbortError');
  }

  async function getUserMedia(constraints) {
    const video = constraints?.video;
    if (!video) return nativeGetUserMedia.call(this, constraints);

    // Settings can change while the service worker is waking up. Retry the
    // read before deciding whether to open a physical camera.
    let start = revision;
    let state = await requestState();
    if (start !== revision) {
      start = revision;
      state = await requestState();
      if (start !== revision) throw changed();
    }
    if (!state.enabled) return nativeGetUserMedia.call(this, constraints);

    const bitmap = await decode(state.image);
    if (start !== revision) {
      bitmap.close();
      throw changed();
    }

    const { stream, close } = photoStream(video, bitmap, state);
    let microphone;
    try {
      const audio = constraints.audio;
      if (audio) {
        microphone = await nativeGetUserMedia.call(this, { audio, video: false });
        if (stream.getVideoTracks()[0].readyState === 'ended') throw changed();
        for (const track of microphone.getAudioTracks()) stream.addTrack(track);
      }
      return stream;
    } catch (error) {
      close();
      microphone?.getTracks().forEach((track) => track.stop());
      throw error;
    }
  }

  Object.defineProperty(getUserMedia, 'photoCamera', { value: true });
  Object.defineProperty(devices, 'getUserMedia', {
    configurable: true,
    writable: true,
    value: getUserMedia,
  });
})();
