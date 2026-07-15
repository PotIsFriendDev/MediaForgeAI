// CLI for the FFmpeg AI toolchain.
//
// Subcommands:
//   toolchain process <input> --describe "..." [--dry-run] [--output out.mp4]
//   toolchain probe <input>
//   toolchain preset list
//   toolchain preset apply <name> --input in --output out [--param k=v ...]
//
// We don't ship a LLM client by default — the `process` command expects
// the LLM adapter to be injected. For local use without a real LLM, the
// `preset apply` subcommand skips the LLM path entirely.
import { probeMediaCached } from '../probe/index.js';
import { compileFilterGraph, FilterCompileError } from '../filters/index.js';
import { applyPreset, getPresetByName, presets, resolveEncoderArgs } from '../presets/index.js';
import { runFfmpeg } from '../exec/index.js';
import { IntentService, MockLlmAdapter } from '../intent/index.js';
import { runBatchPreset } from '../batch.js';
import { ToolchainError } from '../errors.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { runVisionWorker, checkPythonEnvironment } from '../vision/index.js';
import { DetectResultSchema, StyleResultSchema, OcrResultSchema } from '../vision/types.js';
import { detectHighlights, computeSmartCrop } from '../editor/index.js';
import { runAgent, allTools } from '../agent/index.js';
const defaultIo = {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
    progress: (s) => process.stdout.write(s),
};
function parseArgs(argv) {
    const [command, ...rest] = argv;
    const positional = [];
    const flags = {};
    for (let i = 0; i < rest.length; i++) {
        const a = rest[i];
        if (a.startsWith('--')) {
            const key = a.slice(2);
            const next = rest[i + 1];
            if (next && !next.startsWith('--')) {
                flags[key] = next;
                i++;
            }
            else {
                flags[key] = true;
            }
        }
        else {
            positional.push(a);
        }
    }
    return { command: command ?? '', positional, flags };
}
function printProgress(p, io) {
    const time = p.timeSec !== null ? p.timeSec.toFixed(2) : '?';
    const sp = p.speed !== null ? `${p.speed.toFixed(2)}x` : '?x';
    io.progress(`\r[ffmpeg] frame=${p.frame ?? '?'} time=${time}s speed=${sp}    `);
    // overwrite on next call
}
function parseParamKv(s) {
    const m = s.match(/^([^=]+)=(.*)$/);
    if (!m)
        throw new ToolchainError('BAD_PARAM', `expected key=value, got: ${s}`);
    const k = m[1];
    const v = m[2];
    // try number
    const n = Number(v);
    if (Number.isFinite(n) && v.trim() !== '')
        return [k, n];
    // try boolean
    if (v === 'true')
        return [k, true];
    if (v === 'false')
        return [k, false];
    return [k, v];
}
async function cmdProbe(input, io) {
    const info = await probeMediaCached(input);
    // minimal JSON-ish output for shell piping
    io.stdout(JSON.stringify({
        path: info.path,
        format: info.format,
        durationSec: info.durationSec,
        bitRate: info.bitRate,
        sizeBytes: info.sizeBytes,
        video: info.video.length,
        audio: info.audio.length,
        videoStreams: info.video.map(v => ({ codec: v.codec, w: v.width, h: v.height, fps: v.frameRate })),
        audioStreams: info.audio.map(a => ({ codec: a.codec, rate: a.sampleRate, ch: a.channels })),
    }, null, 2) + '\n');
}
function paramType(schema) {
    if (schema.enum)
        return 'string';
    if (schema.integer)
        return 'integer';
    return 'number';
}
function cmdPresetList(args, io) {
    if (args.flags['json']) {
        const data = presets.map(p => ({
            name: p.name,
            domain: p.domain,
            description: p.description,
            params: p.params.map(param => ({
                key: param.key,
                description: param.description,
                type: paramType(param.schema),
                default: param.defaultValue,
                ...(param.schema.min !== undefined ? { min: param.schema.min } : {}),
                ...(param.schema.max !== undefined ? { max: param.schema.max } : {}),
                ...(param.schema.enum ? { choices: [...param.schema.enum] } : {}),
            })),
        }));
        io.stdout(JSON.stringify(data, null, 2) + '\n');
        return;
    }
    const lines = [];
    for (const p of presets) {
        lines.push(`${p.name} (${p.domain}): ${p.description}`);
        for (const param of p.params) {
            lines.push(`  --${param.key} : ${param.description} [default: ${String(param.defaultValue)}]`);
        }
    }
    io.stdout(lines.join('\n') + '\n');
}
async function cmdPresetApply(args, io) {
    const [name] = args.positional;
    if (!name)
        throw new ToolchainError('USAGE', 'preset apply <name> --input in --output out [--param k=v ...]');
    const spec = getPresetByName(name);
    if (!spec)
        throw new ToolchainError('UNKNOWN_PRESET', `unknown preset: ${name}`);
    const input = args.flags['input'];
    const output = args.flags['output'];
    if (typeof input !== 'string' || typeof output !== 'string') {
        throw new ToolchainError('USAGE', '--input and --output are required');
    }
    const params = {};
    const paramsArg = args.flags['param'];
    if (typeof paramsArg === 'string') {
        for (const kv of paramsArg.split(',')) {
            const [k, v] = parseParamKv(kv.trim());
            params[k] = v;
        }
    }
    const dryRun = args.flags['dry-run'] === true;
    const graph = applyPreset(spec, { input: spec.domain === 'audio' ? '0:a' : '0:v', params });
    const compiled = compileFilterGraph(graph, spec.paramSchemas());
    const result = await runFfmpeg({
        input,
        output,
        filter: compiled,
        encoderArgs: resolveEncoderArgs(spec, params),
        dryRun,
        onProgress: dryRun ? undefined : (p) => printProgress(p, io),
    });
    if (dryRun) {
        io.stdout('Dry run — would execute:\n');
        io.stdout('  ' + result.command.join(' ') + '\n');
    }
    else {
        io.stdout(`\nDone in ${result.durationMs}ms\n`);
    }
}
async function cmdBatch(args, io) {
    const presetName = args.flags['preset'];
    if (typeof presetName !== 'string') {
        throw new ToolchainError('USAGE', 'batch --preset <name> [--param k=v,...] [--suffix .ext] [--dry-run] <file1> <file2> ...');
    }
    const dryRun = args.flags['dry-run'] === true;
    const suffix = typeof args.flags['suffix'] === 'string' ? args.flags['suffix'] : '.out';
    const params = {};
    const paramsArg = args.flags['param'];
    if (typeof paramsArg === 'string') {
        for (const kv of paramsArg.split(',')) {
            const [k, v] = parseParamKv(kv.trim());
            params[k] = v;
        }
    }
    const files = args.positional;
    if (files.length === 0) {
        throw new ToolchainError('USAGE', 'batch requires at least one input file');
    }
    const items = files.map(f => {
        const dot = f.lastIndexOf('.');
        const out = dot >= 0 ? f.slice(0, dot) + suffix + f.slice(dot) : f + suffix;
        return { input: f, output: out };
    });
    const results = await runBatchPreset(items, { preset: presetName, params, dryRun });
    // Print per-file result table
    for (const r of results) {
        const status = r.success ? 'OK' : 'FAIL';
        const duration = r.durationMs !== undefined ? ` ${r.durationMs}ms` : '';
        const err = r.error ? ` — ${r.error}` : '';
        io.stdout(`  ${status}${duration} ${r.file}${err}\n`);
    }
    const failed = results.filter(r => !r.success);
    if (failed.length > 0) {
        throw new ToolchainError('BATCH_FAILED', `${failed.length}/${results.length} files failed`);
    }
}
async function cmdProcess(args, io, llmAdapter) {
    const input = args.positional[0];
    if (!input)
        throw new ToolchainError('USAGE', 'process <input> --describe "..." [--dry-run] [--output out.mp4]');
    const describe = args.flags['describe'];
    if (typeof describe !== 'string' || describe.length === 0) {
        throw new ToolchainError('USAGE', '--describe is required for process');
    }
    const output = typeof args.flags['output'] === 'string'
        ? args.flags['output']
        : input.replace(/(\.\w+)?$/, '.out.mp4');
    const dryRun = args.flags['dry-run'] === true;
    // Probe first
    const info = await probeMediaCached(input);
    const mediaShape = { audio: info.audio.length > 0, video: info.video.length > 0 };
    // Build intent via LLM (mock by default — production injects AnthropicAdapter)
    const llm = llmAdapter ?? new MockLlmAdapter();
    const intent = new IntentService(llm);
    const result = await intent.fromUserDescription(describe, mediaShape);
    if (result.kind === 'need_clarification') {
        io.stderr('I need clarification:\n');
        for (const q of result.questions)
            io.stderr(`  - ${q}\n`);
        // Return code 2 = "clarification requested"; we don't process.exit here
        // because that would bypass the caller's ability to clean up (e.g. test
        // runners, embedded use, etc.).
        return 2;
    }
    if (result.kind === 'invalid') {
        throw new ToolchainError('INTENT_INVALID', result.reason);
    }
    if (result.kind === 'ready') {
        io.stdout('Interpretation: ' + result.explanation.summary + '\n');
        for (const eff of result.explanation.effects) {
            io.stdout(`  - ${eff.type}: ${eff.description}\n`);
        }
        if (result.explanation.warnings.length) {
            io.stderr('Warnings:\n');
            for (const w of result.explanation.warnings)
                io.stderr(`  - ${w}\n`);
        }
        const graphs = result.graphs;
        const effects = result.intent.effects;
        if (graphs.length === 1) {
            // Single effect — original path, no temp file overhead.
            const presetName = effects[0].type;
            const spec = getPresetByName(presetName);
            const compiled = compileFilterGraph(graphs[0], spec.paramSchemas());
            const r = await runFfmpeg({
                input,
                output,
                filter: compiled,
                encoderArgs: resolveEncoderArgs(spec, effects[0].params),
                dryRun,
                onProgress: dryRun ? undefined : (p) => printProgress(p, io),
            });
            if (dryRun) {
                io.stdout('\nDry run — would execute:\n');
                io.stdout('  ' + r.command.join(' ') + '\n');
            }
            else {
                io.stdout(`\nDone in ${r.durationMs}ms\n`);
            }
        }
        else {
            // Multiple effects — chain via intermediate temp files.
            const tempDir = mkdtempSync(join(tmpdir(), 'toolchain-chain-'));
            let currentInput = input;
            let totalDuration = 0;
            const allCommands = [];
            try {
                for (let i = 0; i < graphs.length; i++) {
                    const eff = effects[i];
                    const spec = getPresetByName(eff.type);
                    const isLast = i === graphs.length - 1;
                    const stepOutput = isLast
                        ? output
                        : join(tempDir, `step-${i}${extname(output)}`);
                    const compiled = compileFilterGraph(graphs[i], spec.paramSchemas());
                    // Passthrough streams not targeted by this effect's domain.
                    const passthroughStreams = [];
                    if (spec.domain === 'audio' && mediaShape.video) {
                        passthroughStreams.push('0:v');
                    }
                    else if (spec.domain === 'video' && mediaShape.audio) {
                        passthroughStreams.push('0:a');
                    }
                    const r = await runFfmpeg({
                        input: currentInput,
                        output: stepOutput,
                        filter: compiled,
                        passthroughStreams,
                        encoderArgs: resolveEncoderArgs(spec, eff.params),
                        dryRun,
                        onProgress: dryRun ? undefined : (p) => printProgress(p, io),
                    });
                    totalDuration += r.durationMs;
                    allCommands.push(r.command);
                    currentInput = stepOutput;
                }
                if (dryRun) {
                    io.stdout('\nDry run — would execute chain of ' + graphs.length + ' steps:\n');
                    for (const cmd of allCommands) {
                        io.stdout('  ' + cmd.join(' ') + '\n');
                    }
                }
                else {
                    io.stdout(`\nDone in ${totalDuration}ms (${graphs.length} steps)\n`);
                }
            }
            finally {
                rmSync(tempDir, { recursive: true, force: true });
            }
        }
        return 0;
    }
    // All result kinds covered above; this is unreachable.
    return 0;
}
// ── Vision Commands (Phase 9) ─────────────────────────────
async function cmdVision(args, io) {
    const sub = args.positional[0];
    if (sub === 'check') {
        const issues = checkPythonEnvironment();
        if (issues.length === 0) {
            io.stdout('Python environment OK\n');
        }
        else {
            for (const i of issues)
                io.stderr(`  ! ${i}\n`);
        }
        return;
    }
    if (sub === 'detect') {
        const input = args.positional[1];
        if (!input)
            throw new ToolchainError('USAGE', 'vision detect <input> [--sample-rate N] [--conf N]');
        const ignore = checkPythonEnvironment();
        if (ignore.length) {
            io.stderr('Python environment issues:\n');
            for (const i of ignore)
                io.stderr(`  ! ${i}\n`);
            return;
        }
        const sampleRate = typeof args.flags['sample-rate'] === 'string' ? Number(args.flags['sample-rate']) : 1;
        const conf = typeof args.flags['conf'] === 'string' ? Number(args.flags['conf']) : 0.25;
        const result = await runVisionWorker('detect.py', [input, '--sample-rate', String(sampleRate), '--conf', String(conf)], { timeoutMs: 300000 });
        DetectResultSchema.parse(result.data);
        io.stdout(JSON.stringify(result.data, null, 2) + '\n');
        return;
    }
    if (sub === 'style') {
        const input = args.positional[1];
        const labels = args.flags['labels'];
        if (!input || typeof labels !== 'string') {
            throw new ToolchainError('USAGE', 'vision style <input> --labels "cat,dog,..."');
        }
        const ignore = checkPythonEnvironment();
        if (ignore.length) {
            io.stderr('Python environment issues:\n');
            for (const i of ignore)
                io.stderr(`  ! ${i}\n`);
            return;
        }
        const result = await runVisionWorker('style.py', [input, '--labels', labels], { timeoutMs: 300000 });
        StyleResultSchema.parse(result.data);
        io.stdout(JSON.stringify(result.data, null, 2) + '\n');
        return;
    }
    if (sub === 'ocr') {
        const input = args.positional[1];
        if (!input)
            throw new ToolchainError('USAGE', 'vision ocr <input> [--sample-rate N] [--lang en,ch_sim]');
        const ignore = checkPythonEnvironment();
        if (ignore.length) {
            io.stderr('Python environment issues:\n');
            for (const i of ignore)
                io.stderr(`  ! ${i}\n`);
            return;
        }
        const sampleRate = typeof args.flags['sample-rate'] === 'string' ? Number(args.flags['sample-rate']) : 1;
        const lang = typeof args.flags['lang'] === 'string' ? args.flags['lang'] : 'en';
        const result = await runVisionWorker('ocr.py', [input, '--sample-rate', String(sampleRate), '--lang', lang], { timeoutMs: 300000 });
        OcrResultSchema.parse(result.data);
        io.stdout(JSON.stringify(result.data, null, 2) + '\n');
        return;
    }
    throw new ToolchainError('USAGE', 'vision <check|detect|style|ocr> ...');
}
// ── Highlights Command (Phase 10) ─────────────────────────
async function cmdHighlights(args, io) {
    const input = args.positional[0];
    if (!input)
        throw new ToolchainError('USAGE', 'highlights <audio-file> [--threshold N] [--transcribe JSON] [--detect JSON]');
    const threshold = typeof args.flags['threshold'] === 'string' ? Number(args.flags['threshold']) : 0.5;
    const hlInput = { audioPath: input };
    if (typeof args.flags['transcribe'] === 'string') {
        hlInput.transcribe = JSON.parse(args.flags['transcribe']);
    }
    if (typeof args.flags['detect'] === 'string') {
        hlInput.detect = JSON.parse(args.flags['detect']);
    }
    const candidates = await detectHighlights(hlInput, { threshold });
    if (candidates.length === 0) {
        io.stdout('No highlight segments found.\n');
        return;
    }
    io.stdout(JSON.stringify(candidates, null, 2) + '\n');
}
// ── Smart Reframe Command (Phase 15.2a) ────────────────────
async function cmdSmartReframe(args, io) {
    const input = args.positional[0];
    if (!input)
        throw new ToolchainError('USAGE', 'smart-reframe <input> --output out [--aspect 9:16] [--smooth N] [--detect-conf N] [--sample-rate N] [--dry-run]');
    const output = typeof args.flags['output'] === 'string' ? args.flags['output'] : input.replace(/(\.\w+)?$/, '.reframe.mp4');
    const dryRun = args.flags['dry-run'] === true;
    // Parse options
    const aspectFlag = typeof args.flags['aspect'] === 'string' ? args.flags['aspect'] : '9:16';
    const aspectParts = aspectFlag.split(':').map(Number);
    if (aspectParts.length !== 2 || aspectParts.some(isNaN)) {
        throw new ToolchainError('USAGE', '--aspect must be in format w:h (e.g. 9:16)');
    }
    const targetAspect = { w: aspectParts[0], h: aspectParts[1] };
    const smoothingWindow = typeof args.flags['smooth'] === 'string' ? Number(args.flags['smooth']) : 1.0;
    const detectConf = typeof args.flags['detect-conf'] === 'string' ? Number(args.flags['detect-conf']) : 0.3;
    const sampleRate = typeof args.flags['sample-rate'] === 'string' ? Number(args.flags['sample-rate']) : 1;
    const padding = typeof args.flags['padding'] === 'string' ? Number(args.flags['padding']) : 0.15;
    // 1. Probe source dimensions
    const info = await probeMediaCached(input);
    const vstream = info.video[0];
    if (!vstream) {
        throw new ToolchainError('SMART_REF_NO_VIDEO', 'Input has no video stream');
    }
    const sourceWidth = vstream.width;
    const sourceHeight = vstream.height;
    io.stdout(`Source: ${sourceWidth}x${sourceHeight}, target aspect: ${aspectFlag}\n`);
    io.stdout('Running vision detection...\n');
    // 2. Run vision detect
    const detectResultRaw = await runVisionWorker('detect.py', [input, '--sample-rate', String(sampleRate), '--conf', String(detectConf)], { timeoutMs: 300000 });
    const detectResult = DetectResultSchema.parse(detectResultRaw.data);
    io.stdout(`Detected objects across ${detectResult.frames.length} sample frames\n`);
    // 3. Compute smart crop
    const segments = computeSmartCrop(detectResult, {
        targetAspect,
        smoothingWindow,
        confThreshold: detectConf,
        padding,
        sourceWidth,
        sourceHeight,
    });
    if (segments.length === 0) {
        throw new ToolchainError('SMART_REF_NO_CROP', 'Could not compute crop — no subjects detected above confidence threshold');
    }
    io.stdout(`Computed ${segments.length} crop segment(s):\n`);
    for (const seg of segments) {
        io.stdout(`  ${seg.startSec.toFixed(1)}s-${seg.endSec.toFixed(1)}s: crop=${seg.w}:${seg.h}:${seg.x}:${seg.y}\n`);
    }
    // 4. Apply crop — single segment is simple, multiple requires chaining
    if (segments.length === 1) {
        const seg = segments[0];
        const spec = getPresetByName('smart_reframe');
        const graph = applyPreset(spec, {
            input: '0:v',
            params: { crop_x: seg.x, crop_y: seg.y, crop_w: seg.w, crop_h: seg.h },
        });
        const compiled = compileFilterGraph(graph, spec.paramSchemas());
        const result = await runFfmpeg({
            input,
            output,
            filter: compiled,
            encoderArgs: resolveEncoderArgs(spec),
            dryRun,
            onProgress: dryRun ? undefined : (p) => printProgress(p, io),
        });
        if (dryRun) {
            io.stdout('\nDry run — would execute:\n');
            io.stdout('  ' + result.command.join(' ') + '\n');
        }
        else {
            io.stdout(`\nDone in ${result.durationMs}ms\n`);
        }
    }
    else {
        // Multiple segments — chain via intermediate temp files with concat
        const tempDir = mkdtempSync(join(tmpdir(), 'toolchain-reframe-'));
        const concatFile = join(tempDir, 'concat.txt');
        let totalDuration = 0;
        try {
            const outputExt = output.includes('.') ? output.slice(output.lastIndexOf('.')) : '.mp4';
            const stepFiles = [];
            for (let i = 0; i < segments.length; i++) {
                const seg = segments[i];
                const stepOutput = join(tempDir, `seg-${i}${outputExt}`);
                stepFiles.push(stepOutput);
                // Trim + crop: use trim to extract the segment, then crop
                const trimNode = {
                    name: 'trim',
                    inputs: ['0:v'],
                    outputs: ['trimmed'],
                    params: { start: seg.startSec, end: seg.endSec },
                };
                const cropNode = {
                    name: 'crop',
                    inputs: ['n0__trimmed'],
                    outputs: ['out'],
                    params: { w: seg.w, h: seg.h, x: seg.x, y: seg.y },
                };
                const trimGraph = {
                    nodes: [trimNode, cropNode],
                    outputs: [{ ref: 'n1__out', stream: 'video', label: 'out' }],
                };
                const compiled = compileFilterGraph(trimGraph, {});
                const result = await runFfmpeg({
                    input,
                    output: stepOutput,
                    filter: compiled,
                    encoderArgs: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
                    dryRun,
                    onProgress: dryRun ? undefined : (p) => printProgress(p, io),
                });
                totalDuration += result.durationMs;
            }
            if (!dryRun) {
                // Write concat file
                const { writeFileSync } = await import('node:fs');
                const { execFileSync } = await import('node:child_process');
                const concatLines = stepFiles.map(f => `file '${f.replace(/'/g, "'\\''")}'`);
                writeFileSync(concatFile, concatLines.join('\n'), 'utf-8');
                const ffmpegBin = (await import('../config.js')).resolveTools().ffmpeg;
                // Concat segments via concat demuxer
                const concatStart = Date.now();
                execFileSync(ffmpegBin, [
                    '-y', '-f', 'concat', '-safe', '0',
                    '-i', concatFile,
                    '-c', 'copy',
                    output,
                ], { stdio: ['ignore', 'pipe', 'pipe'] });
                totalDuration += Date.now() - concatStart;
            }
            else {
                io.stdout('\nDry run — would execute ' + segments.length + ' segments:\n');
                for (let i = 0; i < segments.length; i++) {
                    io.stdout(`  seg-${i}: trim=${segments[i].startSec}s-${segments[i].endSec}s, crop=${segments[i].w}:${segments[i].h}:${segments[i].x}:${segments[i].y}\n`);
                }
                io.stdout('  concat segments → output\n');
            }
        }
        finally {
            const { rmSync } = await import('node:fs');
            rmSync(tempDir, { recursive: true, force: true });
        }
    }
}
// ── Agent Command (Phase 12) ──────────────────────────────
async function cmdAgent(args, io) {
    const prompt = args.positional.join(' ');
    if (!prompt)
        throw new ToolchainError('USAGE', 'agent <prompt text>');
    const maxCalls = typeof args.flags['max-calls'] === 'string' ? Number(args.flags['max-calls']) : 15;
    const result = await runAgent(prompt, allTools, { maxToolCalls: maxCalls });
    io.stdout(result.text + '\n');
    io.stderr(`\n[agent] ${result.toolCallCount} tool call(s), trace length: ${result.trace.entries.length}\n`);
}
// ── Usage ─────────────────────────────────────────────────
function printUsage(io) {
    io.stdout(`ffmpeg-toolchain — LLM-driven ffmpeg effects (LLM produces JSON, never shell commands)

Usage:
  toolchain process <input> --describe "..." [--dry-run] [--output out.mp4]
  toolchain probe <input>
  toolchain preset list [--json]
  toolchain preset apply <name> --input in --output out [--param k=v,...]
  toolchain batch --preset <name> [--param k=v,...] [--dry-run] <file>...
  toolchain vision check
  toolchain vision detect <input> [--sample-rate N] [--conf N]
  toolchain vision style <input> --labels "cat,dog,..."
  toolchain vision ocr <input> [--sample-rate N] [--lang en,ch_sim]
   toolchain highlights <audio-file> [--threshold N] [--transcribe JSON] [--detect JSON]
   toolchain smart-reframe <input> --output out [--aspect 9:16] [--smooth N] [--detect-conf N] [--sample-rate N] [--padding N] [--dry-run]
   toolchain agent <prompt text>
  toolchain realtime preset <name> [--param k=v ...] [--gpu <backend>]
  toolchain realtime obs-bridge [--port 9800] [--preset <name>]
  toolchain realtime list-devices
  toolchain realtime list-gpu
  toolchain gui
  toolchain serve [--port 3000] [--skip-update-check]
`);
}
export async function run(argv, io = defaultIo, llmAdapter) {
    const args = parseArgs(argv);
    // The "need_clarification" path returns 2 instead of throwing, so we
    // thread the return code through cmdProcess.
    if (args.command === 'process') {
        return runProcessCmd(args, io, llmAdapter);
    }
    return runMain(args, io);
}
async function runProcessCmd(args, io, llmAdapter) {
    try {
        return await cmdProcess(args, io, llmAdapter);
    }
    catch (e) {
        return reportError(e, io);
    }
}
async function runAgentCmd(args, io) {
    try {
        await cmdAgent(args, io);
        return 0;
    }
    catch (e) {
        return reportError(e, io);
    }
}
async function runMain(args, io) {
    try {
        switch (args.command) {
            case 'probe': {
                const input = args.positional[0];
                if (!input)
                    throw new ToolchainError('USAGE', 'probe <input>');
                await cmdProbe(input, io);
                return 0;
            }
            case 'preset': {
                const sub = args.positional[0];
                if (sub === 'list') {
                    cmdPresetList(args, io);
                    return 0;
                }
                if (sub === 'apply') {
                    await cmdPresetApply({ ...args, positional: args.positional.slice(1) }, io);
                    return 0;
                }
                throw new ToolchainError('USAGE', 'preset <list|apply> ...');
            }
            case 'batch': {
                await cmdBatch(args, io);
                return 0;
            }
            case 'vision': {
                await cmdVision(args, io);
                return 0;
            }
            case 'highlights': {
                await cmdHighlights(args, io);
                return 0;
            }
            case 'smart-reframe': {
                await cmdSmartReframe({ ...args, positional: args.positional }, io);
                return 0;
            }
            case 'agent': {
                return await runAgentCmd(args, io);
            }
            case 'realtime': {
                const { runRealtimeCli } = await import('../realtime/cli.js');
                return runRealtimeCli(args.positional, io);
            }
            case 'gui': {
                const { spawn } = await import('node:child_process');
                const { dirname, join } = await import('node:path');
                const { fileURLToPath } = await import('node:url');
                const __dirname = dirname(fileURLToPath(import.meta.url));
                const guiScript = join(__dirname, '..', '..', 'workers', 'gui', 'main.py');
                const py = process.platform === 'win32' ? 'python' : 'python3';
                const child = spawn(py, [guiScript], {
                    stdio: 'inherit',
                    cwd: join(__dirname, '..', '..'),
                });
                return new Promise(resolve => {
                    child.on('close', (code) => resolve(code ?? 0));
                });
            }
            case 'serve': {
                const { checkForUpdate, formatUpdateMessage } = await import('../update-check.js');
                const skipCheck = args.flags['skip-update-check'] === true || args.flags['skip-update-check'] === 'true';
                if (!skipCheck) {
                    const result = await checkForUpdate();
                    const msg = formatUpdateMessage(result);
                    if (msg)
                        io.stderr(msg);
                }
                const { startServer } = await import('../server/index.js');
                const port = typeof args.flags['port'] === 'string' ? Number(args.flags['port']) : 3000;
                await startServer(port);
                return 0;
            }
            case '':
            case 'help':
            case '--help':
            case '-h':
                printUsage(io);
                return 0;
            default:
                throw new ToolchainError('UNKNOWN_CMD', `unknown command: ${args.command}`);
        }
    }
    catch (e) {
        return reportError(e, io);
    }
}
function reportError(e, io) {
    if (e instanceof FilterCompileError) {
        io.stderr(`Filter compile error: ${e.message}\n`);
    }
    else if (e instanceof ToolchainError) {
        io.stderr(`${e.code}: ${e.message}\n`);
    }
    else {
        io.stderr('Error: ' + e.message + '\n');
    }
    return 1;
}
//# sourceMappingURL=index.js.map