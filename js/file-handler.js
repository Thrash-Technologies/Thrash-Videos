/* Thrash Video Tools — file input & metadata */

const fileHandler = (() => {
  const supportedTypes = [
    'video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska',
    'video/x-msvideo', 'video/ogg',
  ];

  let currentFile = null;
  let currentUrl = null;

  const el = {
    input: document.getElementById('fileInput'),
    dropZone: document.getElementById('dropZone'),
    clearBtn: document.getElementById('clearFile'),
    preview: document.getElementById('previewContainer'),
    info: document.getElementById('fileInfo'),
    name: document.getElementById('metaName'),
    size: document.getElementById('metaSize'),
    duration: document.getElementById('metaDuration'),
    dimensions: document.getElementById('metaDimensions'),
    format: document.getElementById('metaFormat'),
  };

  function init(onFileReady, onFileCleared) {
    el.input.addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (f) handleFile(f, onFileReady);
    });

    // Drag & drop
    el.dropZone.addEventListener('click', (e) => {
      if (e.target !== el.input) el.input.click();
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      el.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.dropZone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      el.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        el.dropZone.classList.remove('dragover');
      });
    });
    el.dropZone.addEventListener('drop', (e) => {
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f, onFileReady);
    });

    el.clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearFile();
      if (onFileCleared) onFileCleared();
    });
  }

  function handleFile(file, onFileReady) {
    if (!validate(file)) return;
    currentFile = file;
    clearToolPreviews();

    // Release any previous preview URL
    if (currentUrl) {
      core.revokeObjectURL(currentUrl);
      currentUrl = null;
    }

    currentUrl = core.createObjectURL(file);
    const fileUrl = currentUrl;

    // Update info UI
    el.name.textContent = file.name;
    el.size.textContent = core.formatBytes(file.size);
    el.info.style.display = 'block';
    el.clearBtn.style.display = 'inline-block';
    el.preview.innerHTML = '';

    readMetadata(file, fileUrl).then((meta) => {
      if (currentFile !== file) return;
      if (meta.duration) el.duration.textContent = core.formatTime(meta.duration);
      if (meta.dimensions) el.dimensions.textContent = meta.dimensions.width + 'x' + meta.dimensions.height;
      if (meta.format) el.format.textContent = meta.format;
      el.preview.appendChild(buildPreview(fileUrl));
      if (onFileReady) onFileReady({ file, url: fileUrl, meta });
    }).catch((err) => {
      if (currentFile !== file) return;
      console.error('[Thrash Video Tools] Failed to read video metadata:', err);
      el.preview.appendChild(buildPreview(fileUrl));
      if (onFileReady) onFileReady({ file, url: fileUrl, meta: {} });
    });
  }

  function validate(file) {
    if (!file) return false;
    const name = file.name.toLowerCase();
    const okExt = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v', '.ogg'].some((ext) => name.endsWith(ext));
    if (file.type && !file.type.startsWith('video/') && !okExt) {
      alert('Please select a video file.');
      return false;
    }
    if (!okExt && !supportedTypes.includes(file.type)) {
      alert('Unsupported file type. Try MP4, WebM, MOV, MKV, AVI, M4V, or OGG.');
      return false;
    }
    return true;
  }

  function readMetadata(file, url) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.src = url;
      const timeout = setTimeout(() => finish({}), 3000);
      const finish = (meta) => {
        clearTimeout(timeout);
        video.remove();
        resolve(meta);
      };
      const loaded = () => {
        try {
          const duration = video.duration || 0;
          const dimensions = { width: video.videoWidth, height: video.videoHeight };
          let format = file.type ? file.type.replace('video/', '').toUpperCase() : file.name.split('.').pop().toUpperCase();
          finish({ duration, dimensions, format });
        } catch (e) {
          finish({});
        }
      };
      video.addEventListener('loadedmetadata', loaded, { once: true });
      video.addEventListener('error', () => finish({}), { once: true });
    });
  }

  function buildPreview(url) {
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    video.style.width = '100%';
    video.style.display = 'block';
    return video;
  }

  function clearFile() {
    currentFile = null;
    clearToolPreviews();
    if (currentUrl) {
      core.revokeObjectURL(currentUrl);
      currentUrl = null;
    }
    el.input.value = '';
    el.info.style.display = 'none';
    el.clearBtn.style.display = 'none';
    el.preview.innerHTML = '';
    el.name.textContent = '';
    el.size.textContent = '';
    el.duration.textContent = '—';
    el.dimensions.textContent = '—';
    el.format.textContent = '—';
    // Disable all tool buttons
    document.querySelectorAll('button[id^="btn"]').forEach((b) => { b.disabled = true; });
  }

  function clearToolPreviews() {
    document.querySelectorAll('.preview-wrap video').forEach((video) => {
      video.pause();
      video.removeAttribute('src');
      video.load();
    });
  }

  function getCurrentFile() { return currentFile; }
  function getCurrentUrl() { return currentUrl; }

  return { init, getCurrentFile, getCurrentUrl, clearFile };
})();
