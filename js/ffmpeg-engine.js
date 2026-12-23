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
  const logLines = []; // recent FFmpeg output, used to explain a failed run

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
        ffmpeg.setLogger(({ message }) => {
          logLines.push(String(message));
          if (logLines.length > 200) logLines.shift();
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
    try {
      return await ensureLoaded();
    } catch (err) {
      console.error('[Thrash Video Tools] Engine load failed:', err);
      throw core.userError('The video engine could not be loaded. Check your connection, then reload the page.');
    }
  }

  // FFmpeg.wasm does not report an exit code, so explain a missing output from its log.
  function explainFailure() {
    const log = logLines.join('\n');
    if (/matches no streams|does not contain any stream/i.test(log)) {
      return core.userError('This video does not contain the stream this tool needs (for example, no audio track).');
    }
    if (/Invalid data found|moov atom not found|could not find codec parameters/i.test(log)) {
      return core.userError('This file could not be read as a video. It may be damaged or in an unsupported format.');
    }
    if (/memory|Cannot allocate/i.test(log)) return new Error('Out of memory.');
    const last = logLines.filter((l) => /error|invalid|failed|not /i.test(l)).pop();
    return new Error(last ? last.trim().slice(0, 200) : 'FFmpeg produced no output.');
  }

  function isReady() { return ready; }
  function isBusy() { return busy; }

  function unlink(name) {
    try { ffmpeg.FS('unlink', name); } catch (e) { /* not there */ }
  }

  function listFiles(pattern) {
    return ffmpeg.FS('readdir', '.').filter((name) => pattern.test(name));
  }

  // Run one FFmpeg command on one input file. Returns the bytes of outputName, or,
  // when `collect` (a RegExp) is given, every matching file as [{ name, data }].
  // Nothing is left behind in the in-memory file system.
  async function process({ inputFile, inputName = 'input', args, outputName = 'output', collect = null }) {
    if (busy) throw core.userError('A video operation is already running. Please wait.');
    busy = true; // set before the first await so a second click cannot slip in
    const outputs = () => (collect ? listFiles(collect) : listFiles(/^/).filter((n) => n === outputName));
    try {
      await init();
      logLines.length = 0;
      outputs().forEach(unlink);
      ffmpeg.FS('writeFile', inputName, inputFile);
      try {
        await ffmpeg.run(...args);
      } catch (err) {
        await reset(); // the runtime cannot be used again after a crash
        throw err;
      }
      const files = outputs().map((name) => ({ name, data: ffmpeg.FS('readFile', name) })).filter((f) => f.data.length);
      if (!files.length) throw explainFailure();
      return collect ? files : files[0].data;
    } finally {
      if (ffmpeg) {
        unlink(inputName);
        outputs().forEach(unlink);
      }
      busy = false;
    }
  }

  async function reset() {
    ready = false;
    ffmpeg = null;
    initError = null;
    loadPromise = null;
    loading = false;
  }

  return { process, isReady, isBusy, init, reset, ensureLoaded };
})();
