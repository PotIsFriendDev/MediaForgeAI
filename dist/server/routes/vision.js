import { runVisionWorker, checkPythonEnvironment } from '../../vision/index.js';
import { OcrResultSchema } from '../../vision/types.js';
export function registerVisionRoutes(app, fm) {
    app.post('/api/vision/ocr', async (req, reply) => {
        const body = req.body;
        if (!body?.fileId) {
            return reply.status(400).send({ error: 'Missing required field: fileId' });
        }
        const filePath = fm.getFilePath(body.fileId);
        if (!filePath) {
            return reply.status(404).send({ error: 'File not found' });
        }
        const issues = checkPythonEnvironment();
        if (issues.length > 0) {
            return reply.status(500).send({ error: `Python environment not ready: ${issues.join('; ')}` });
        }
        try {
            const sampleRate = body.sampleRate ?? 1;
            const lang = body.lang ?? 'en';
            const result = await runVisionWorker('ocr.py', [
                filePath, '--sample-rate', String(sampleRate), '--lang', lang,
            ], { timeoutMs: 300000 });
            OcrResultSchema.parse(result.data);
            return reply.send({ success: true, data: result.data, durationMs: result.durationMs });
        }
        catch (e) {
            return reply.status(500).send({ error: `OCR failed: ${e.message}` });
        }
    });
}
//# sourceMappingURL=vision.js.map