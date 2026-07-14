import { probeMediaCached } from '../probe/index.js';
import { applyPreset, getPresetByName } from '../presets/index.js';
import { compileFilterGraph } from '../filters/index.js';
import { runFfmpeg } from '../exec/index.js';
import { detectHighlights } from '../editor/index.js';
import { runVisionWorker, checkPythonEnvironment } from '../vision/index.js';
import { DetectResultSchema, StyleResultSchema, OcrResultSchema } from '../vision/types.js';
// ── Probe Tool ──────────────────────────────────────────────
export const probeTool = {
    name: 'probe',
    description: 'Probe a media file to get its format, duration, codecs, resolution, audio channels, etc.',
    inputSchema: {
        type: 'object',
        properties: { file: { type: 'string', description: 'Path to the media file' } },
        required: ['file'],
    },
    async execute(args) {
        const file = String(args.file ?? '');
        if (!file)
            return { success: false, output: 'Missing "file" argument' };
        try {
            const info = await probeMediaCached(file);
            return { success: true, output: JSON.stringify(info, null, 2), data: info };
        }
        catch (e) {
            return { success: false, output: `Probe failed: ${e.message}` };
        }
    },
};
// ── Apply Preset Tool ───────────────────────────────────────
export const applyPresetTool = {
    name: 'apply_preset',
    description: 'Apply a registered audio/video effect preset to a media file.',
    inputSchema: {
        type: 'object',
        properties: {
            input: { type: 'string', description: 'Input media file path' },
            output: { type: 'string', description: 'Output file path' },
            preset: { type: 'string', description: 'Preset name (e.g. echo, lofi_degrade, underwater, delogo, letterbox, color_grade, noise_reduction, loudnorm)' },
            params: { type: 'object', description: 'Optional param overrides as key-value pairs', additionalProperties: true },
            dryRun: { type: 'boolean', description: 'If true, just show the command without running' },
        },
        required: ['input', 'output', 'preset'],
    },
    async execute(args) {
        const input = String(args.input ?? '');
        const output = String(args.output ?? '');
        const presetName = String(args.preset ?? '');
        const dryRun = args.dryRun === true;
        const rawParams = (args.params ?? {});
        const params = {};
        for (const [k, v] of Object.entries(rawParams)) {
            if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')
                params[k] = v;
        }
        if (!input || !output || !presetName) {
            return { success: false, output: 'Missing required arguments: input, output, preset' };
        }
        const spec = getPresetByName(presetName);
        if (!spec) {
            return { success: false, output: `Unknown preset: ${presetName}` };
        }
        try {
            const graph = applyPreset(spec, {
                input: spec.domain === 'audio' ? '0:a' : '0:v',
                params,
            });
            const compiled = compileFilterGraph(graph, spec.paramSchemas());
            if (dryRun) {
                const cmd = [`ffmpeg -y -i ${input} -filter_complex '${compiled.filterComplex}' -map '[${compiled.outputLabels.out}]' ${output}`];
                return { success: true, output: cmd.join(' \\\n  ') };
            }
            const result = await runFfmpeg({
                input,
                output,
                filter: compiled,
                encoderArgs: spec.domain === 'audio' ? ['-c:a', 'pcm_s16le'] : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
            });
            return { success: result.exitCode === 0, output: `Done in ${result.durationMs}ms`, data: result };
        }
        catch (e) {
            return { success: false, output: `Apply preset failed: ${e.message}` };
        }
    },
};
// ── Vision Detect Tool ──────────────────────────────────────
export const visionDetectTool = {
    name: 'vision_detect',
    description: 'Run YOLO object detection on a video file. Returns per-frame objects with labels and bounding boxes.',
    inputSchema: {
        type: 'object',
        properties: {
            file: { type: 'string', description: 'Video file path' },
            sampleRate: { type: 'number', description: 'Frames per second to sample (default: 1)' },
            conf: { type: 'number', description: 'Detection confidence threshold (default: 0.25)' },
        },
        required: ['file'],
    },
    async execute(args) {
        const file = String(args.file ?? '');
        if (!file)
            return { success: false, output: 'Missing "file" argument' };
        const issues = checkPythonEnvironment();
        if (issues.length > 0) {
            return { success: false, output: `Vision worker not ready: ${issues.join('; ')}` };
        }
        try {
            const sampleRate = args.sampleRate ? Number(args.sampleRate) : 1;
            const conf = args.conf ? Number(args.conf) : 0.25;
            const result = await runVisionWorker('detect.py', [
                file, '--sample-rate', String(sampleRate), '--conf', String(conf),
            ], { timeoutMs: 300000 });
            // Validate schema
            DetectResultSchema.parse(result.data);
            return { success: true, output: JSON.stringify(result.data, null, 2), data: result.data };
        }
        catch (e) {
            return { success: false, output: `Vision detect failed: ${e.message}` };
        }
    },
};
// ── Vision Style Tool ───────────────────────────────────────
export const visionStyleTool = {
    name: 'vision_style',
    description: 'Run CLIP style classification on a video. Given a closed set of style labels, returns similarity scores.',
    inputSchema: {
        type: 'object',
        properties: {
            file: { type: 'string', description: 'Video file path' },
            labels: { type: 'string', description: 'Comma-separated style labels (e.g. "cyberpunk,film_noir,romantic")' },
        },
        required: ['file', 'labels'],
    },
    async execute(args) {
        const file = String(args.file ?? '');
        const labels = String(args.labels ?? '');
        if (!file)
            return { success: false, output: 'Missing "file" argument' };
        if (!labels)
            return { success: false, output: 'Missing "labels" argument' };
        const issues = checkPythonEnvironment();
        if (issues.length > 0) {
            return { success: false, output: `Vision worker not ready: ${issues.join('; ')}` };
        }
        try {
            const result = await runVisionWorker('style.py', [
                file, '--labels', labels,
            ], { timeoutMs: 300000 });
            StyleResultSchema.parse(result.data);
            return { success: true, output: JSON.stringify(result.data, null, 2), data: result.data };
        }
        catch (e) {
            return { success: false, output: `Vision style failed: ${e.message}` };
        }
    },
};
// ── Vision OCR Tool ─────────────────────────────────────────
export const visionOcrTool = {
    name: 'vision_ocr',
    description: 'Run EasyOCR text recognition on a video file. Returns per-frame detected text with bounding boxes and confidence.',
    inputSchema: {
        type: 'object',
        properties: {
            file: { type: 'string', description: 'Video file path' },
            sampleRate: { type: 'number', description: 'Frames per second to sample (default: 1)' },
            lang: { type: 'string', description: 'Comma-separated language codes (default: en). For Chinese: ch_sim,ch_tra' },
        },
        required: ['file'],
    },
    async execute(args) {
        const file = String(args.file ?? '');
        if (!file)
            return { success: false, output: 'Missing "file" argument' };
        const issues = checkPythonEnvironment();
        if (issues.length > 0) {
            return { success: false, output: `Vision worker not ready: ${issues.join('; ')}` };
        }
        try {
            const sampleRate = args.sampleRate ? Number(args.sampleRate) : 1;
            const lang = String(args.lang ?? 'en');
            const result = await runVisionWorker('ocr.py', [
                file, '--sample-rate', String(sampleRate), '--lang', lang,
            ], { timeoutMs: 300000 });
            OcrResultSchema.parse(result.data);
            return { success: true, output: JSON.stringify(result.data, null, 2), data: result.data };
        }
        catch (e) {
            return { success: false, output: `Vision OCR failed: ${e.message}` };
        }
    },
};
// ── Highlight Detect Tool ───────────────────────────────────
export const highlightDetectTool = {
    name: 'detect_highlights',
    description: 'Detect highlight (interesting) segments in a video by combining volume envelope, speech keywords, and scene changes.',
    inputSchema: {
        type: 'object',
        properties: {
            audioFile: { type: 'string', description: 'Audio file path for volume analysis' },
            transcribe: { type: 'string', description: 'Optional transcription JSON string (or path to it)' },
            detect: { type: 'string', description: 'Optional object detection JSON string from vision_detect' },
            threshold: { type: 'number', description: 'Confidence threshold 0-1 (default: 0.5)' },
        },
        required: ['audioFile'],
    },
    async execute(args) {
        const audioFile = String(args.audioFile ?? '');
        if (!audioFile)
            return { success: false, output: 'Missing "audioFile" argument' };
        try {
            const input = { audioPath: audioFile };
            if (args.transcribe) {
                const raw = typeof args.transcribe === 'string'
                    ? (args.transcribe.startsWith('{') ? JSON.parse(args.transcribe) : args.transcribe)
                    : args.transcribe;
                input.transcribe = raw;
            }
            if (args.detect) {
                const raw = typeof args.detect === 'string'
                    ? (args.detect.startsWith('{') ? JSON.parse(args.detect) : args.detect)
                    : args.detect;
                input.detect = raw;
            }
            const threshold = args.threshold ? Number(args.threshold) : 0.5;
            const candidates = await detectHighlights(input, { threshold });
            const output = candidates.length === 0
                ? 'No highlight segments found.'
                : candidates.map((c, i) => `  [${i + 1}] ${c.startSec}s - ${c.endSec}s  (conf: ${c.confidence})  reasons: ${c.reasons.join(', ')}`).join('\n');
            return { success: true, output, data: candidates };
        }
        catch (e) {
            return { success: false, output: `Highlight detection failed: ${e.message}` };
        }
    },
};
export const allTools = [
    probeTool,
    applyPresetTool,
    visionDetectTool,
    visionStyleTool,
    visionOcrTool,
    highlightDetectTool,
];
//# sourceMappingURL=tool.js.map