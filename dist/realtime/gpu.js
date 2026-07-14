import { spawnSync } from 'node:child_process';
const HWUPLOAD_MAP = {
    cuda: ['hwupload_cuda', 'scale_cuda'],
    vaapi: ['hwupload_vaapi', 'scale_vaapi'],
    amf: ['hwupload'],
    qsv: ['hwupload'],
    vulkan: ['hwupload'],
};
const ENCODER_FAMILIES = {
    cuda: ['nvenc'],
    vaapi: ['vaapi'],
    amf: ['amf'],
    qsv: ['qsv'],
    vulkan: [],
};
const DECODER_FAMILIES = {
    cuda: ['nvdec', 'cuvid'],
    vaapi: ['vaapi'],
    amf: ['amf'],
    qsv: ['qsv'],
    vulkan: [],
};
function runFfmpegList(ffmpegPath, args) {
    const result = spawnSync(ffmpegPath, args, {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 10000,
    });
    const all = (result.stdout?.toString('utf8') ?? '') + (result.stderr?.toString('utf8') ?? '');
    return all.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
}
function getHwaccelMethods(ffmpegPath) {
    const lines = runFfmpegList(ffmpegPath, ['-hide_banner', '-hwaccels']);
    const methods = [];
    let inList = false;
    for (const line of lines) {
        if (line === 'Hardware acceleration methods:') {
            inList = true;
            continue;
        }
        if (inList && line && !line.startsWith('built with') && !line.startsWith('libav')) {
            methods.push(line);
        }
    }
    return methods;
}
function queryEnabledCodecs(ffmpegPath, kind, families) {
    if (families.length === 0)
        return [];
    const lines = runFfmpegList(ffmpegPath, ['-hide_banner', `-${kind}`]);
    const found = [];
    for (const line of lines) {
        const parts = line.split(/\s+/);
        if (parts.length < 3)
            continue;
        const name = parts[1];
        for (const fam of families) {
            if (name.toLowerCase().includes(fam)) {
                found.push(name);
                break;
            }
        }
    }
    return found;
}
function queryFilters(ffmpegPath, filterNames) {
    const lines = runFfmpegList(ffmpegPath, ['-hide_banner', '-filters']);
    const found = [];
    for (const line of lines) {
        const m = line.match(/(\S+)\s+V->V/);
        if (m && filterNames.includes(m[1])) {
            found.push(m[1]);
        }
    }
    return found;
}
export function detectGpu(ffmpegPath) {
    const bin = ffmpegPath ?? (() => {
        try {
            const { resolveTools } = require('../config.js');
            return resolveTools().ffmpeg;
        }
        catch {
            return 'ffmpeg';
        }
    })();
    const hwaccelMethods = getHwaccelMethods(bin);
    const backends = {};
    for (const backend of Object.keys(ENCODER_FAMILIES)) {
        const encoders = queryEnabledCodecs(bin, 'encoders', ENCODER_FAMILIES[backend]);
        const decoders = queryEnabledCodecs(bin, 'decoders', DECODER_FAMILIES[backend]);
        const filters = queryFilters(bin, HWUPLOAD_MAP[backend] ?? []);
        const available = hwaccelMethods.includes(backend) || encoders.length > 0 || filters.length > 0;
        backends[backend] = { available, encoders, decoders, filters };
    }
    return {
        backends: backends,
        hwaccelMethods,
    };
}
//# sourceMappingURL=gpu.js.map