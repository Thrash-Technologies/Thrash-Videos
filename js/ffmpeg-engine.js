/* Thrash Video Tools — FFmpeg.wasm engine (lazy-loaded, single instance) */

const ffmpegEngine = (() => {
  const CORE_JS = 'assets/ffmpeg/core.js';
  const CORE_WASM = 'assets/ffmpeg/core.wasm';

  let ffmpeg = null;
  let loading = false;
  let ready = false;
  let initError = null;
  let busy = false;

  const loadScript = (src) => new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      if (window.createFFmpeg) return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load ' + src)), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });

  // Wait for window.createFFmpeg to become available
  function waitForCreateFFmpeg(timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      if (window.createFFmpeg) return resolve(window.createFFmpeg);
      const start = Date.now();
      const check = () => {
        if (window.createFFmpeg) return resolve(window.createFFmpeg);
        if (Date.now() - start > timeoutMs) return reject(new Error('FFmpeg.wasm core did not expose createFFmpeg in time.'));
        setTimeout(check, 100);
      };
      check();
    });
  }

  async function ensureLoaded() {
    if (ready) return ffmpeg;
    if (initError) throw initError;
    if (loading) {
      // wait for in-flight load
      while (loading) await new Promise((r) => setTimeout(r, 100));
      if (ready) return ffmpeg;
      if (initError) throw initError;
      throw new Error('FFmpeg engine failed to load.');
    }
    loading = true;
    try {
      await loadScript(CORE_JS);
      const createFFmpeg = await waitForCreateFFmpeg();
      ffmpeg = createFFmpeg({ log: true });
      // Note: core.wasm is fetched by FFmpeg.wasm automatically from the same path when run() is called,
      // unless a custom wasm URL is configured. We keep CORE_WASM available alongside core.js.
      ready = true;
      return ffmpeg;
    } catch (err) {
      initError = err;
      throw err;
    } finally {
      loading = false;
    }
  }

  async function init() {
    await ensureLoaded();
    return ffmpeg;
  }

  function isReady() { return ready; }
  function isBusy() { return busy; }

  // Run an ffmpeg command with one input file, optionally return output file bytes.
  async function process({ inputFile, inputName = 'input', args, outputName = 'output', readOutput = true }) {
    if (busy) throw new Error('A video operation is already running. Please wait.');
    await init();
    busy = true;
    try {
      // Clean slate
      try { ffmpeg.FS('unlink', inputName); } catch (e) {}
      try { ffmpeg.FS('unlink', outputName); } catch (e) {}

      ffmpeg.FS('writeFile', inputName, inputFile);

      await ffmpeg.run(...args);

      return readOutput ? ffmpeg.FS('readFile', outputName) : null;
    } finally {
      try { ffmpeg.FS('unlink', inputName); } catch (e) {}
      try { ffmpeg.FS('unlink', outputName); } catch (e) {}
      busy = false;
    }
  }

  async function reset() {
    busy = false;
    ready = false;
    ffmpeg = null;
    initError = null;
    loading = false;
  }

  function instance() { return ffmpeg; }

  return { process, isReady, isBusy, init, reset, ensureLoaded, instance };
})();
