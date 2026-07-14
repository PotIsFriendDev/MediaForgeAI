// Centralized config: ffmpeg/ffprobe path resolution, version check.
// Fail fast at startup if the binary is missing or too old.
import { execFileSync } from 'node:child_process';
const MIN_FFMPEG_MAJOR = 5;
const MIN_FFPROBE_MAJOR = 5;
function which(binary) {
    const envOverride = process.env[`${binary.toUpperCase()}_PATH`];
    if (envOverride)
        return envOverride;
    try {
        const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [binary], {
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        const first = out.toString().split(/\r?\n/).map(s => s.trim()).find(Boolean);
        return first ?? null;
    }
    catch {
        return null;
    }
}
function parseMajor(versionOutput) {
    const m = versionOutput.match(/version\s+(\d+)\./i);
    if (!m) {
        throw new Error(`Cannot parse version from output: ${versionOutput.slice(0, 80)}`);
    }
    return Number(m[1]);
}
function probeVersion(binary) {
    const p = which(binary);
    if (!p) {
        throw new Error(`${binary} not found on PATH. Set ${binary.toUpperCase()}_PATH or install ffmpeg (https://ffmpeg.org).`);
    }
    const out = execFileSync(p, ['-version'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const major = parseMajor(out);
    return { path: p, major };
}
export function resolveTools() {
    const ffmpeg = probeVersion('ffmpeg');
    const ffprobe = probeVersion('ffprobe');
    if (ffmpeg.major < MIN_FFMPEG_MAJOR) {
        throw new Error(`ffmpeg version ${ffmpeg.major}.x is too old. Need >= ${MIN_FFMPEG_MAJOR}.0.0 (found at ${ffmpeg.path}).`);
    }
    if (ffprobe.major < MIN_FFPROBE_MAJOR) {
        throw new Error(`ffprobe version ${ffprobe.major}.x is too old. Need >= ${MIN_FFPROBE_MAJOR}.0.0 (found at ${ffprobe.path}).`);
    }
    return { ffmpeg: ffmpeg.path, ffprobe: ffprobe.path };
}
// Exported for unit tests — allows injecting paths without touching env.
export function _internalForTest() {
    return { which, parseMajor, probeVersion, MIN_FFMPEG_MAJOR, MIN_FFPROBE_MAJOR };
}
//# sourceMappingURL=config.js.map