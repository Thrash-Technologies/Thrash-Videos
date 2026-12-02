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

  // User-friendly error messages
  function friendlyError(err) {
    const msg = String(err && err.message ? err.message : err);
    const lower = msg.toLowerCase();
    if (lower.includes('ffmpeg') || lower.includes('wasm') || lower.includes('engine')) {
      return 'Video processing engine failed to load or run. Make sure assets/ffmpeg/core.js and core.wasm are present.';
    }
    if (lower.includes('memory') || lower.includes('out of memory')) {
      return 'Not enough memory to process this video. Try a smaller file or lower resolution.';
    }
    if (lower.includes('codec') || lower.includes('unsupported') || lower.includes('invalid')) {
      return 'Unsupported video format or codec. Try MP4 (H.264) or WebM.';
    }
    if (lower.includes('audio') || lower.includes('no stream')) {
      return 'This video has no audio stream to extract.';
    }
    if (lower.includes('time') || lower.includes('range')) {
      return 'Invalid time range. Start must be before end and within the video.';
    }
    return 'Processing failed: ' + msg;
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
  };
})();
