import { createReadStream, existsSync } from 'node:fs';
export function registerDownloadRoute(app, fm, tq) {
    app.get('/api/download/:taskId', async (req, reply) => {
        const { taskId } = req.params;
        const task = tq.getTask(taskId);
        if (!task) {
            return reply.status(404).send({ error: 'Task not found' });
        }
        if (task.status !== 'done') {
            return reply.status(400).send({ error: `Task not completed (status: ${task.status})` });
        }
        const ext = task.outputPath.includes('.') ? task.outputPath.substring(task.outputPath.lastIndexOf('.')) : '';
        const displayName = `output-${task.id.slice(0, 8)}${ext || '.wav'}`;
        if (!existsSync(task.outputPath)) {
            return reply.status(404).send({ error: 'Output file not found on disk' });
        }
        const stream = createReadStream(task.outputPath);
        reply.header('Content-Type', 'application/octet-stream');
        reply.header('Content-Disposition', `attachment; filename="${displayName}"`);
        return reply.send(stream);
    });
}
//# sourceMappingURL=download.js.map