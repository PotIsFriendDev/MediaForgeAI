import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCors from '@fastify/cors';
import fastifyWebsocket from '@fastify/websocket';
import fastifyMultipart from '@fastify/multipart';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileManager } from './services/file-manager.js';
import { TaskQueue } from './services/task-queue.js';
import { registerUploadRoute } from './routes/upload.js';
import { registerProbeRoute } from './routes/probe.js';
import { registerIntentRoute } from './routes/intent.js';
import { registerPresetsRoute } from './routes/presets.js';
import { registerApplyRoute } from './routes/apply.js';
import { registerTaskRoute } from './routes/task.js';
import { registerDownloadRoute } from './routes/download.js';
import { registerObsBridgeRoutes, detectGpu, createRealtimePipe, setActivePreset, getActiveFilter, getPresetByName, applyPreset, compileFilterGraph, resolveTools } from '../realtime/index.js';
import { spawn } from 'node:child_process';
const __dirname = dirname(fileURLToPath(import.meta.url));
export async function startServer(port = 3000) {
    const app = Fastify({ logger: false });
    await app.register(fastifyCors, { origin: true });
    await app.register(fastifyWebsocket);
    await app.register(fastifyMultipart, {
        limits: { fileSize: 500 * 1024 * 1024 },
    });
    const publicRoot = join(__dirname, '..', '..', 'public');
    await app.register(fastifyStatic, {
        root: publicRoot,
        prefix: '/',
    });
    const fm = new FileManager();
    const tq = new TaskQueue();
    registerUploadRoute(app, fm);
    registerProbeRoute(app, fm);
    registerIntentRoute(app, fm);
    registerPresetsRoute(app);
    registerApplyRoute(app, fm, tq);
    registerTaskRoute(app, tq);
    registerDownloadRoute(app, fm, tq);
    // ── Realtime endpoints ──────────────────────────────────
    const ffmpegPath = resolveTools().ffmpeg;
    app.get('/api/realtime/gpu-info', async (_req, reply) => {
        const info = detectGpu(ffmpegPath);
        return reply.send(info);
    });
    app.post('/api/realtime/filter', async (req, reply) => {
        const query = req.query;
        const presetName = query.preset;
        if (!presetName) {
            return reply.status(400).send({ error: 'Missing preset query param' });
        }
        const spec = getPresetByName(presetName);
        if (!spec || spec.domain !== 'audio') {
            return reply.status(400).send({ error: `Unknown or non-audio preset: ${presetName}` });
        }
        const params = {};
        for (const [k, v] of Object.entries(query)) {
            if (k === 'preset') continue;
            const num = Number(v);
            params[k] = Number.isFinite(num) ? num : v;
        }
        const graph = applyPreset(spec, { input: '0:a', params });
        const compiled = compileFilterGraph(graph, spec.paramSchemas());
        const chunks = [];
        req.raw.on('data', (chunk) => chunks.push(chunk));
        await new Promise((resolve) => req.raw.on('end', resolve));
        const inputPcm = Buffer.concat(chunks);
        if (inputPcm.length < 4) {
            return reply.status(400).send({ error: 'No PCM data received' });
        }
        const args = [
            '-y',
            '-f', 'f32le', '-ar', '48000', '-ac', '2',
            '-i', 'pipe:0',
            '-filter_complex', compiled.filterComplex,
            '-map', `[${compiled.outputLabels['out']}]`,
            '-f', 'f32le',
            'pipe:1',
        ];
        const child = spawn(ffmpegPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });
        const outChunks = [];
        child.stdout?.on('data', (chunk) => outChunks.push(chunk));
        let stderr = '';
        child.stderr?.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
        child.stdin.write(inputPcm);
        child.stdin.end();
        const code = await new Promise((resolve) => { child.on('close', resolve); });
        if (code !== 0) {
            return reply.status(500).send({ error: `ffmpeg exited ${code}: ${stderr.slice(-200)}` });
        }
        const outputPcm = Buffer.concat(outChunks);
        return reply.type('application/octet-stream').send(outputPcm);
    });
    // WebSocket streaming endpoint
    app.register(async function (fastify) {
        fastify.get('/ws/realtime/stream', { websocket: true }, (socket, _req) => {
            let pipe = null;
            let presetName = '';
            let params = {};
            function ensurePipe() {
                if (pipe) return true;
                if (!presetName) {
                    socket.send(JSON.stringify({ type: 'error', message: 'No preset set. Send set_preset first.' }));
                    return false;
                }
                try {
                    setActivePreset(presetName, params);
                    const af = getActiveFilter();
                    if (!af) { socket.send(JSON.stringify({ type: 'error', message: 'Failed to set preset' })); return false; }
                    pipe = createRealtimePipe({
                        filter: af.compiled,
                        outputLabel: 'out',
                        inputFormat: { codec: 'f32le', sampleRate: 48000, channels: 2 },
                        outputFormat: { codec: 'f32le', sampleRate: 48000, channels: 2 },
                        ffmpegPath,
                    });
                    pipe.process.stdout?.on('data', (chunk) => {
                        try { socket.send(chunk); } catch { }
                    });
                    socket.send(JSON.stringify({ type: 'stream_started', preset: presetName }));
                    return true;
                }
                catch (e) {
                    socket.send(JSON.stringify({ type: 'error', message: e.message }));
                    return false;
                }
            }
            socket.on('message', (raw) => {
                let isJson = false;
                let msg = null;
                try { msg = JSON.parse(raw.toString()); isJson = true; }
                catch { }
                if (isJson && msg) {
                    if (msg.type === 'set_preset') {
                        presetName = String(msg.preset ?? '');
                        params = (msg.params ?? {});
                        if (pipe) { pipe.kill(); pipe = null; }
                        socket.send(JSON.stringify({ type: 'preset_set', preset: presetName }));
                        return;
                    }
                    if (msg.type === 'start') {
                        if (pipe) { pipe.kill(); pipe = null; }
                        ensurePipe();
                        return;
                    }
                    if (msg.type === 'stop') {
                        if (pipe) { pipe.kill(); pipe = null; }
                        socket.send(JSON.stringify({ type: 'stream_stopped' }));
                        return;
                    }
                    if (msg.type === 'ping') {
                        socket.send(JSON.stringify({ type: 'pong' }));
                        return;
                    }
                    socket.send(JSON.stringify({ type: 'error', message: `Unknown command: ${msg.type}` }));
                    return;
                }
                if (!ensurePipe()) return;
                try {
                    pipe.process.stdin?.write(raw instanceof Buffer ? raw : Buffer.from(raw));
                }
                catch (writeErr) {
                    socket.send(JSON.stringify({ type: 'error', message: writeErr.message }));
                }
            });
            socket.on('close', () => {
                if (pipe) { pipe.kill(); pipe = null; }
            });
        });
    });
    // OBS Bridge routes embedded
    registerObsBridgeRoutes(app, { ffmpegPath });
    try {
        await app.listen({ port, host: '0.0.0.0' });
        console.log(`  MediaForgeAI running at http://localhost:${port}`);
    }
    catch (e) {
        console.error('Failed to start server:', e);
        process.exit(1);
    }
    process.on('SIGINT', () => {
        fm.destroy();
        app.close().then(() => process.exit(0));
    });
    process.on('SIGTERM', () => {
        fm.destroy();
        app.close().then(() => process.exit(0));
    });
}
//# sourceMappingURL=index.js.map
