/* Thrash Video Tools — the five video operations */

const videoOperations = (() => {
  const activeBlobUrls = [];
  const toolBlobUrls = {};
  let lastFramesZipUrl = null;

  function revokeToolUrls(toolId) {
    const list = toolBlobUrls[toolId];
    if (!list) return;
    list.forEach((u) => core.revokeObjectURL(u));
    list.length = 0;
  }

  function makeUrl(toolId, blob) {
    const url = core.createObjectURL(blob);
    activeBlobUrls.push(url);
    (toolBlobUrls[toolId] = toolBlobUrls[toolId] || []).push(url);
    return url;
  }

  function presetCrf(preset) {
    return { low: '18', balanced: '23', high: '28' }[preset] || '23';
  }

  function resolutionFilter(res, vidW, vidH) {
    if (res === 'original') return null;
    const map = { '1080p': '1920', '720p': '1280', '480p': '854', '360p': '640' };
    const w = map[res];
    if (!w) return null;
    // Preserve aspect ratio: scale width, height -2 (even height required by many encoders)
    return 'scale=' + w + ':-2:flags=lanczos';
  }

  function finishOutput(toolId, bytes, filename, sizeElId, dlId, previewId, previewType) {
    revokeToolUrls(toolId);
    const blob = new Blob([bytes], { type: mimeFor(filename) });
    const url = makeUrl(toolId, blob);

    const sizeEl = document.getElementById(sizeElId);
    if (sizeEl) sizeEl.textContent = core.formatBytes(bytes.length);

    const dl = document.getElementById(dlId);
    if (dl) {
      dl.href = url;
      dl.download = filename;
      dl.style.display = 'inline-block';
    }

    const output = document.getElementById(toolId === 'compressor' ? 'outputCompress' :
      toolId === 'trimmer' ? 'outputTrim' :
      toolId === 'gif' ? 'outputGif' :
      toolId === 'audio' ? 'outputAudio' : 'outputFrames');
    if (output) output.style.display = 'block';

    if (previewId && previewType) {
      const prev = document.getElementById(previewId);
      if (prev) {
        if (previewType === 'gif' || previewType === 'image') {
          prev.src = url;
          prev.style.display = 'block';
        } else if (previewType === 'audio' || previewType === 'video') {
          prev.src = url;
          prev.style.display = 'block';
        }
      }
    }

    core.setStatus(toolId, 'Completed.', 'completed');
    return { url, bytes, filename };
  }

  function mimeFor(filename) {
    const ext = filename.toLowerCase().split('.').pop();
    const map = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif',
      mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac', flac: 'audio/flac',
      png: 'image/png', jpg: 'image/jpeg', zip: 'application/zip' };
    return map[ext] || 'application/octet-stream';
  }

  async function requireFile() {
    const file = fileHandler.getCurrentFile();
    if (!file) throw new Error('Please select a video file first.');
    return file;
  }

  async function readFileBytes(file) {
    return new Uint8Array(await file.arrayBuffer());
  }

  function sourceBase(file) {
    return (file && file.name ? file.name : 'video').replace(/\.[^/.]+$/, '') || 'video';
  }

  // ---- 1. Compressor ----
  async function compress() {
    const file = await requireFile();
    const preset = document.getElementById('compPreset').value;
    const resolution = document.getElementById('compResolution').value;
    const format = document.getElementById('compFormat').value;

    core.setStatus('compressor', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const meta = await readVideoMeta(file);

    const vf = resolutionFilter(resolution, meta.width, meta.height);
    const crf = presetCrf(preset);
    const outName = 'output.' + format;

    const args = ['-i', 'input'];
    if (vf) args.push('-vf', vf);
    if (format === 'mp4') {
      args.push('-c:v', 'libx264', '-crf', crf, '-preset', 'medium', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart');
    } else {
      args.push('-c:v', 'libvpx-vp9', '-crf', crf, '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k');
    }
    args.push(outName);

    core.setStatus('compressor', 'Loading engine...', 'processing');
    const result = await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: outName });

    const reduction = ((1 - result.length / bytes.length) * 100).toFixed(1);
    const redEl = document.getElementById('outReductionComp');
    if (redEl) redEl.textContent = reduction + '%';

    return finishOutput('compressor', result, sourceBase(file) + '_compressed.' + format, 'outSizeComp', 'dlComp', null, null);
  }

  // ---- 2. Trimmer ----
  async function trim() {
    const file = await requireFile();
    const startSec = core.parseTime(document.getElementById('trimStart').value);
    const endSec = core.parseTime(document.getElementById('trimEnd').value);
    const format = document.getElementById('trimFormat').value;

    if (startSec == null || endSec == null) throw new Error('Enter valid start and end times (hh:mm:ss.ms).');
    if (startSec >= endSec) throw new Error('Start time must be earlier than end time.');
    const meta = await readVideoMeta(file);
    if (meta.duration && endSec > meta.duration) throw new Error('End time exceeds video duration.');

    core.setStatus('trimmer', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const dur = endSec - startSec;
    const outName = 'output.' + format;

    // Seek before -i for speed. MP4 can stream-copy; WebM must re-encode.
    const args = ['-ss', core.formatTime(startSec), '-to', core.formatTime(endSec), '-i', 'input'];
    if (format === 'webm') {
      args.push('-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-c:a', 'libopus');
    } else {
      args.push('-c', 'copy');
    }
    args.push(outName);

    core.setStatus('trimmer', 'Loading engine...', 'processing');
    const result = await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: outName });

    return finishOutput('trimmer', result, sourceBase(file) + '_trimmed.' + format, 'outSizeTrim', 'dlTrim', 'previewTrimOutput', 'video');
  }

  // ---- 3. GIF ----
  async function toGif() {
    const file = await requireFile();
    const startSec = core.parseTime(document.getElementById('gifStart').value);
    const endSec = core.parseTime(document.getElementById('gifEnd').value);
    const fps = document.getElementById('gifFps').value;
    const widthSel = document.getElementById('gifWidth').value;
    const customW = document.getElementById('gifWidthCustom').value;

    if (startSec == null || endSec == null) throw new Error('Enter valid start and end times.');
    if (startSec >= endSec) throw new Error('Start time must be earlier than end time.');
    const meta = await readVideoMeta(file);
    if (meta.duration && endSec > meta.duration) throw new Error('End time exceeds video duration.');

    let width = 480;
    if (widthSel === 'custom') {
      width = parseInt(customW, 10) || 480;
    } else {
      width = parseInt(widthSel, 10);
    }

    const duration = endSec - startSec;
    // Warn on potentially large output
    const estFrames = Math.ceil(duration * fps);
    if (estFrames > 1000) {
      if (!confirm('This will generate about ' + estFrames + ' frames and may produce a large GIF. Continue?')) {
        core.setStatus('gif', 'Cancelled.', 'idle');
        return;
      }
    }

    core.setStatus('gif', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);

    const filter = 'fps=' + fps + ',scale=' + width + ':-2:flags=lanczos,split[s0][s1];' +
      '[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse';
    const args = ['-ss', core.formatTime(startSec), '-t', core.formatTime(duration), '-i', 'input',
      '-filter_complex', filter, '-loop', '0', '-y', 'output.gif'];
    const result = await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: 'output.gif' });

    return finishOutput('gif', result, sourceBase(file) + '.gif', 'outSizeGif', 'dlGif', 'gifPreview', 'gif');
  }

  // ---- 4. Extract Audio ----
  async function extractAudio() {
    const file = await requireFile();
    const format = document.getElementById('audioFormat').value;

    // Detect audio stream via ffprobe-like: just attempt; if no audio, ffmpeg errors. We'll try stream copy first for compatible pairs.
    core.setStatus('audio', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const outName = 'output.' + format;

    let args;
    if (format === 'wav') {
      args = ['-i', 'input', '-vn', '-c:a', 'pcm_s16le', outName];
    } else if (format === 'flac') {
      args = ['-i', 'input', '-vn', '-c:a', 'flac', outName];
    } else if (format === 'aac') {
      const bitrate = document.getElementById('audioBitrate').value || '128k';
      args = ['-i', 'input', '-vn', '-c:a', 'aac', '-b:a', bitrate, outName];
    } else { // mp3
      const bitrate = document.getElementById('audioBitrate').value || '128k';
      args = ['-i', 'input', '-vn', '-c:a', 'libmp3lame', '-b:a', bitrate, outName];
    }

    core.setStatus('audio', 'Loading engine...', 'processing');
    try {
      const result = await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: outName });
      return finishOutput('audio', result, sourceBase(file) + '.' + format, 'outSizeAudio', 'dlAudio', 'previewAudio', 'audio');
    } catch (err) {
      const msg = core.friendlyError(err);
      if (msg.toLowerCase().includes('audio') || msg.toLowerCase().includes('stream')) {
        throw new Error('This video has no audio stream to extract.');
      }
      throw err;
    }
  }

  // ---- 5. Video to Frames ----
  async function extractFrames() {
    const file = await requireFile();
    const mode = document.getElementById('framesMode').value;
    const format = document.getElementById('framesFormat').value;
    const quality = document.getElementById('framesQuality').value;
    const meta = await readVideoMeta(file);

    core.setStatus('frames', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const pattern = 'frame-%03d.' + ext;

    let args;
    if (mode === 'interval') {
      let intervalSel = document.getElementById('framesInterval').value;
      let interval = parseInt(intervalSel, 10);
      if (intervalSel === 'custom') {
        interval = parseInt(document.getElementById('framesIntervalCustom').value, 10) || 1;
      }
      if (!interval || interval < 1) interval = 1;
      const fps = 1 / interval;
      const vf = 'fps=' + fps;
      const enc = format === 'jpg' ? ['-qscale:v', String(Math.round((1 - quality) * 31))] : [];
      args = ['-i', 'input', '-vf', vf, ...enc, pattern];
    } else {
      // Specific timestamps input (comma-separated seconds or hh:mm:ss.ms)
      const tsInput = document.getElementById('framesTimestamps').value || '';
      const timestamps = tsInput.split(',').map((s) => core.parseTime(s)).filter((t) => t != null);
      if (timestamps.length === 0) throw new Error('Enter at least one timestamp.');
      if (meta.duration) {
        timestamps.forEach((t) => { if (t > meta.duration) throw new Error('Timestamp ' + core.formatTime(t) + ' exceeds video duration.'); });
      }
      // Extract each timestamp individually (one output each); ffmpeg can't do multiple -ss in one run cleanly,
      // so we loop sequential runs.
      return await extractFramesByTimestamps(bytes, timestamps, format, quality, meta);
    }

    core.setStatus('frames', 'Loading engine...', 'processing');
    await ffmpegEngine.init();
    const ff = ffmpegEngine.instance();
    ff.FS('readdir', '.')
      .filter((name) => /^frame-\d+\.(png|jpg)$/.test(name))
      .forEach((name) => ff.FS('unlink', name));
    await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: pattern, readOutput: false });

    // Read all generated frame files from FFmpeg MEMFS
    const allNames = ff ? ff.FS('readdir', '.') : [];
    const interval = frameIntervalSeconds();
    const prefix = 'frame-';
    const files = allNames
      .filter((n) => n.startsWith(prefix) && n.endsWith('.' + ext))
      .sort()
      .map((n) => {
        let data;
        try { data = ff.FS('readFile', n); } catch (e) { data = new Uint8Array(0); }
        const idx = parseInt(n.replace(prefix, '').replace('.' + ext, ''), 10) || 0;
        return { name: n, data, ts: core.formatTime((idx - 1) * interval) };
      });
    return await buildFramesOutput(files, format);
  }

  function frameIntervalSeconds() {
    const sel = document.getElementById('framesInterval').value;
    if (sel === 'custom') return parseInt(document.getElementById('framesIntervalCustom').value, 10) || 1;
    return parseInt(sel, 10) || 1;
  }

  async function extractFramesByTimestamps(bytes, timestamps, format, quality, meta) {
    const grid = document.getElementById('frameGrid');
    grid.innerHTML = '';
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const allFiles = [];
    let count = 0;

    for (let i = 0; i < timestamps.length; i++) {
      const t = timestamps[i];
      const outName = 'frame_' + i + '.' + ext;
      const enc = format === 'jpg' ? ['-qscale:v', String(Math.round((1 - quality) * 31))] : [];
      const args = ['-ss', core.formatTime(t), '-i', 'input', '-frames:v', '1', ...enc, outName];
      core.setStatus('frames', 'Extracting frame ' + (i + 1) + ' of ' + timestamps.length + '...', 'processing');
      try {
        const data = await ffmpegEngine.process({ inputFile: bytes, inputName: 'input', args, outputName: outName });
        allFiles.push({ name: outName, data, ts: core.formatTime(t) });
        count++;
      } catch (err) {
        core.setStatus('frames', 'Skipped frame ' + (i + 1) + ': ' + core.friendlyError(err), 'idle');
      }
    }

    return await buildFramesOutput(allFiles, format, count);
  }

  async function buildFramesOutput(files, format, countOverride) {
    revokeToolUrls('frames');
    lastFramesZipUrl = null;
    const grid = document.getElementById('frameGrid');
    grid.innerHTML = '';
    const countEl = document.getElementById('frameCount');
    const zipBtn = document.getElementById('dlFramesZip');

    const count = countOverride !== undefined ? countOverride : files.length;
    if (countEl) countEl.textContent = count;

    for (const f of files) {
      const url = makeUrl('frames', new Blob([f.data], { type: mimeFor(f.name) }));
      const item = document.createElement('div');
      item.className = 'frame-item';
      item.innerHTML = '<img src="' + url + '" alt="frame"><div class="ts">' + f.ts + '</div>' +
        '<a class="dl" href="' + url + '" download="' + f.name + '">Download</a>';
      grid.appendChild(item);
    }

    // ZIP download
    zipBtn.onclick = async (e) => {
      e.preventDefault();
      core.setStatus('frames', 'Building ZIP...', 'processing');
      const zipFiles = files.map((f) => ({ name: f.name, data: f.data }));
      const blob = zipHandler.createZip(zipFiles);
      if (lastFramesZipUrl) core.revokeObjectURL(lastFramesZipUrl);
      const url = makeUrl('frames', blob);
      lastFramesZipUrl = url;
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thrash-frames.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      core.setStatus('frames', 'Completed. ' + count + ' frames.', 'completed');
    };
    zipBtn.style.display = 'inline-block';

    const output = document.getElementById('outputFrames');
    if (output) output.style.display = 'block';
    core.setStatus('frames', 'Completed.', 'completed');
    return { count };
  }

  async function readVideoMeta(file) {
    // Reuse duration/dimensions from a probe via a temporary video element
    return new Promise((resolve) => {
      const url = fileHandler.getCurrentUrl();
      if (!url) return resolve({});
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.src = url;
      const timeout = setTimeout(() => finish({}), 3000);
      const finish = (meta) => {
        clearTimeout(timeout);
        video.remove();
        resolve(meta);
      };
      const done = () => {
        finish({ duration: video.duration || 0, width: video.videoWidth, height: video.videoHeight });
      };
      video.addEventListener('loadedmetadata', done, { once: true });
      video.addEventListener('error', () => finish({}), { once: true });
    });
  }

  // Cleanup all active object URLs and reset output/preview UI
  function cleanup() {
    activeBlobUrls.forEach((u) => core.revokeObjectURL(u));
    activeBlobUrls.length = 0;
    Object.keys(toolBlobUrls).forEach((k) => { toolBlobUrls[k].length = 0; });
    lastFramesZipUrl = null;
    document.querySelectorAll('.output').forEach((o) => { o.style.display = 'none'; });
    ['dlComp', 'dlTrim', 'dlGif', 'dlAudio'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.removeAttribute('href'); el.style.display = 'none'; }
    });
    const zipBtn = document.getElementById('dlFramesZip');
    if (zipBtn) { zipBtn.onclick = null; zipBtn.style.display = 'none'; }
    ['previewTrim', 'previewTrimOutput', 'gifPreview', 'previewAudio'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        if (typeof el.pause === 'function') el.pause();
        el.removeAttribute('src');
        el.style.display = 'none';
      }
    });
    const grid = document.getElementById('frameGrid');
    if (grid) grid.innerHTML = '';
    const countEl = document.getElementById('frameCount');
    if (countEl) countEl.textContent = '0';
  }

  return { compress, trim, toGif, extractAudio, extractFrames, cleanup };
})();
