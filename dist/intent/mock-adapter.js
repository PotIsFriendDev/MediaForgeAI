// Mock LLM adapter — used in tests. Returns a canned intent from a
// pre-loaded map keyed by user input. Real adapters (AnthropicAdapter
// below) wrap a real model.
export class MockLlmAdapter {
    responses;
    /** Every call recorded, in order. */
    calls = [];
    constructor(responses = {}) {
        this.responses = responses;
    }
    async complete(request) {
        this.calls.push(request);
        // Match the longest key found in the user prompt.
        const user = request.user;
        let best = null;
        for (const [key, text] of Object.entries(this.responses)) {
            if (user.includes(key) && (best === null || key.length > best.key.length)) {
                best = { key, text };
            }
        }
        if (best)
            return { text: best.text };
        // Default: a valid-but-low-confidence clarification request. Note that
        // effects is non-empty so the schema accepts the JSON; the service
        // routes low confidence to the need_clarification branch (Phase 4).
        return {
            text: JSON.stringify({
                interpretation: 'I am not sure what you mean.',
                confidence: 0.3,
                effects: [{ type: 'echo' }],
                targetStream: 'audio',
                clarifyingQuestions: ['Could you describe the effect you want?'],
            }),
        };
    }
}
//# sourceMappingURL=mock-adapter.js.map