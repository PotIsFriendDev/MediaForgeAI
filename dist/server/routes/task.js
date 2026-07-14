export function registerTaskRoute(app, tq) {
    app.get('/api/task/:taskId', async (req, reply) => {
        const { taskId } = req.params;
        const task = tq.getTask(taskId);
        if (!task) {
            return reply.status(404).send({ error: 'Task not found' });
        }
        return reply.send({
            taskId: task.id,
            status: task.status,
            progress: task.progress,
            error: task.error,
            durationMs: task.durationMs,
            createdAt: task.createdAt,
            completedAt: task.completedAt,
        });
    });
    app.post('/api/task/:taskId/cancel', async (req, reply) => {
        const { taskId } = req.params;
        const ok = tq.cancelTask(taskId);
        if (!ok) {
            return reply.status(404).send({ error: 'Task not found or already completed' });
        }
        return reply.send({ status: 'cancelled' });
    });
}
//# sourceMappingURL=task.js.map