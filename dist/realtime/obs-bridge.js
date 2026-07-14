import Fastify from 'fastify';
import fastifyWebsocket from '@fastify/websocket';
import fastifyCors from '@fastify/cors';
import { spawn } from 'node:child_process';
import { resolveTools } from '../config.js';
import { compileFilterGraph } from '../filters/index.js';
import { getPresetByName, applyPreset, presets } from '../presets/index.js';
import { createRealtimePipe } from './pipe.js';
const DEFAULT_FMT = { codec: 'f32le', sampleRate: 48000, channels: 2 };
let activeFilter = null;
let ffmpegBin;
let inputFmt;
let outputFmt;
function buildCompiledFilter(presetName, params) {
    const spec = getPresetByName(presetName);
    if (!spec) {
        const names = presets.map(p => p.name).join(', ');
        throw new Error(`Preset "${presetName}" not found. Available: ${names}`);
    }
    const inputLabel = spec.domain === 'audio' ? '0:a' : '0:v';
    const graph = applyPreset(spec, { input: inputLabel, params });
    const compiled = compileFilterGraph(graph, spec.paramSchemas());
    return { compiled, spec };
}
export function setActivePreset(presetName, params) {
    const { compiled, spec } = buildCompiledFilter(presetName, params);
    const af = { preset: presetName, params, compiled, spec };
    activeFilter = af;
    return af;
}
export function getActiveFilter() {
    return activeFilter;
}
function processAudioPipe(inputPcm) {
    return new Promise((resolve, reject) => {
        if (!activeFilter) {
            return reject(new Error('No active filter set'));
        }
        const args = ['-y'];
        args.push('-f', inputFmt.codec, '-ar', String(inputFmt.sampleRate), '-ac', String(inputFmt.channels));
        args.push('-i', 'pipe:0');
        args.push('-filter_complex', activeFilter.compiled.filterComplex);
        const padLabel = activeFilter.compiled.outputLabels['out'];
        if (!padLabel) {
            return reject(new Error('No "out" pad in compiled filter'));
        }
        args.push('-map', `[${padLabel}]`);
        args.push('-f', outputFmt.codec, '-ar', String(outputFmt.sampleRate), '-ac', String(outputFmt.channels));
        args.push('pipe:1');
        const child = spawn(ffmpegBin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
        const chunks = [];
        let stderr = '';
        child.stdout?.on('data', (chunk) => chunks.push(chunk));
        child.stderr?.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
        let timeout = setTimeout(() => {
            try {
                child.kill('SIGKILL');
            }
            catch { /* ignore */ }
        }, 30000);
        child.on('close', (code) => {
            if (timeout)
                clearTimeout(timeout);
            if (code === 0) {
                resolve(Buffer.concat(chunks));
            }
            else {
                const tail = stderr.slice(-300);
                reject(new Error(`ffmpeg exited with code ${code}:\n${tail}`));
            }
        });
        child.on('error', (err) => {
            if (timeout)
                clearTimeout(timeout);
            reject(new Error(`ffmpeg spawn error: ${err.message}`));
        });
        child.stdin.end(inputPcm);
    });
}
const PCM_FMT = { codec: 'f32le', sampleRate: 48000, channels: 2 };
/** Create a persistent streaming pipe: returns handle with read/write streams */
function createStreamPipe() {
    if (!activeFilter)
        throw new Error('No active filter set');
    return createRealtimePipe({
        filter: activeFilter.compiled,
        outputLabel: 'out',
        inputFormat: PCM_FMT,
        outputFormat: PCM_FMT,
        ffmpegPath: ffmpegBin,
    });
}
export function registerObsBridgeRoutes(app, cfg) {
    const tools = resolveTools();
    ffmpegBin = cfg?.ffmpegPath ?? tools.ffmpeg;
    inputFmt = cfg?.inputFormat ?? DEFAULT_FMT;
    outputFmt = cfg?.outputFormat ?? DEFAULT_FMT;
    const p = cfg?.prefix ?? '';
    app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, async (_req, body) => body);
    app.get(`${p}/api/obs/presets`, async () => {
        const list = presets.map(p => ({
            name: p.name,
            description: p.description,
            domain: p.domain,
            params: p.params.map(pp => ({
                key: pp.key,
                description: pp.description,
                defaultValue: pp.defaultValue,
                schema: pp.schema,
            })),
        }));
        return { presets: list };
    });
    app.get(`${p}/api/obs/status`, async () => {
        if (!activeFilter) {
            return { active: false, message: 'No active filter' };
        }
        return { active: true, preset: activeFilter.preset, params: activeFilter.params };
    });
    app.post(`${p}/api/obs/filter`, async (req, reply) => {
        if (!activeFilter) {
            return reply.status(400).send({ error: 'No active filter set. Use WebSocket to set a preset first.' });
        }
        try {
            const result = await processAudioPipe(req.body);
            return reply.status(200).header('Content-Type', 'application/octet-stream').send(result);
        }
        catch (e) {
            return reply.status(500).send({ error: e.message });
        }
    });
    app.register(async function (fastify) {
        fastify.get(`${p}/ws/obs`, { websocket: true }, (socket, _req) => {
            let streamPipe = null;
            socket.on('message', (raw) => {
                let msg;
                try {
                    msg = JSON.parse(raw.toString());
                }
                catch {
                    socket.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
                    return;
                }
                if (msg.type === 'switch_preset') {
                    const presetName = String(msg.preset ?? '');
                    const params = msg.params ?? {};
                    try {
                        const af = setActivePreset(presetName, params);
                        // Kill any existing stream pipe so next one uses new preset
                        if (streamPipe) {
                            streamPipe.kill();
                            streamPipe = null;
                        }
                        socket.send(JSON.stringify({
                            type: 'preset_switched',
                            preset: af.preset,
                            params: af.params,
                        }));
                    }
                    catch (e) {
                        socket.send(JSON.stringify({ type: 'error', message: e.message }));
                    }
                }
                else if (msg.type === 'get_status') {
                    socket.send(JSON.stringify({
                        type: 'status',
                        active: activeFilter !== null,
                        preset: activeFilter?.preset ?? null,
                        params: activeFilter?.params ?? null,
                    }));
                }
                else if (msg.type === 'start_stream') {
                    try {
                        streamPipe = createStreamPipe();
                        streamPipe.process.stdout?.on('data', (chunk) => {
                            try {
                                socket.send(chunk);
                            }
                            catch { /* WS closed */ }
                        });
                        streamPipe.process.stderr?.on('data', (chunk) => {
                            socket.send(JSON.stringify({ type: 'stderr', data: chunk.toString('utf8') }));
                        });
                        socket.send(JSON.stringify({ type: 'stream_started' }));
                    }
                    catch (e) {
                        socket.send(JSON.stringify({ type: 'error', message: e.message }));
                    }
                }
                else if (msg.type === 'audio_data') {
                    if (!streamPipe) {
                        socket.send(JSON.stringify({ type: 'error', message: 'Stream not started. Send start_stream first.' }));
                        return;
                    }
                    const data = raw instanceof Buffer ? raw : Buffer.from(raw.toString(), 'base64');
                    try {
                        streamPipe.process.stdin?.write(data);
                    }
                    catch (e) {
                        socket.send(JSON.stringify({ type: 'error', message: e.message }));
                    }
                }
                else if (msg.type === 'stop_stream') {
                    if (streamPipe) {
                        streamPipe.kill();
                        streamPipe = null;
                    }
                    socket.send(JSON.stringify({ type: 'stream_stopped' }));
                }
                else if (msg.type === 'ping') {
                    socket.send(JSON.stringify({ type: 'pong' }));
                }
                else {
                    socket.send(JSON.stringify({ type: 'error', message: `Unknown command: ${msg.type}` }));
                }
            });
            socket.on('close', () => {
                if (streamPipe) {
                    streamPipe.kill();
                    streamPipe = null;
                }
            });
        });
    });
}
export async function createBridge(cfg) {
    const app = Fastify({ logger: false });
    await app.register(fastifyCors, { origin: true });
    await app.register(fastifyWebsocket);
    registerObsBridgeRoutes(app, cfg);
    app.get(`${cfg.prefix ?? ''}/`, async (_req, reply) => {
        return reply.type('text/html').send(`<!DOCTYPE html>
<html><body><h2>ffmpeg-toolchain OBS Bridge</h2>
<p>Active: ${activeFilter ? `${activeFilter.preset} ${JSON.stringify(activeFilter.params)}` : 'none'}</p>
<p><a href="${cfg.prefix ?? ''}/api/obs/presets">Presets</a> | <a href="${cfg.prefix ?? ''}/api/obs/status">Status</a></p>
</body></html>`);
    });
    await app.listen({ port: cfg.port, host: cfg.host ?? '127.0.0.1' });
    return app;
}
//# sourceMappingURL=obs-bridge.js.map