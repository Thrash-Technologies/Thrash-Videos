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

**Video Compressor:** re-encode with Low / Balanced / High presets and resolution options — output size and size reduction displayed.
**Video Trimmer:** drag the start/end handles (or move the selected range) below the preview, or type exact times — stream-copy trim for fast cuts when compatible. The trimmed result gets an inline preview player in the Output section.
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
# 3. Add a compatible FFmpeg.wasm 0.11.x single-threaded build
mkdir -p assets/ffmpeg
cp /path/to/core.js assets/ffmpeg/core.js
cp /path/to/core.wasm assets/ffmpeg/core.wasm
# 4. Open index.html in a modern browser or serve via GitHub Pages
```

The FFmpeg.wasm core files are not included in this repository. Provide the matching `core.js` and `core.wasm` files from a compatible FFmpeg.wasm 0.11.x single-threaded build; the app lazy-loads them from `assets/ffmpeg/` on the first operation and reports a clear error if they are missing. The core files must be served from the same origin as the app.

## Usage

Selecting a new video file or clearing the current one removes previous outputs and frees their memory.

Options and the active tool are remembered in local storage for your next visit. Press `Ctrl+Enter` (`Cmd+Enter` on macOS) to run the active tool.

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
├── assets/ffmpeg/      # add compatible FFmpeg.wasm core files to run tools
├── css/style.css       # standalone stylesheet; index.html currently uses inline styles
└── js/                 # app logic, 8 modules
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

FFmpeg.wasm is vendored under `assets/ffmpeg/` (loader, core and WASM) — no CDN, no uploads. The first visit registers `coi-serviceworker.min.js` to enable `SharedArrayBuffer`, then reloads once; afterwards every tool works offline on GitHub Pages.

## License

GPL-3.0. See `LICENSE`.

## Privacy

No video uploads, no remote processing, no analytics, no tracking, no accounts. Processing happens entirely in your browser.

## Connect

[![GitHub](https://img.shields.io/badge/GitHub-fed001?logo=github&logoColor=1a1a00)](https://github.com/thrash-tech)
[![Thrash Tech](https://img.shields.io/badge/Thrash_Tech-2d2d2d?logo=googlechrome&logoColor=fed001)](https://thrash.tech)
