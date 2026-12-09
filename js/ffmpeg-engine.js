/* Thrash Video Tools — FFmpeg.wasm engine (lazy-loaded, single instance)
 *
 * Assets are bundled locally under assets/ffmpeg/ (no CDN):
 *   ffmpeg.min.js          @ffmpeg/ffmpeg 0.11.6 loader (window.FFmpeg)
 *   ffmpeg-core.js         @ffmpeg/core 0.11.0 core
 *   ffmpeg-core.wasm
 *   ffmpeg-core.worker.js
 *   046d...js              loader web-worker chunk
 */

const ffmpegEngine = (() => {
  const LOADER_JS = 'assets/ffmpeg/ffmpeg.min.js?v=2';
  const CORE_JS = 'assets/ffmpeg/ffmpeg-core.js?v=2';

  let ffmpeg = null;
  let loading = false;
  let ready = false;
  let initError = null;
  let loadPromise = null;
  let busy = false;

  function absolute(path) {
    return new URL(path, document.baseURI).href;
  }

  const loadScript = (src) => new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="' + src + '"]');
    if (existing) {
      if (window.FFmpeg) return resolve();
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

  async function ensureLoaded() {
    if (ready) return ffmpeg;
    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
      loading = true;
      try {
        if (!window.FFmpeg || !window.FFmpeg.createFFmpeg) {
          await loadScript(absolute(LOADER_JS));
        }
        const createFFmpeg = window.FFmpeg && window.FFmpeg.createFFmpeg;
        if (typeof createFFmpeg !== 'function') {
          throw new Error('FFmpeg loader did not expose createFFmpeg');
        }

        ffmpeg = createFFmpeg({
          log: false,
          corePath: absolute(CORE_JS),
        });
        await ffmpeg.load();

        ready = true;
        initError = null;
        return ffmpeg;
      } catch (err) {
        initError = err;
        ready = false;
        throw err;
      } finally {
        loading = false;
        if (!ready) loadPromise = null;
      }
    })();

    return loadPromise;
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
      try { ffmpeg.FS('unlink', inputName); } catch (e) {}
      try { ffmpeg.FS('unlink', outputName); } catch (e) {}

      ffmpeg.FS('writeFile', inputName, inputFile);

      await ffmpeg.run(...args);

      if (!readOutput || outputName.includes('%')) return null;
      return ffmpeg.FS('readFile', outputName);
    } finally {
      try { ffmpeg.FS('unlink', inputName); } catch (e) {}
      // Output files are kept in the in-memory FS on purpose: some operations
      // (e.g. GIF palette) reuse a file produced by a previous run.
      busy = false;
    }
  }

  async function reset() {
    busy = false;
    ready = false;
    ffmpeg = null;
    initError = null;
    loadPromise = null;
    loading = false;
  }

  function instance() { return ffmpeg; }

  return { process, isReady, isBusy, init, reset, ensureLoaded, instance };
})();
