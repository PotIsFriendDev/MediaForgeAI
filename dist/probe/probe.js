// ffprobe invocation + MediaInfo assembly.
// Pure deterministic layer — no LLM, no filter generation, no exec of ffmpeg beyond ffprobe.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { resolveTools } from '../config.js';
import { ProbeError } from '../errors.js';
import { parseRational, } from './types.js';
const execFileP = promisify(execFile);
function pickNumber(...candidates) {
    for (const c of candidates) {
        if (c === undefined || c === null || c === '')
            continue;
        const n = typeof c === 'number' ? c : Number(c);
        if (Number.isFinite(n))
            return n;
    }
    return null;
}
function buildStream(raw) {
    const base = { index: raw.index, codec: raw.codec_name, codecLongName: raw.codec_long_name };
    switch (raw.codec_type) {
        case 'video': {
            const v = {
                ...base,
                kind: 'video',
                width: raw.width ?? 0,
                height: raw.height ?? 0,
                frameRate: parseRational(raw.avg_frame_rate) ?? parseRational(raw.r_frame_rate),
                frameCount: pickNumber(raw.nb_frames),
                pixFmt: raw.pix_fmt ?? null,
                bitRate: pickNumber(raw.bit_rate),
                durationSec: pickNumber(raw.duration),
                sampleAspectRatio: parseRational(raw.sample_aspect_ratio),
                displayAspectRatio: parseRational(raw.display_aspect_ratio),
            };
            return v;
        }
        case 'audio': {
            const a = {
                ...base,
                kind: 'audio',
                sampleRate: pickNumber(raw.sample_rate) ?? 0,
                channels: raw.channels ?? 0,
                channelLayout: raw.channel_layout ?? null,
                bitRate: pickNumber(raw.bit_rate),
                bitsPerSample: pickNumber(raw.bits_per_sample, raw.bits_per_raw_sample),
                durationSec: pickNumber(raw.duration),
            };
            return a;
        }
        case 'subtitle': {
            const s = {
                ...base,
                kind: 'subtitle',
                language: raw.tags?.language ?? null,
            };
            return s;
        }
        case 'data': {
            const d = { ...base, kind: 'data' };
            return d;
        }
        case 'attachment': {
            const o = { ...base, kind: 'attachment' };
            return o;
        }
        default: {
            const o = { ...base, kind: 'unknown' };
            return o;
        }
    }
}
export async function probeMedia(inputPath, options = {}) {
    const absPath = resolve(inputPath);
    const { ffprobe } = options.ffprobePath
        ? { ffprobe: options.ffprobePath }
        : resolveTools();
    // Sanity: file must exist on disk before spawning.
    try {
        await stat(absPath);
    }
    catch (e) {
        throw new ProbeError(absPath, e);
    }
    const args = [
        '-v', 'quiet',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        absPath,
    ];
    let stdout;
    try {
        const out = await execFileP(ffprobe, args, { maxBuffer: 16 * 1024 * 1024 });
        stdout = out.stdout;
    }
    catch (e) {
        throw new ProbeError(absPath, e);
    }
    let json;
    try {
        json = JSON.parse(stdout);
    }
    catch (e) {
        throw new ProbeError(absPath, new Error(`ffprobe returned non-JSON: ${stdout.slice(0, 120)}`));
    }
    if (!json.format || !Array.isArray(json.streams)) {
        throw new ProbeError(absPath, new Error('ffprobe JSON missing format/streams'));
    }
    const fmt = json.format;
    const durationSec = pickNumber(fmt.duration) ?? 0;
    const bitRate = pickNumber(fmt.bit_rate);
    const sizeBytes = pickNumber(fmt.size) ?? 0;
    const streams = json.streams.map(buildStream);
    const info = {
        path: absPath,
        format: fmt.format_name,
        formatLongName: fmt.format_long_name,
        durationSec,
        bitRate,
        sizeBytes,
        probedAt: Date.now(),
        streams,
        video: streams.filter((s) => s.kind === 'video'),
        audio: streams.filter((s) => s.kind === 'audio'),
        subtitles: streams.filter((s) => s.kind === 'subtitle'),
    };
    return info;
}
//# sourceMappingURL=probe.js.map