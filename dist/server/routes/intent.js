import { IntentService, OpenAiAdapter, explainIntent } from '../../intent/index.js';
function getDeepSeekAdapter() {
    const apiKey = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || '';
    if (!apiKey) {
        throw new Error('No API key found. Set DEEPSEEK_API_KEY or OPENAI_API_KEY environment variable.');
    }
    return new OpenAiAdapter({
        apiKey,
        baseURL: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
        maxTokens: 2048,
    });
}
export function registerIntentRoute(app, fm) {
    app.post('/api/intent', async (req, reply) => {
        const body = req.body;
        if (!body?.description?.trim()) {
            return reply.status(400).send({ error: 'Missing "description" field' });
        }
        let mediaInfo = { audio: false, video: false };
        if (body.fileId) {
            const file = fm.getFile(body.fileId);
            if (!file) {
                return reply.status(404).send({ error: 'File not found' });
            }
            const mi = file.mediaInfo;
            if (mi) {
                mediaInfo = { audio: mi.audio ? mi.audio.length > 0 : false, video: mi.video ? mi.video.length > 0 : false };
            }
        }
        try {
            const adapter = getDeepSeekAdapter();
            const service = new IntentService(adapter);
            const result = await service.fromUserDescription(body.description, mediaInfo);
            if (result.kind === 'ready') {
                const explanation = explainIntent(result.intent);
                return reply.send({
                    kind: 'ready',
                    intent: { effects: result.intent.effects, targetStream: result.intent.targetStream },
                    explanation,
                });
            }
            if (result.kind === 'need_clarification') {
                return reply.send({
                    kind: 'need_clarification',
                    questions: result.intent?.clarifyingQuestions ?? ['Could you provide more details?'],
                    partialIntent: result.intent?.effects ? { effects: result.intent.effects } : null,
                });
            }
            return reply.send({ kind: 'invalid', error: result.reason || 'Could not parse your request as a valid effect.' });
        }
        catch (e) {
            return reply.status(500).send({ kind: 'invalid', error: `LLM error: ${e.message}` });
        }
    });
}
//# sourceMappingURL=intent.js.map