import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCors from '@fastify/cors';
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
const __dirname = dirname(fileURLToPath(import.meta.url));
export async function startServer(port = 3000) {
    const app = Fastify({ logger: false });
    await app.register(fastifyCors, { origin: true });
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