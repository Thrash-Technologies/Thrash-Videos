/* Thrash Video Tools — shared utilities */

const core = (() => {
  const statusEls = {};

  // Format bytes to human readable string
  function formatBytes(bytes) {
    if (bytes == null || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  // Format seconds to hh:mm:ss.ms
  function formatTime(seconds) {
    if (seconds == null || isNaN(seconds) || seconds < 0) return '--:--:--.---';
    const totalMs = Math.round(seconds * 1000);
    const h = Math.floor(totalMs / 3600000);
    const m = Math.floor((totalMs % 3600000) / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const ms = totalMs % 1000;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' +
      String(s).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
  }

  // Parse hh:mm:ss.ms (or mm:ss.ms, ss.ms) into seconds
  function parseTime(str) {
    if (str == null || str === '') return null;
    const parts = String(str).split(':').reverse();
    let seconds = 0;
    let multiplier = 1;
    for (const part of parts) {
      const num = parseFloat(part);
      if (isNaN(num)) return null;
      seconds += num * multiplier;
      multiplier *= 60;
    }
    return seconds;
  }

  // Create a revocable object URL for a blob
  function createObjectURL(blob) {
    return URL.createObjectURL(blob);
  }

  function revokeObjectURL(url) {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  }

  // Register a status element for a tool so we can update it by id
  function registerStatus(toolId, el) {
    statusEls[toolId] = el;
  }

  function setStatus(toolId, message, type = 'idle') {
    const el = statusEls[toolId] || document.getElementById('status' + toolId.charAt(0).toUpperCase() + toolId.slice(1));
    if (!el) return;
    el.textContent = message;
    el.className = 'status';
    if (type) el.classList.add(type);
  }

  function clearStatus(toolId) {
    const el = statusEls[toolId];
    if (el) { el.textContent = ''; el.className = 'status'; }
  }

  // An error whose message is already written for the user.
  function userError(message) {
    const err = new Error(message);
    err.forUser = true;
    return err;
  }

  // User-friendly error messages
  function friendlyError(err) {
    if (err && err.forUser) return err.message;
    const msg = String(err && err.message ? err.message : err);
    if (/memory|allocation/i.test(msg)) {
      return 'Not enough memory to process this video. Try a smaller file or lower resolution.';
    }
    return 'Processing failed: ' + msg;
  }

  // Read duration and dimensions with a temporary video element.
  // Resolves to {} when the browser cannot play the format (FFmpeg may still read it).
  function probeVideo(url) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      const finish = (meta) => {
        clearTimeout(timeout);
        document.removeEventListener('visibilitychange', restart);
        video.removeAttribute('src');
        resolve(meta);
      };
      // Browsers put off loading video in a tab that is not visible, so only count visible time.
      let timeout;
      const wait = () => {
        timeout = setTimeout(() => (document.hidden ? wait() : finish({})), 5000);
      };
      wait();
      document.addEventListener('visibilitychange', restart);
      function restart() {
        clearTimeout(timeout);
        wait();
      }
      const done = () => {
        const duration = Number.isFinite(video.duration) ? video.duration : 0;
        finish({ duration, width: video.videoWidth, height: video.videoHeight });
      };
      video.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(video.duration)) return done();
        // Recorded WebM files have no stored duration: seeking past the end makes the browser find it.
        video.addEventListener('durationchange', () => { if (Number.isFinite(video.duration)) done(); });
        video.currentTime = 1e9;
      }, { once: true });
      video.addEventListener('error', () => finish({}), { once: true });
      video.src = url;
    });
  }

  return {
    formatBytes,
    formatTime,
    parseTime,
    createObjectURL,
    revokeObjectURL,
    registerStatus,
    setStatus,
    clearStatus,
    friendlyError,
    userError,
    probeVideo,
  };
})();
