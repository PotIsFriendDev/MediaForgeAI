// OpenAI-compatible LLM adapter.
//
// Works with any provider that exposes an OpenAI-compatible Chat Completions
// endpoint: OpenAI, DeepSeek, Groq, Together, local LLMs (vLLM, Ollama), etc.
//
// Uses function calling (tools) to force structured JSON output matching our
// Zod schema. When function calling is unavailable (some local models), falls
// back to extracting JSON from the content text.
//
// Config:
//   const adapter = new OpenAiAdapter({
//     apiKey: process.env.OPENAI_API_KEY!,
//     baseURL: 'https://api.deepseek.com/v1',   // default: https://api.openai.com/v1
//     model: 'deepseek-chat',                     // default: gpt-4o
//   });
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
        throw new Error('OpenAiAdapter requires the optional "zod-to-json-schema" peer dep. ' +
            'Install with: npm install zod-to-json-schema');
    }
}
const SYSTEM_PROMPT = `You are an audio/video effect intent extractor. Your ONLY job is to convert a natural-language request into a JSON object that matches the provided function schema.

Rules:
1. Never invent effect types. Valid types: ${PRESET_NAMES.join(', ')}.
2. Numeric params must be inside the documented range; if the user does not specify, omit the param so the default applies.
3. If the user's request is ambiguous (e.g. "make it sound old"), set confidence below 0.6 and populate clarifyingQuestions.
4. Never include shell commands, ffmpeg flags, or raw filter strings.
5. Output must be a function call to "emit_intent". Do not write any prose.`;
export class OpenAiAdapter {
    baseURL;
    model;
    maxTokens;
    apiKey;
    constructor(opts) {
        this.apiKey = opts.apiKey;
        this.baseURL = (opts.baseURL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
        this.model = opts.model ?? 'gpt-4o';
        this.maxTokens = opts.maxTokens ?? 1024;
    }
    async complete(request) {
        const z2js = await getZodToJsonSchema();
        const parameters = z2js(intentSchema, { target: 'openApi3' });
        const tool = {
            type: 'function',
            function: {
                name: 'emit_intent',
                description: 'Emit a structured audio/video processing intent.',
                parameters: parameters,
            },
        };
        const messages = [
            { role: 'system', content: `${SYSTEM_PROMPT}\n\nUser request context:\n${request.system}` },
            { role: 'user', content: request.user },
        ];
        const body = {
            model: this.model,
            messages,
            tools: [tool],
            tool_choice: { type: 'function', function: { name: 'emit_intent' } },
            max_tokens: this.maxTokens,
        };
        const resp = await fetch(`${this.baseURL}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`,
            },
            body: JSON.stringify(body),
        });
        if (!resp.ok) {
            const errorBody = await resp.text().catch(() => '');
            throw new Error(`OpenAI API error: ${resp.status} ${resp.statusText}${errorBody ? '\n' + errorBody.slice(0, 500) : ''}`);
        }
        const data = (await resp.json());
        const choice = data.choices?.[0];
        if (!choice) {
            throw new Error('OpenAI API returned no choices');
        }
        const msg = choice.message;
        // Try function call first
        if (msg.tool_calls && msg.tool_calls.length > 0) {
            const fnCall = msg.tool_calls.find(tc => tc.function.name === 'emit_intent');
            if (fnCall) {
                return {
                    text: fnCall.function.arguments,
                    usage: data.usage ? { input: data.usage.prompt_tokens, output: data.usage.completion_tokens } : undefined,
                };
            }
        }
        // Fallback: extract JSON from content text (for models that don't support function calling)
        if (msg.content) {
            const jsonMatch = msg.content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return {
                    text: jsonMatch[0],
                    usage: data.usage ? { input: data.usage.prompt_tokens, output: data.usage.completion_tokens } : undefined,
                };
            }
        }
        throw new Error(`OpenAI API response contained no function call or JSON. ` +
            `finish_reason: ${choice.finish_reason}, content: ${(msg.content ?? '').slice(0, 200)}`);
    }
}
//# sourceMappingURL=openai-adapter.js.map