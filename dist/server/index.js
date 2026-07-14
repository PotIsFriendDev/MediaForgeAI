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
import { registerVisionRoutes } from './routes/vision.js';
import { registerObsBridgeRoutes, detectGpu, createRealtimePipe, setActivePreset, getActiveFilter } from '../realtime/index.js';
import { getPresetByName, applyPreset } from '../presets/index.js';
import { compileFilterGraph } from '../filters/index.js';
import { resolveTools } from '../config.js';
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
    registerVisionRoutes(app, fm);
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
            if (k === 'preset')
                continue;
            const num = Number(v);
            params[k] = isNaN(num) ? v : num;
        }
        try {
            const graph = applyPreset(spec, { input: '0:a', params });
            const compiled = compileFilterGraph(graph, spec.paramSchemas());
            return reply.send({ filterComplex: compiled.filterComplex, outputLabels: compiled.outputLabels });
        }
        catch (e) {
            return reply.status(400).send({ error: e.message });
        }
    });
    app.post('/api/realtime/set-preset', async (req, reply) => {
        const { preset, params } = req.body || {};
        if (!preset)
            return reply.status(400).send({ error: 'Missing preset' });
        try {
            const result = setActivePreset(preset, params || {});
            return reply.send({ preset: result.preset, params: result.params, filterComplex: result.compiled.filterComplex });
        }
        catch (e) {
            return reply.status(400).send({ error: e.message });
        }
    });
    app.get('/api/realtime/active-filter', async (_req, reply) => {
        const af = getActiveFilter();
        if (!af)
            return reply.send({ active: false });
        return reply.send({ active: true, preset: af.preset, params: af.params });
    });
    app.get('/ws/realtime/stream', { websocket: true }, (socket, _req) => {
        const af = getActiveFilter();
        if (!af) {
            socket.close(4000, 'No active filter set');
            return;
        }
        let pipe = null;
        let closed = false;
        socket.on('message', async (data) => {
            if (data instanceof Buffer && data.length > 0) {
                if (!pipe) {
                    try {
                        pipe = createRealtimePipe({
                            filter: af.compiled,
                            outputLabel: 'out',
                            inputFormat: { codec: 'f32le', sampleRate: 48000, channels: 2 },
                            outputFormat: { codec: 'f32le', sampleRate: 48000, channels: 2 },
                            ffmpegPath,
                        });
                        pipe.on('data', (chunk) => { if (!closed)
                            socket.send(chunk); });
                        pipe.on('error', (err) => { if (!closed)
                            socket.send(JSON.stringify({ error: err.message })); });
                    }
                    catch (e) {
                        if (!closed)
                            socket.send(JSON.stringify({ error: e.message }));
                        return;
                    }
                }
                try {
                    pipe.write(data);
                }
                catch (e) {
                    if (!closed)
                        socket.send(JSON.stringify({ error: e.message }));
                }
            }
        });
        socket.on('close', () => {
            closed = true;
            if (pipe) {
                try {
                    pipe.end();
                }
                catch { /* ignore */ }
            }
        });
    });
    // ── OBS Bridge ──────────────────────────────────────────
    registerObsBridgeRoutes(app, { ffmpegPath });
    try {
        await app.listen({ port, host: '0.0.0.0' });
        console.log(`  ffmpeg-web-ui running at http://localhost:${port}`);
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
