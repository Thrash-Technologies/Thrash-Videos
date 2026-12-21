/* Thrash Video Tools — application controller */

const app = (() => {
  const navItems = document.querySelectorAll('.nav-item');
  const toolPanels = document.querySelectorAll('.tool-panel');
  const toolButtons = {
    compressor: document.getElementById('btnCompress'),
    trimmer: document.getElementById('btnTrim'),
    gif: document.getElementById('btnGif'),
    audio: document.getElementById('btnAudio'),
    frames: document.getElementById('btnFrames'),
  };
  const ops = {
    compressor: videoOperations.compress,
    trimmer: videoOperations.trim,
    gif: videoOperations.toGif,
    audio: videoOperations.extractAudio,
    frames: videoOperations.extractFrames,
  };
  const statusIds = {
    compressor: 'statusCompress',
    trimmer: 'statusTrim',
    gif: 'statusGif',
    audio: 'statusAudio',
    frames: 'statusFrames',
  };
  const outputIds = {
    compressor: 'outputCompress',
    trimmer: 'outputTrim',
    gif: 'outputGif',
    audio: 'outputAudio',
    frames: 'outputFrames',
  };

  let currentTool = 'compressor';
  let mediaDuration = 0;
  let trimTimeRange = null;
  let gifTimeRange = null;

  // Draggable start/end range synced with the time text inputs.
  function wireTimeRange(containerId, startId, endId) {
    const startInput = document.getElementById(startId);
    const endInput = document.getElementById(endId);
    const control = trimRange.create(document.getElementById(containerId), {
      format: core.formatTime,
      onChange: (start, end) => {
        startInput.value = core.formatTime(start);
        endInput.value = core.formatTime(end);
      },
    });
    const syncFromInputs = () => {
      if (mediaDuration <= 0) return;
      const s = core.parseTime(startInput.value);
      const e = core.parseTime(endInput.value);
      if (s == null || e == null || s < 0 || s >= e || e > mediaDuration + 0.0005) return;
      control.setRange(s, Math.min(e, mediaDuration));
    };
    startInput.addEventListener('input', syncFromInputs);
    endInput.addEventListener('input', syncFromInputs);
    return control;
  }

  function setTimeFields(duration) {
    if (!(duration > 0)) {
      ['trimStart', 'trimEnd', 'gifStart', 'gifEnd'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      return;
    }
    [['trimStart', 0], ['trimEnd', duration], ['gifStart', 0], ['gifEnd', duration]].forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.value = core.formatTime(value);
    });
  }

  // Remember the last tool and option values between visits (storage failures are ignored).
  const STORE_KEY = 'thrash-videos:ui';
  function readSaved() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; }
  }
  function writeSaved(patch) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...readSaved(), ...patch })); } catch { /* storage blocked */ }
  }
  const savedUi = readSaved();
  const optionControls = document.querySelectorAll('.tool-panel select[id], .tool-panel input[type="number"][id]');

  // Register status elements with core
  Object.entries(statusIds).forEach(([tool, id]) => {
    core.registerStatus(tool, document.getElementById(id));
  });

  function showTool(tool) {
    currentTool = tool;
    writeSaved({ tool });
    navItems.forEach((n) => {
      const active = n.dataset.tool === tool;
      n.classList.toggle('active', active);
      n.setAttribute('aria-pressed', active);
    });
    toolPanels.forEach((p) => {
      p.classList.toggle('active', p.id === 'tool-' + tool);
    });
    // Enable/disable action button based on file presence
    updateActionButton();
    core.clearStatus(tool);
    const output = document.getElementById(outputIds[tool]);
    if (output) output.style.display = 'none';
  }

  function updateActionButton() {
    const hasFile = !!fileHandler.getCurrentFile();
    Object.values(toolButtons).forEach((b) => {
      if (b) b.disabled = !hasFile;
    });
  }

  async function runCurrentTool() {
    const tool = currentTool;
    const btn = toolButtons[tool];
    const fn = ops[tool];
    if (!fn) return;

    btn.disabled = true;
    try {
      await fn();
    } catch (err) {
      const friendly = core.friendlyError(err);
      core.setStatus(tool, friendly, 'failed');
      console.error('[Thrash Video Tools]', err);
    } finally {
      btn.disabled = !fileHandler.getCurrentFile();
    }
  }

  // Wire per-tool option fields (show/hide dependent inputs)
  function wireOptions() {
    // GIF width custom toggle
    const gifWidth = document.getElementById('gifWidth');
    const gifCustom = document.getElementById('gifWidthCustom');
    if (gifWidth && gifCustom) {
      gifWidth.addEventListener('change', () => {
        gifCustom.style.display = gifWidth.value === 'custom' ? 'inline-block' : 'none';
      });
    }
    // Frames mode / interval / quality toggles
    const framesMode = document.getElementById('framesMode');
    const framesInterval = document.getElementById('framesInterval');
    const framesIntervalCustom = document.getElementById('framesIntervalCustom');
    const framesFormat = document.getElementById('framesFormat');
    const framesQualityField = document.getElementById('framesQualityField');
    const framesTimestampsField = document.getElementById('framesTimestampsField');
    if (framesMode && framesInterval && framesIntervalCustom && framesFormat && framesQualityField && framesTimestampsField) {
      const refresh = () => {
        const mode = framesMode.value;
        const custom = framesInterval.value === 'custom';
        framesIntervalCustom.style.display = custom ? 'inline-block' : 'none';
        framesQualityField.style.display = framesFormat.value === 'jpg' ? 'flex' : 'none';
        framesTimestampsField.style.display = mode === 'timestamps' ? 'flex' : 'none';
      };
      framesMode.addEventListener('change', refresh);
      framesInterval.addEventListener('change', refresh);
      framesFormat.addEventListener('change', refresh);
      refresh();
    }
    // Audio bitrate field only relevant for lossy
    const audioFormat = document.getElementById('audioFormat');
    const audioBitrateField = document.getElementById('audioBitrateField');
    if (audioFormat && audioBitrateField) {
      const refresh = () => {
        const lossy = audioFormat.value === 'mp3' || audioFormat.value === 'aac';
        audioBitrateField.style.display = lossy ? 'flex' : 'none';
      };
      audioFormat.addEventListener('change', refresh);
      refresh();
    }
  }

  function init() {
    // Tab navigation
    navItems.forEach((n) => {
      n.addEventListener('click', () => showTool(n.dataset.tool));
    });

    // Action buttons
    Object.entries(toolButtons).forEach(([tool, btn]) => {
      if (btn) btn.addEventListener('click', () => runCurrentTool());
    });

    // Draggable trim ranges + file handler
    trimTimeRange = wireTimeRange('trimRange', 'trimStart', 'trimEnd');
    gifTimeRange = wireTimeRange('gifRange', 'gifStart', 'gifEnd');

    fileHandler.init((payload) => {
      videoOperations.cleanup();
      Object.keys(statusIds).forEach((t) => core.clearStatus(t));
      updateActionButton();
      // Attach preview to each tool's video element
      ['previewTrim', 'previewGif', 'previewFrames'].forEach((vid) => {
        videoPreview.attach(vid, payload.url);
      });
      // Reset the drag ranges and time fields to the whole video
      const dur = payload.meta && payload.meta.duration;
      mediaDuration = dur || 0;
      [trimTimeRange, gifTimeRange].forEach((r) => r && r.setDuration(mediaDuration));
      setTimeFields(mediaDuration);
    }, () => {
      videoOperations.cleanup();
      Object.keys(statusIds).forEach((t) => core.clearStatus(t));
      updateActionButton();
      mediaDuration = 0;
      [trimTimeRange, gifTimeRange].forEach((r) => r && r.setDuration(0));
      setTimeFields(0);
    });

    // Restore saved options before wiring dependent fields.
    optionControls.forEach((el) => {
      const v = savedUi.options ? savedUi.options[el.id] : undefined;
      if (v === undefined) return;
      if (el.tagName === 'SELECT') {
        if ([...el.options].some((o) => o.value === String(v))) el.value = v;
      } else {
        el.value = v;
      }
    });
    function saveOptions() {
      const options = {};
      optionControls.forEach((el) => { options[el.id] = el.value; });
      writeSaved({ options });
    }
    optionControls.forEach((el) => {
      el.addEventListener('change', saveOptions);
      el.addEventListener('input', saveOptions);
    });

    wireOptions();
    // Refresh dependent field visibility for restored select values.
    optionControls.forEach((el) => { if (el.tagName === 'SELECT') el.dispatchEvent(new Event('change')); });

    // Ctrl/Cmd+Enter runs the active tool.
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'Enter') return;
      const target = e.target;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        if (!(target.tagName === 'INPUT' && target.type === 'file')) return;
      }
      const btn = toolButtons[currentTool];
      if (!btn || btn.disabled) return;
      e.preventDefault();
      btn.click();
    });

    // Show the remembered tool (or the default).
    const initialTool = savedUi.tool && toolButtons[savedUi.tool] ? savedUi.tool : 'compressor';
    showTool(initialTool);

    // Engine preload notice (lazy; loads on first operation)
    const toast = document.getElementById('engineToast');
    if (toast) toast.style.display = 'none';
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', () => {
  app.init();
});
