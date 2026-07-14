import { presets } from '../../presets/index.js';
export function registerPresetsRoute(app) {
    app.get('/api/presets', async (_req, reply) => {
        const list = presets.map(p => ({
            name: p.name,
            description: p.description,
            domain: p.domain,
            params: p.paramSchemas(),
        }));
        return reply.send({ presets: list });
    });
}
//# sourceMappingURL=presets.js.map