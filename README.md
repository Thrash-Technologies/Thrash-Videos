<div align="left">

# Thrash Video Tools

**Browser-based video utilities — compress, trim, GIF, extract audio, frames. All processing local. No uploads. No accounts. No ads.**

</div>

[![HTML5](https://img.shields.io/badge/HTML5-fed001?logo=html5&logoColor=1a1a00)](https://developer.mozilla.org/docs/Web/HTML)
[![JavaScript](https://img.shields.io/badge/JavaScript-2d2d2d?logo=javascript&logoColor=fed001)](https://developer.mozilla.org/docs/Web/JavaScript)
[![FFmpeg.wasm](https://img.shields.io/badge/FFmpeg.wasm-fed001?logo=ffmpeg&logoColor=1a1a00)](https://ffmpegwasm.netlify.app/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-2d2d2d?logo=webassembly&logoColor=fed001)](https://webassembly.org/)
[![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-fed001?logo=githubpages&logoColor=1a1a00)](https://pages.github.com/)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPLv3-2d2d2d?logo=gnu&logoColor=fed001)](LICENSE)

## Preview

<p align="center"><img src="preview/compressor.png" width="48%" alt="Thrash Video Tools compressor screen"><img src="preview/trimmer.png" width="48%" alt="Thrash Video Tools trimmer screen"></p>

> Screenshots captured from the running app in the dark theme.

## Features

**Video Compressor:** re-encode with Low / Balanced / High presets and resolution options — output size and size reduction displayed. Smaller videos are never enlarged, and portrait videos keep their shape.
**Video Trimmer:** drag the start/end handles (or move the selected range) below the preview, or type exact times — stream-copy trim for fast cuts when compatible, re-encoding otherwise. The trimmed result gets an inline preview player in the Output section.
**Video to GIF:** drag the segment handles below the preview or type times, with 5–20 FPS and width presets — aspect ratio preserved.
**Extract Audio:** MP3 / WAV / AAC / FLAC output with bitrate selection for lossy formats — audio preview when supported.
**Video to Frames:** interval or timestamp extraction to PNG/JPG — individual downloads and ZIP export.

> Every operation runs in the browser via FFmpeg.wasm; no video is uploaded.

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/Thrash-Technologies/Thrash-Videos.git
# 2. Enter the project directory
cd Thrash-Videos
# 3. Serve the folder and open http://localhost:8000
python3 -m http.server 8000
```

FFmpeg.wasm is bundled in `assets/ffmpeg/` and loads on the first operation, so no CDN or extra download is needed.

## Usage

Selecting a new video file or clearing the current one removes previous outputs and frees their memory.

Options and the active tool are remembered in local storage for your next visit. Drop files anywhere on the page or paste them.

| Shortcut | Action |
| --- | --- |
| `Ctrl+O` | Choose files |
| `Ctrl+V` | Paste copied files or a screenshot |
| `Ctrl+Enter` | Run the active tool, also while typing in a field |

On macOS use `Cmd` instead of `Ctrl`.

```bash
# 1. Select a video file (drag-and-drop or click browse)
# 2. Choose a utility from the top navigation
# 3. Configure options for that utility
# 4. Click the action button and wait for processing
# 5. Download the output file
```

| Type | Content | Fields |
|---|---|---|
| Input | Video file | MP4, MOV, MKV, WebM, AVI, M4V, OGG |
| Compressor | preset, resolution, format | Low/Balanced/High, Original–360p, MP4/WebM |
| Trimmer | start, end, format | hh:mm:ss.ms, MP4/WebM |
| GIF | start, end, FPS, width | 5/10/15/20 FPS, 320/480/640/custom px |
| Audio | format, bitrate | MP3/WAV/AAC/FLAC, 128–320 kbps |
| Frames | mode, interval, format, quality | interval/timestamps, PNG/JPG, JPG quality |

## Project structure

```text
Thrash-Videos/
├── index.html          # single-page app, inline dark-gold styles
├── README.md           # this file
├── LICENSE             # GPL-3.0
├── manifest.json       # PWA manifest
├── preview/            # README screenshots of the app
├── sw.js               # FFmpeg headers and the offline copy of the app
├── assets/ffmpeg/      # bundled FFmpeg.wasm
├── css/shell.css       # header, tabs and drop zone shared by all Thrash tools
├── css/style.css       # standalone stylesheet; index.html currently uses inline styles
└── js/                 # app logic
    ├── register-sw.js  # installs sw.js
    ├── shell.js        # page-wide drop, paste and shortcuts, shared
    ├── app.js
    ├── core.js
    ├── file-handler.js
    ├── video-preview.js
    ├── ffmpeg-engine.js
    ├── video-operations.js
    ├── trim-range.js
    └── zip-handler.js
```

> Aim: ~10 source files. FFmpeg distribution files are excluded from that count.

## Runs fully in the browser

FFmpeg.wasm is bundled under `assets/ffmpeg/` (loader, core and WASM), so no CDN or server is used. On the first visit the service worker `sw.js` is installed and the page reloads once: FFmpeg needs `SharedArrayBuffer`, which is only available on pages with the headers that `sw.js` adds.

The app also works offline after the first visit. FFmpeg (about 25 MB) is stored the first time you run a tool, so run one tool online before you need it offline. Your files are never cached.

## License

GPL-3.0. See `LICENSE`.

## Privacy

No video uploads, no remote processing, no analytics, no tracking, no accounts. Processing happens entirely in your browser.

## Connect

[![GitHub](https://img.shields.io/badge/GitHub-fed001?logo=github&logoColor=1a1a00)](https://github.com/Thrash-Technologies)
[![Thrash Tech](https://img.shields.io/badge/Thrash_Tech-2d2d2d?logo=googlechrome&logoColor=fed001)](https://thrash.tech)
