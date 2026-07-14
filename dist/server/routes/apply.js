import { getPresetByName, applyPreset } from '../../presets/index.js';
import { compileFilterGraph } from '../../filters/index.js';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { mkdirSync, existsSync } from 'node:fs';
export function registerApplyRoute(app, fm, tq) {
    app.post('/api/apply-preset', async (req, reply) => {
        const body = req.body;
        if (!body?.fileId || !body?.preset) {
            return reply.status(400).send({ error: 'Missing required fields: fileId, preset' });
        }
        const file = fm.getFile(body.fileId);
        if (!file) {
            return reply.status(404).send({ error: 'File not found' });
        }
        const media = file.mediaInfo;
        const hasAudio = media ? media.audio.length > 0 : false;
        const hasVideo = media ? media.video.length > 0 : false;
        const rawParams = body.params ?? {};
        try {
            let compiled;
            let outExt = '.wav';
            const spec = getPresetByName(body.preset);
            if (spec) {
                const inputLabel = spec.domain === 'audio' ? '0:a' : '0:v';
                const graph = applyPreset(spec, { input: inputLabel, params: rawParams });
                compiled = compileFilterGraph(graph, spec.paramSchemas());
                outExt = spec.domain === 'video' ? '.mp4' : '.wav';
            }
            else {
                const isAudioFilter = hasAudio && !hasVideo;
                const inputLabel = isAudioFilter ? '0:a' : '0:v';
                const node = {
                    name: body.preset,
                    inputs: [inputLabel],
                    outputs: ['out'],
                    params: rawParams,
                };
                const schemas = {};
                compiled = compileFilterGraph({
                    nodes: [node],
                    outputs: [{ ref: 'n0:out', stream: isAudioFilter ? 'audio' : 'video' }],
                }, schemas);
                outExt = isAudioFilter ? '.wav' : '.mp4';
            }
            const outputId = randomUUID();
            const outDir = join(tmpdir(), 'ffmpeg-web-ui');
            if (!existsSync(outDir))
                mkdirSync(outDir, { recursive: true });
            const outputPath = join(outDir, outputId + outExt);
            const task = tq.createTask(file.filePath, outputPath, compiled);
            return reply.send({ taskId: task.id, status: task.status, outputId });
        }
        catch (e) {
            return reply.status(400).send({ error: `Failed to compile: ${e.message}` });
        }
    });
}
//# sourceMappingURL=apply.js.map