// Execution layer — ffmpeg subprocess driver.
//
// Responsibilities:
//   - Assemble the final ffmpeg command from a CompiledFilter + input/output paths
//   - Spawn ffmpeg, stream stderr, parse progress lines
//   - Cancel/timeout via AbortSignal
//   - On failure, return the full stderr as a structured error so the LLM
//     recovery loop (Phase 5) can read it
//
// The function `runFfmpeg` is async and returns once ffmpeg exits (clean or
// not). For long videos callers should also pass a `signal` to bound it.
import { spawn } from 'node:child_process';
import { resolveTools } from '../config.js';
import { ExecError } from '../errors.js';
const PROGRESS_LINE_RE = /frame=\s*(\d+)\s+fps=\s*[\d.]+.*?time=\s*([\d:.]+).*?speed=\s*([\d.]+)x.*?(?:bitrate=\s*([\d.]+)kbits\/s)?/;
function parseHmsToSec(s) {
    // time=00:00:01.50 or time=00:00:01
    const m = s.match(/^(\d+):(\d+):(\d+(?:\.\d+)?)$/);
    if (!m)
        return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    const ss = Number(m[3]);
    if (!Number.isFinite(h + mm + ss))
        return null;
    return h * 3600 + mm * 60 + ss;
}
export function parseProgressLine(line) {
    const m = line.match(PROGRESS_LINE_RE);
    if (!m)
        return null;
    const speedNum = Number(m[3]);
    const bitrateNum = m[4] ? Number(m[4]) : null;
    return {
        frame: Number(m[1]),
        timeSec: parseHmsToSec(m[2]),
        speed: Number.isFinite(speedNum) ? speedNum : null,
        bitrateKbps: bitrateNum !== null && Number.isFinite(bitrateNum) ? bitrateNum : null,
        raw: line,
    };
}
export function buildCommand(opts) {
    const label = opts.outputLabel ?? 'out';
    const padLabel = opts.filter.outputLabels[label];
    if (!padLabel) {
        throw new Error(`outputLabel "${label}" not in filter.outputLabels; have: ${Object.keys(opts.filter.outputLabels).join(', ')}`);
    }
    const args = ['-y', '-i', opts.input];
    args.push('-filter_complex', opts.filter.filterComplex);
    args.push('-map', `[${padLabel}]`);
    for (const s of opts.passthroughStreams ?? []) {
        args.push('-map', s);
    }
    if (opts.encoderArgs)
        args.push(...opts.encoderArgs);
    args.push(opts.output);
    return args;
}
/**
 * Execute an ffmpeg command derived from a CompiledFilter.
 * Returns structured result on success, throws ExecError on failure.
 */
export async function runFfmpeg(opts) {
    const command = buildCommand(opts);
    const ffmpegBin = opts.ffmpegPath ?? resolveTools().ffmpeg;
    const start = Date.now();
    if (opts.dryRun) {
        return {
            exitCode: 0,
            stderr: '',
            durationMs: 0,
            finalProgress: null,
            command: [ffmpegBin, ...command],
        };
    }
    if (opts.signal?.aborted) {
        throw new ExecError('aborted before start', '', null);
    }
    return new Promise((resolve, reject) => {
        const child = spawn(ffmpegBin, command, { stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        let finalProgress = null;
        let killed = false;
        const onAbort = () => {
            if (killed)
                return;
            killed = true;
            try {
                child.kill('SIGKILL');
            }
            catch { /* ignore */ }
        };
        if (opts.signal)
            opts.signal.addEventListener('abort', onAbort, { once: true });
        let timeout = null;
        if (opts.timeoutMs !== undefined) {
            timeout = setTimeout(() => {
                if (killed)
                    return;
                killed = true;
                try {
                    child.kill('SIGKILL');
                }
                catch { /* ignore */ }
            }, opts.timeoutMs);
        }
        child.stderr?.on('data', (chunk) => {
            const s = chunk.toString('utf8');
            stderr += s;
            // ffmpeg uses \r to overwrite progress lines in place; the last
            // non-empty fragment of a chunk is most likely a full progress line.
            const lastLine = s.split(/[\r\n]+/).filter(Boolean).pop() ?? '';
            const p = parseProgressLine(lastLine);
            if (p) {
                finalProgress = p;
                opts.onProgress?.(p);
            }
        });
        child.on('error', (err) => {
            if (timeout)
                clearTimeout(timeout);
            if (opts.signal)
                opts.signal.removeEventListener('abort', onAbort);
            reject(new ExecError(`ffmpeg spawn failed: ${err.message}`, stderr, null));
        });
        child.on('close', (code) => {
            if (timeout)
                clearTimeout(timeout);
            if (opts.signal)
                opts.signal.removeEventListener('abort', onAbort);
            const durationMs = Date.now() - start;
            if (killed) {
                reject(new ExecError('ffmpeg killed by signal/timeout', stderr, code));
                return;
            }
            if (code !== 0) {
                reject(new ExecError(`ffmpeg exited with code ${code}`, stderr, code));
                return;
            }
            resolve({ exitCode: code ?? 0, stderr, durationMs, finalProgress, command: [ffmpegBin, ...command] });
        });
    });
}
//# sourceMappingURL=run.js.map