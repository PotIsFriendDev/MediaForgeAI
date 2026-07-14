import { probeMediaCached } from '../../probe/index.js';
export function registerProbeRoute(app, fm) {
    app.post('/api/probe/:fileId', async (req, reply) => {
        const { fileId } = req.params;
        const file = fm.getFile(fileId);
        if (!file) {
            return reply.status(404).send({ error: 'File not found' });
        }
        try {
            const info = await probeMediaCached(file.filePath);
            return reply.send({ mediaInfo: info });
        }
        catch (e) {
            return reply.status(500).send({ error: e.message });
        }
    });
}
//# sourceMappingURL=probe.js.map