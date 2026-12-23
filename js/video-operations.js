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

  // Scale so the shorter side matches the chosen "p" value. Smaller videos are never
  // enlarged, and both sides are kept even because H.264 requires it. The expressions
  // are evaluated by FFmpeg, so this also works when the browser cannot read the size.
  function resolutionFilter(res) {
    const target = parseInt(res, 10);
    if (!target) return EVEN_SIZE;
    const landscape = 'gte(iw,ih)';
    const w = "'if(" + landscape + ",-2,2*trunc(min(" + target + ",iw)/2))'";
    const h = "'if(" + landscape + ",2*trunc(min(" + target + ",ih)/2),-2)'";
    return 'scale=' + w + ':' + h + ':flags=lanczos';
  }

  const EVEN_SIZE = 'scale=2*trunc(iw/2):2*trunc(ih/2)';

  // Run FFmpeg, and drop the result if the user picked another video meanwhile.
  async function runFor(file, options) {
    const result = await ffmpegEngine.process(options);
    if (fileHandler.getCurrentFile() !== file) {
      throw core.userError('The input video changed while processing. Run the tool again.');
    }
    return result;
  }

  // Read and validate a start/end pair. The displayed end time is rounded to
  // milliseconds, so it may sit slightly past the real end of the video.
  async function readRange(startId, endId) {
    const start = core.parseTime(document.getElementById(startId).value);
    const end = core.parseTime(document.getElementById(endId).value);
    if (start == null || end == null || start < 0) throw core.userError('Enter valid start and end times (hh:mm:ss.ms).');
    if (start >= end) throw core.userError('Start time must be earlier than end time.');
    const { duration } = await readVideoMeta();
    if (duration && end > duration + 0.05) {
      throw core.userError('End time exceeds the video duration (' + core.formatTime(duration) + ').');
    }
    return { start, end: duration ? Math.min(end, duration) : end };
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
    if (!file) throw core.userError('Please select a video file first.');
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
    const vf = resolutionFilter(resolution);
    const crf = presetCrf(preset);
    const outName = 'output.' + format;

    const args = ['-i', 'input', '-vf', vf, '-pix_fmt', 'yuv420p'];
    if (format === 'mp4') {
      args.push('-c:v', 'libx264', '-crf', crf, '-preset', 'medium', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart');
    } else {
      args.push('-c:v', 'libvpx-vp9', '-crf', crf, '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k');
    }
    args.push(outName);

    core.setStatus('compressor', 'Loading engine...', 'processing');
    const result = await runFor(file, { inputFile: bytes, inputName: 'input', args, outputName: outName });

    const reduction = ((1 - result.length / bytes.length) * 100).toFixed(1);
    const redEl = document.getElementById('outReductionComp');
    if (redEl) redEl.textContent = reduction + '%';

    const output = finishOutput('compressor', result, sourceBase(file) + '_compressed.' + format, 'outSizeComp', 'dlComp', null, null);
    if (result.length >= bytes.length) {
      core.setStatus('compressor', 'Completed, but the result is not smaller than the original. Try the high compression preset or a lower resolution.', 'completed');
    }
    return output;
  }

  // ---- 2. Trimmer ----
  async function trim() {
    const file = await requireFile();
    const format = document.getElementById('trimFormat').value;
    const { start, end } = await readRange('trimStart', 'trimEnd');

    core.setStatus('trimmer', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const outName = 'output.' + format;
    const seek = ['-ss', core.formatTime(start), '-to', core.formatTime(end), '-i', 'input'];
    const encode = format === 'webm'
      ? ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-c:a', 'libopus']
      : ['-vf', EVEN_SIZE, '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k'];
    const run = (codecs) => runFor(file, {
      inputFile: bytes, inputName: 'input', args: [...seek, ...codecs, outName], outputName: outName,
    });

    core.setStatus('trimmer', 'Loading engine...', 'processing');
    let result;
    if (format === 'mp4') {
      // Copying the streams is fast and lossless, but MP4 cannot hold every codec (VP8, for example).
      try {
        result = await run(['-c', 'copy']);
      } catch (err) {
        if (err.forUser) throw err;
        core.setStatus('trimmer', 'Re-encoding for MP4...', 'processing');
      }
    }
    if (!result) result = await run(encode);

    return finishOutput('trimmer', result, sourceBase(file) + '_trimmed.' + format, 'outSizeTrim', 'dlTrim', 'previewTrimOutput', 'video');
  }

  // ---- 3. GIF ----
  async function toGif() {
    const file = await requireFile();
    const fps = document.getElementById('gifFps').value;
    const widthSel = document.getElementById('gifWidth').value;
    const customW = document.getElementById('gifWidthCustom').value;

    const { start, end } = await readRange('gifStart', 'gifEnd');

    let width = 480;
    if (widthSel === 'custom') {
      width = Math.max(16, Math.min(1920, parseInt(customW, 10) || 480));
    } else {
      width = parseInt(widthSel, 10);
    }

    const duration = end - start;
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
    const args = ['-ss', core.formatTime(start), '-t', core.formatTime(duration), '-i', 'input',
      '-filter_complex', filter, '-loop', '0', '-y', 'output.gif'];
    const result = await runFor(file, { inputFile: bytes, inputName: 'input', args, outputName: 'output.gif' });

    return finishOutput('gif', result, sourceBase(file) + '.gif', 'outSizeGif', 'dlGif', 'gifPreview', 'gif');
  }

  // ---- 4. Extract Audio ----
  async function extractAudio() {
    const file = await requireFile();
    const format = document.getElementById('audioFormat').value;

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
    const result = await runFor(file, { inputFile: bytes, inputName: 'input', args, outputName: outName });
    return finishOutput('audio', result, sourceBase(file) + '.' + format, 'outSizeAudio', 'dlAudio', 'previewAudio', 'audio');
  }

  // ---- 5. Video to Frames ----
  async function extractFrames() {
    const file = await requireFile();
    const mode = document.getElementById('framesMode').value;
    const format = document.getElementById('framesFormat').value;
    const quality = parseFloat(document.getElementById('framesQuality').value) || 0.8;
    const ext = format === 'jpg' ? 'jpg' : 'png';
    // FFmpeg's JPEG scale runs from 2 (best) to 31 (worst).
    const enc = ext === 'jpg' ? ['-qscale:v', String(Math.max(2, Math.round((1 - quality) * 31)))] : [];

    if (mode === 'timestamps') return extractFramesByTimestamps(file, ext, enc);

    core.setStatus('frames', 'Preparing...', 'processing');
    const bytes = await readFileBytes(file);
    const interval = frameIntervalSeconds();
    core.setStatus('frames', 'Loading engine...', 'processing');
    const collected = await runFor(file, {
      inputFile: bytes, inputName: 'input',
      args: ['-i', 'input', '-vf', 'fps=1/' + interval, ...enc, 'frame-%03d.' + ext],
      collect: /^frame-\d+\.(png|jpg)$/,
    });
    const files = collected
      .map((f) => ({ ...f, index: parseInt(f.name.slice(6), 10) }))
      .sort((a, b) => a.index - b.index)
      .map((f) => ({ name: f.name, data: f.data, ts: core.formatTime((f.index - 1) * interval) }));
    return buildFramesOutput(files);
  }

  function frameIntervalSeconds() {
    const sel = document.getElementById('framesInterval').value;
    const value = sel === 'custom' ? document.getElementById('framesIntervalCustom').value : sel;
    return Math.max(0.1, parseFloat(value) || 1);
  }

  async function extractFramesByTimestamps(file, ext, enc) {
    const raw = document.getElementById('framesTimestamps').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (!raw.length) throw core.userError('Enter at least one timestamp.');
    const { duration } = await readVideoMeta();
    const timestamps = raw.map((text) => {
      const t = core.parseTime(text);
      if (t == null || t < 0) throw core.userError('"' + text + '" is not a valid timestamp. Use hh:mm:ss.ms or seconds.');
      if (duration && t > duration) throw core.userError('Timestamp ' + core.formatTime(t) + ' exceeds the video duration.');
      return t;
    });

    const bytes = await readFileBytes(file);
    const files = [];
    const skipped = [];
    // One run per timestamp: FFmpeg cannot seek to several places in a single command.
    for (let i = 0; i < timestamps.length; i++) {
      const ts = core.formatTime(timestamps[i]);
      const outName = 'frame_' + (i + 1) + '.' + ext;
      core.setStatus('frames', 'Extracting frame ' + (i + 1) + ' of ' + timestamps.length + '...', 'processing');
      try {
        const data = await runFor(file, {
          inputFile: bytes, inputName: 'input', outputName: outName,
          args: ['-ss', ts, '-i', 'input', '-frames:v', '1', ...enc, outName],
        });
        files.push({ name: outName, data, ts });
      } catch (err) {
        if (err.forUser) throw err;
        console.warn('[Thrash Video Tools] No frame at', ts, err);
        skipped.push(ts);
      }
    }
    if (!files.length) throw core.userError('No frame could be extracted at ' + skipped.join(', ') + '.');
    return buildFramesOutput(files, skipped);
  }

  async function buildFramesOutput(files, skipped = []) {
    revokeToolUrls('frames');
    lastFramesZipUrl = null;
    const grid = document.getElementById('frameGrid');
    grid.innerHTML = '';
    const countEl = document.getElementById('frameCount');
    const zipBtn = document.getElementById('dlFramesZip');

    const count = files.length;
    const summary = 'Completed. ' + count + ' frame(s).' +
      (skipped.length ? ' No frame at ' + skipped.join(', ') + '.' : '');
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
      core.setStatus('frames', summary, 'completed');
    };
    zipBtn.style.display = 'inline-block';

    const output = document.getElementById('outputFrames');
    if (output) output.style.display = 'block';
    core.setStatus('frames', summary, 'completed');
    return { count };
  }

  function readVideoMeta() {
    const url = fileHandler.getCurrentUrl();
    return url ? core.probeVideo(url) : Promise.resolve({});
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
