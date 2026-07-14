export function registerUploadRoute(app, fm) {
    app.post('/api/upload', async (req, reply) => {
        const data = await req.file();
        if (!data) {
            return reply.status(400).send({ error: 'No file uploaded' });
        }
        const buffer = await data.toBuffer();
        const result = await fm.storeFile(buffer, data.filename);
        if (result.error) {
            return reply.status(400).send({ error: result.error });
        }
        return reply.send({
            fileId: result.file.id,
            originalName: result.file.originalName,
            size: result.file.size,
            mediaInfo: result.file.mediaInfo,
        });
    });
}
//# sourceMappingURL=upload.js.map