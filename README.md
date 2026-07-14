# MediaForgeAI

> LLM 只产出结构化的意图 JSON，绝不直接写 ffmpeg 命令。

MediaForgeAI 是 [ffmpeg-toolchain](https://github.com/anomalyco/ffmpeg-toolchain) 的编译分发版，
把自然语言指令转成 ffmpeg 效果。LLM **永远**不会写 shell 字符串或滤镜字符串 —— 它只能返回
符合 Zod schema 的 JSON，然后由一个确定性编译器把这个 JSON 编译成 `-filter_complex` 参数。

```
用户描述 ──► LLM ──► 意图 JSON ──► Zod 校验 ──► 滤镜图编译器 ──► ffmpeg
             ▲                                                          │
             │                                                          ▼
          tool_use                                              stderr → LLM（重试）
```

## 设计原则

> *AI freelancing 是让模型直接写命令的失败模式。我们不允许它。*

边界在三个地方被强制：
1. 调用 LLM 时使用 `tool_use`，其 `input_schema` 就是 Zod `intentSchema`
   —— 模型只能返回那个形状。
2. `Effect.type` 字段是 Zod 枚举，被限制在已注册的预设名集合里 —— 即便
   模型吐出 `"echo; rm -rf /"`，schema 也会拒绝。
3. 滤镜编译器是一个从 `{ name, inputs, outputs, params }` 节点到
   `filter_complex` 字符串的纯函数。不存在把 LLM 输出"拼成字符串"
   的代码路径。

## 为什么不直接生成 ffmpeg 命令

市面上同类工具几乎全部走"LLM 直接生成完整 ffmpeg 命令字符串"这条路：
没有结构化校验层，安全网仅仅是 `--dry-run`。本项目走相反的路：
**LLM 的输出空间被限制在"从已注册预设里选、在 schema 允许范围内调参数"**，
永远不接触真正的滤镜语法。

## 包含的功能

| Phase | 内容 |
|---|---|---|
| 0–7 | 探测 / 滤镜编译器 / 21 个预设 / 执行 / 意图解析 / 重试 / CLI |
| 8 | letterbox + color-grade 视频预设，批处理 |
| 9 | YOLO 物体检测 / CLIP 风格分类 / **OCR 文字识别**（需 Python 环境） |
| 10 | 高光检测（音量包络 + 关键词 + 场景变化） |
| 11 | 音频 AI 引擎（自动降噪 + loudnorm 响度匹配） |
| 12 | Agent 编排（6 个工具 + Anthropic tool-calling 循环） |
| 13 | Realtime pipe、OBS Bridge（HTTP+WS）、GPU 检测+编译 |
| 14 | Web UI（上传/预设/参数/进度/下载/实时/OBS） — 内嵌 `serve` 子命令 |
| 15 | CLI 多效果链路修复 + 新预设（reverb/pitch_shift/telephone/to_gif/xiaohongshu/wechat_compress） |
| 16 | Python GUI（PySide6 桌面应用 — Presets/Process/Batch/Server 四标签页） |

## 目录结构

```
dist/
  cli/main.js       # CLI 入口
  realtime/         # Realtime pipe、GPU 检测、OBS Bridge（HTTP+WS）
  server/           # Fastify Web 服务器（含实时/GPU/OBS Bridge 端点）
  probe/            # ffprobe 封装
  filters/          # 滤镜编译器
  presets/          # 21 个已注册预设（含 Phase 15 reverb/pitch_shift/telephone/to_gif/xiaohongshu/wechat_compress）
  intent/           # LLM 适配器 + schema + 重试
  exec/             # ffmpeg 子进程运行器
  editor/           # 高光检测
  agent/            # Agent 编排
  vision/           # Vision worker TS 集成
  update-check.js   # 启动前版本检查
public/             # Web UI 前端（中英双语，含实时预览 + OBS Bridge 面板）
workers/
  gui/              # PySide6 桌面 GUI（main.py / requirements.txt）
```

## 环境要求

- Node ≥ 20
- ffmpeg / ffprobe ≥ 5.0，且在 PATH 上（或设置 `FFMPEG_PATH`）
- **Python 3.9+**（Phase 9 vision 功能 + Phase 16 GUI 功能需要 — 非必需）

## 安装

```bash
npm install
```

## CLI 用法

```bash
# 探测一个文件
node dist/cli/main.js probe in.wav

# 列出已注册的预设
node dist/cli/main.js preset list

# 跳过 LLM，直接应用预设
node dist/cli/main.js preset apply echo --input in.wav --output out.wav \
    --param in_gain=0.8,out_gain=0.6,delays=300,decays=0.4

# 批处理
node dist/cli/main.js batch --preset letterbox --param width=1280,height=720 file1.mp4 file2.mp4

# 自然语言工作流（LLM 驱动）
node dist/cli/main.js process in.wav --describe "水下人声 + 轻回声" --dry-run

# 视觉分析（需 Python 环境）
node dist/cli/main.js vision check
node dist/cli/main.js vision detect clip.mp4 --sample-rate 1 --conf 0.25
node dist/cli/main.js vision style clip.mp4 --labels "cyberpunk,cinematic,retro"
node dist/cli/main.js vision ocr clip.mp4 --sample-rate 0.5 --lang ch_sim,en

# 高光检测
node dist/cli/main.js highlights clip.wav --threshold 0.5

# Agent 编排（需 ANTHROPIC_API_KEY）
node dist/cli/main.js agent "剪成赛博朋克风格预告片，配 8bit 音效" --max-calls 15

# Realtime
node dist/cli/main.js realtime list-gpu
node dist/cli/main.js realtime list-devices
node dist/cli/main.js realtime preset echo --param in_gain=0.8,out_gain=0.6 --gpu cuda
node dist/cli/main.js realtime obs-bridge --port 9800 --preset echo

# Web UI（含 Realtime + OBS Bridge 面板）
node dist/cli/main.js serve --port 3000

# 桌面 GUI（Phase 16）：PySide6 图形界面
pip install PySide6
python workers/gui/main.py
```

## 架构

| 层 | 模块 | 职责 | LLM 参与？ |
|---|---|---|---|
| 0 | `dist/config.js` | 定位并校验 ffmpeg/ffprobe 版本 | 否 |
| 1 | `dist/probe/` | ffprobe → 强类型 `MediaInfo`；内存缓存 | 否 |
| 2 | `dist/filters/` + `dist/presets/` | 滤镜图编译器 + 21 个预设（含导出格式预设） | 否 |
| 3 | `dist/exec/` | ffmpeg 子进程，进度回调，中断 | 否 |
| 4 | `dist/intent/` | LLM 适配器（Anthropic / OpenAI / Mock）+ Zod schema + service | **是** |
| 5 | `dist/intent/retry.js` | 把 ffmpeg stderr 喂回 LLM，最多重试 N 次 | **是** |
| 6 | `dist/cli/` | `mediaforgeai` 子命令 | 视子命令而定 |
| 7 | `dist/batch.js` | 批处理 | 否 |
| 8 | `dist/vision/` | Vision worker TS 集成 | 否 |
| 9 | `dist/editor/` | 高光检测 | 否 |
| 10 | `dist/agent/` | Agent 编排 | **是**（顶层规划） |
| 11 | `dist/realtime/` | Realtime pipe、GPU 检测、OBS Bridge | 否 |
| 12 | `workers/gui/` | PySide6 桌面 GUI — Presets/Process/Batch/Server 四标签页 | 否 |

## Web UI

```bash
node dist/cli/main.js serve --port 3000
# 打开 http://localhost:3000
```

提供完整的上传 → 探测 → 自然语言解析或手动选预设 → 参数调整 → 进度追踪 → 下载链路。

**新增实时功能：**
- **GPU 信息面板** — 显示 CUDA/VAAPI/AMF 可用性
- **实时预览** — 选音频预设 → 录麦克风 → 实时滤镜 → 播放处理结果
- **WebSocket 流式处理** — `/ws/realtime/stream` 持续收 PCM 帧 → ffmpeg 滤镜 → 推回处理结果
- **OBS Bridge 面板** — 连接 `/ws/obs`，切换预设，查看桥接日志

## Vision 功能（可选）

Phase 9 的 YOLO/CLIP/Whisper/OCR 功能需要 Python 环境。安装依赖：

```bash
pip install -r workers/vision/requirements.txt --break-system-packages
```

## 许可证

GNU General Public License v3.0 —— 见 [LICENSE](./LICENSE)。
