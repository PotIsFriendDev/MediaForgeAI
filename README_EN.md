# MediaForgeAI

> LLM produces structured intent JSON, never raw ffmpeg commands.

MediaForgeAI is the compiled distribution of [ffmpeg-toolchain](https://github.com/anomalyco/ffmpeg-toolchain),
turning natural-language instructions into ffmpeg effects via a strictly-typed
pipeline. The LLM **never** writes shell strings or filter strings — it only
emits JSON conforming to a Zod schema, which a deterministic compiler turns
into a `-filter_complex` argument.

```
user description ──► LLM ──► intent JSON ──► Zod validate ──► filter-graph compiler ──► ffmpeg
                     ▲                                                                    │
                     │                                                                    ▼
                  tool_use                                                      stderr → LLM (retry)
```

## Design principle

> *AI freelancing is the failure mode where the model is allowed to write
> commands directly. We don't allow it.*

## Features

| Phase | Content |
|---|---|---|
| 0–7 | probe / filter compiler / 21 presets / exec / intent / retry / CLI |
| 8 | letterbox + color-grade video presets, batch |
| 9 | YOLO detection / CLIP style / **OCR text recognition** (requires Python) |
| 10 | Highlight detection (volume envelope + keywords + scene changes) |
| 11 | Audio AI engine (noise reduction + loudnorm) |
| 12 | Agent orchestration (6 tools + Anthropic tool-calling loop) |
| 13 | Realtime pipe, OBS Bridge (HTTP+WS), GPU detection+compile |
| 14 | Web UI (upload/presets/progress/download/realtime/OBS) — built-in `serve` |
| 15 | CLI multi-effect chain fix + 6 new presets (reverb/pitch_shift/telephone/to_gif/xiaohongshu/wechat_compress) |
| 16 | Python GUI (PySide6 desktop app — Presets/Process/Batch/Server tabs) |

## Layout

```
dist/
  cli/main.js       # CLI entry point
  realtime/         # Realtime pipe, GPU detection, OBS Bridge (HTTP+WS)
  server/           # Fastify web server (with realtime/GPU/OBS endpoints)
  probe/            # ffprobe wrapper
  filters/          # Filter graph compiler
  presets/          # 21 registered presets (Phase 15: reverb/pitch_shift/telephone/to_gif/xiaohongshu/wechat_compress)
  intent/           # LLM adapters + schema + retry
  exec/             # ffmpeg child-process runner
  editor/           # Highlight detection
  agent/            # Agent orchestration
  vision/           # Vision worker TS integration
  update-check.js   # Pre-start version check
public/             # Web UI frontend (zh/en bilingual, realtime + OBS panels)
workers/
  gui/              # PySide6 desktop GUI (main.py / requirements.txt)
```

## Requirements

- Node ≥ 20
- ffmpeg / ffprobe ≥ 5.0 on PATH (or set `FFMPEG_PATH`)
- **Python 3.9+** (Phase 9 vision + Phase 16 GUI — optional)

## Install

```bash
npm install
```

## CLI Usage

```bash
node dist/cli/main.js probe in.wav
node dist/cli/main.js preset list
node dist/cli/main.js preset apply echo --input in.wav --output out.wav \
    --param in_gain=0.8,out_gain=0.6,delays=300,decays=0.4
node dist/cli/main.js batch --preset letterbox --param width=1280,height=720 file1.mp4 file2.mp4
node dist/cli/main.js process in.wav --describe "underwater with light echo" --dry-run
node dist/cli/main.js vision check
node dist/cli/main.js vision detect clip.mp4 --sample-rate 1 --conf 0.25
node dist/cli/main.js vision style clip.mp4 --labels "cyberpunk,cinematic,retro"
node dist/cli/main.js vision ocr clip.mp4 --sample-rate 0.5 --lang ch_sim,en
node dist/cli/main.js highlights clip.wav --threshold 0.5
node dist/cli/main.js agent "Make a cyberpunk trailer" --max-calls 15

# Realtime
node dist/cli/main.js realtime list-gpu
node dist/cli/main.js realtime list-devices
node dist/cli/main.js realtime preset echo --param in_gain=0.8,out_gain=0.6 --gpu cuda
node dist/cli/main.js realtime obs-bridge --port 9800 --preset echo

# Web UI (with Realtime + OBS Bridge panels)
node dist/cli/main.js serve --port 3000

# Desktop GUI (Phase 16): PySide6
pip install PySide6
python workers/gui/main.py
```

## Architecture

| Layer | Module | Responsibility | LLM in the loop? |
|---|---|---|---|
| 0 | `dist/config.js` | Locate + version-check ffmpeg/ffprobe | no |
| 1 | `dist/probe/` | ffprobe → typed `MediaInfo`; in-memory cache | no |
| 2 | `dist/filters/` + `dist/presets/` | Filter graph compiler + 21 presets (incl. format export presets) | no |
| 3 | `dist/exec/` | ffmpeg child process, progress, abort | no |
| 4 | `dist/intent/` | LLM adapters + Zod schema + service | **yes** |
| 5 | `dist/intent/retry.js` | Feed stderr back to LLM, retry up to N | **yes** |
| 6 | `dist/cli/` | `mediaforgeai` subcommands | depends |
| 7 | `dist/batch.js` | Batch processing | no |
| 8 | `dist/vision/` | Vision worker TS integration | no |
| 9 | `dist/editor/` | Highlight detection | no |
| 10 | `dist/agent/` | Agent orchestration | **yes** (top-level) |
| 11 | `dist/realtime/` | Realtime pipe, GPU detection, OBS Bridge | no |
| 12 | `workers/gui/` | PySide6 desktop GUI — Presets/Process/Batch/Server tabs | no |

## Web UI

```bash
node dist/cli/main.js serve --port 3000
# Open http://localhost:3000
```

The Web UI includes realtime features:
- **GPU info** frontend panel (CUDA/VAAPI/AMF availability)
- **Realtime Preview** — mic recording → filter → playback
- **WebSocket streaming** — `/ws/realtime/stream` for continuous PCM filtering
- **OBS Bridge panel** — connect to `/ws/obs`, switch presets, view bridge logs

## Vision (optional)

Phase 9 YOLO/CLIP/Whisper/OCR features require a Python environment. Install dependencies:

```bash
pip install -r workers/vision/requirements.txt --break-system-packages
```

## License

GNU General Public License v3.0 — see [LICENSE](./LICENSE).
