// AnthropicAdapter — production adapter using the Anthropic SDK.
// We use the `tool_use` feature so the model is *forced* to emit JSON
// matching our tool's input_schema. The model is not allowed to free-form
// text, and the JSON it produces is *guaranteed* to conform to the schema
// the tool declares — though we still re-validate with Zod in case the
// SDK version is mismatched.
//
// The schema passed to `tool_use` is built from the same Zod schema in
// intent/schema.ts via zod-to-json-schema. We dynamic-import that
// package so unit tests of the rest of the project don't need it.
import { intentSchema, PRESET_NAMES } from './schema.js';
let zodToJsonSchemaImpl = null;
async function getZodToJsonSchema() {
    if (zodToJsonSchemaImpl)
        return zodToJsonSchemaImpl;
    try {
        // @ts-ignore - optional peer dep
        const mod = await import('zod-to-json-schema');
        zodToJsonSchemaImpl = mod.zodToJsonSchema;
        return zodToJsonSchemaImpl;
    }
    catch {
        throw new Error('AnthropicAdapter requires the optional "zod-to-json-schema" peer dep. ' +
            'Install with: npm install zod-to-json-schema');
    }
}
const SYSTEM_PROMPT = `You are an audio/video effect intent extractor. Your ONLY job is to convert a natural-language request into a JSON object that matches the tool schema.

Rules:
1. Never invent effect types. Valid types: ${PRESET_NAMES.join(', ')}.
2. Numeric params must be inside the documented range; if the user does not specify, omit the param so the default applies.
3. If the user's request is ambiguous (e.g. "make it sound old"), set confidence below 0.6 and populate clarifyingQuestions.
4. Never include shell commands, ffmpeg flags, or raw filter strings. You must NOT compose ffmpeg invocations — that is not your job.
5. Output is a tool call. Do not write any prose.`;
export class AnthropicAdapter {
    client;
    model;
    maxTokens;
    // The SDK is injected (rather than imported) to keep this file testable
    // without the actual anthropic dep at test time.
    constructor(client, model = 'claude-sonnet-4-6', maxTokens = 1024) {
        this.client = client;
        this.model = model;
        this.maxTokens = maxTokens;
    }
    async complete(request) {
        const z2js = await getZodToJsonSchema();
        const tool = {
            name: 'emit_intent',
            description: 'Emit a structured audio/video processing intent.',
            input_schema: z2js(intentSchema, { target: 'openApi3' }),
        };
        const resp = await this.client.messages.create({
            model: this.model,
            max_tokens: this.maxTokens,
            system: `${SYSTEM_PROMPT}\n\nUser request context:\n${request.system}`,
            tools: [tool],
            tool_choice: { type: 'tool', name: 'emit_intent' },
            messages: [{ role: 'user', content: request.user }],
        });
        for (const block of resp.content) {
            if (block.type === 'tool_use' && block.name === 'emit_intent') {
                return {
                    text: JSON.stringify(block.input),
                    usage: resp.usage
                        ? { input: resp.usage.input_tokens, output: resp.usage.output_tokens }
                        : undefined,
                };
            }
        }
        const text = resp.content.find(b => b.type === 'text');
        return {
            text: text?.text ?? '{}',
            usage: resp.usage ? { input: resp.usage.input_tokens, output: resp.usage.output_tokens } : undefined,
        };
    }
}
//# sourceMappingURL=anthropic-adapter.js.map