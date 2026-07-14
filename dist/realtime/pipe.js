import { spawn, spawnSync } from 'node:child_process';
import { resolveTools } from '../config.js';
const GPU_DEVICE_INIT = {
    cuda: ['-init_hw_device', 'cuda=cu0'],
    vaapi: ['-init_hw_device', 'vaapi=va0'],
    amf: ['-init_hw_device', 'amf=amf0'],
};
const GPU_FILTER_DEVICE = (b) => [
    '-filter_hw_device', b === 'cuda' ? 'cu0' : b === 'vaapi' ? 'va0' : 'amf0',
];
export function createRealtimePipe(opts) {
    const ffmpegBin = opts.ffmpegPath ?? resolveTools().ffmpeg;
    const label = opts.outputLabel ?? 'out';
    const padLabel = opts.filter.outputLabels[label];
    if (!padLabel) {
        throw new Error(`outputLabel "${label}" not found in filter.outputLabels; have: ${Object.keys(opts.filter.outputLabels).join(', ')}`);
    }
    const fmt = opts.inputFormat ?? { codec: 'f32le', sampleRate: 48000, channels: 2 };
    const outFmt = opts.outputFormat ?? fmt;
    const args = ['-y'];
    if (opts.gpu) {
        args.push(...GPU_DEVICE_INIT[opts.gpu], ...GPU_FILTER_DEVICE(opts.gpu));
    }
    const usePipeInput = !opts.inputArgs;
    const usePipeOutput = !opts.outputArgs;
    if (usePipeInput) {
        args.push('-f', fmt.codec, '-ar', String(fmt.sampleRate), '-ac', String(fmt.channels));
        args.push('-i', 'pipe:0');
    }
    else if (opts.inputArgs) {
        args.push(...opts.inputArgs);
    }
    args.push('-filter_complex', opts.filter.filterComplex);
    args.push('-map', `[${padLabel}]`);
    if (usePipeOutput) {
        args.push('-f', outFmt.codec, '-ar', String(outFmt.sampleRate), '-ac', String(outFmt.channels));
        args.push('pipe:1');
    }
    else if (opts.outputArgs) {
        args.push(...opts.outputArgs);
    }
    const child = spawn(ffmpegBin, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
    });
    child.stderr?.on('data', (chunk) => {
        opts.onStderr?.(chunk.toString('utf8'));
    });
    const abortHandler = () => { gracefulKill(child); };
    if (opts.signal) {
        opts.signal.addEventListener('abort', abortHandler, { once: true });
    }
    child.on('close', (code) => {
        if (opts.signal)
            opts.signal?.removeEventListener('abort', abortHandler);
        if (code !== 0 && code !== null) {
            const msg = `ffmpeg exited with code ${code}`;
            opts.onStderr?.(msg);
        }
    });
    child.on('error', (err) => {
        opts.onStderr?.(`ffmpeg spawn error: ${err.message}`);
    });
    return {
        process: child,
        kill: () => gracefulKill(child),
    };
}
function gracefulKill(child) {
    try {
        child.stdin?.end();
        child.stdin?.destroy();
    }
    catch { /* ignore */ }
    setImmediate(() => {
        try {
            child.kill('SIGTERM');
        }
        catch { /* ignore */ }
        setTimeout(() => {
            try {
                if (child.exitCode === null)
                    child.kill('SIGKILL');
            }
            catch { /* ignore */ }
        }, 2000);
    });
}
export function listAudioDevices(ffmpegPath) {
    const bin = ffmpegPath ?? resolveTools().ffmpeg;
    const platform = process.platform;
    if (platform === 'win32') {
        return listDshowDevices(bin);
    }
    else if (platform === 'darwin') {
        return listAvfoundationDevices(bin);
    }
    else {
        return listAlsaDevices(bin);
    }
}
function listDshowDevices(ffmpegPath) {
    const devices = [];
    const result = spawnSync(ffmpegPath, ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5000,
    });
    const all = (result.stdout?.toString('utf8') ?? '') + (result.stderr?.toString('utf8') ?? '');
    if (!all)
        return devices;
    const lines = all.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line.includes('(audio)'))
            continue;
        const m = line.match(/"([^"]+)"/);
        if (!m)
            continue;
        const name = m[1];
        const altName = (i + 1 < lines.length && lines[i + 1].includes('Alternative name'))
            ? lines[i + 1].match(/"(@device.*?)"/)?.[1] ?? null
            : null;
        devices.push({ name, description: altName ? `${line} (alt: ${altName})` : line });
    }
    return devices;
}
function listAvfoundationDevices(ffmpegPath) {
    const devices = [];
    const result = spawnSync(ffmpegPath, ['-f', 'avfoundation', '-list_devices', 'true', '-i', ''], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5000,
    });
    const all = (result.stdout?.toString('utf8') ?? '') + (result.stderr?.toString('utf8') ?? '');
    if (!all)
        return devices;
    const lines = all.split(/\r?\n/);
    let inAudio = false;
    for (const line of lines) {
        if (line.includes('AVFoundation audio devices')) {
            inAudio = true;
            continue;
        }
        if (line.includes('AVFoundation video devices')) {
            inAudio = false;
            continue;
        }
        if (inAudio) {
            const m = line.match(/\[(\d+)\]\s+(.*)/);
            if (m)
                devices.push({ name: m[1], description: m[2].trim() });
        }
    }
    return devices;
}
function listAlsaDevices(ffmpegPath) {
    const devices = [];
    const result = spawnSync(ffmpegPath, ['-f', 'alsa', '-list_devices', 'true', '-i', 'dummy'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 5000,
    });
    const all = (result.stdout?.toString('utf8') ?? '') + (result.stderr?.toString('utf8') ?? '');
    if (!all)
        return devices;
    const lines = all.split(/\r?\n/);
    for (const line of lines) {
        const m = line.trim().match(/"(.*?)"/);
        if (m)
            devices.push({ name: m[1], description: line.trim() });
    }
    return devices;
}
export function buildDeviceInputArgs(deviceName) {
    const platform = process.platform;
    if (platform === 'win32') {
        return ['-f', 'dshow', '-i', `audio=${deviceName}`];
    }
    else if (platform === 'darwin') {
        return ['-f', 'avfoundation', '-i', `:${deviceName}`];
    }
    else {
        return ['-f', 'alsa', '-i', deviceName];
    }
}
export function buildDeviceOutputArgs() {
    const platform = process.platform;
    if (platform === 'win32') {
        return ['-f', 'dshow'];
    }
    else if (platform === 'darwin') {
        return ['-f', 'avfoundation'];
    }
    else {
        return ['-f', 'alsa'];
    }
}
//# sourceMappingURL=pipe.js.map