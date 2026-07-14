import { createTrace, addTraceEntry } from './trace.js';
const SYSTEM_PROMPT = `You are a media processing agent with access to the following tools:

1. **probe** — Analyze a media file's properties (format, duration, codecs, resolution).
2. **apply_preset** — Apply a registered effect preset to a media file.
3. **vision_detect** — Run YOLO object detection on a video.
4. **vision_style** — Run CLIP style classification on a video.
5. **vision_ocr** — Run OCR text recognition on a video, returns per-frame detected text.
6. **detect_highlights** — Find highlight segments in a video by combining volume, keywords, and scene changes.

Available presets: echo, lofi_degrade, underwater, adpcm, delogo, letterbox, color_grade, noise_reduction, loudnorm

Rules:
- Always probe the input file first when processing a new file.
- For each request, plan the minimal set of tool calls needed.
- Never invent tool names or parameters.
- After all tool calls, provide a human-readable summary of what was done and the results.`;
function buildToolsPayload(tools) {
    return tools.map(t => ({
        name: t.name,
        description: t.description,
        input_schema: t.inputSchema,
    }));
}
async function anthropicRequest(baseURL, apiKey, model, system, messages, tools) {
    const body = {
        model,
        system,
        max_tokens: 4096,
        messages: messages.map(m => ({
            role: m.role,
            content: m.content,
        })),
        tools: buildToolsPayload(tools),
    };
    const resp = await fetch(`${baseURL}/messages`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
    });
    if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Anthropic API error ${resp.status}: ${errBody.slice(0, 500)}`);
    }
    const data = (await resp.json());
    return data;
}
export async function runAgent(userPrompt, tools, opts = {}) {
    const apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY ?? '';
    if (!apiKey) {
        throw new Error('ANTHROPIC_API_KEY is required. Set it via option or environment variable.');
    }
    const baseURL = (opts.baseURL ?? 'https://api.anthropic.com/v1').replace(/\/+$/, '');
    const model = opts.model ?? 'claude-sonnet-4-6';
    const maxToolCalls = opts.maxToolCalls ?? 15;
    const trace = createTrace();
    let toolCallCount = 0;
    const messages = [
        { role: 'user', content: [{ type: 'text', text: userPrompt }] },
    ];
    addTraceEntry(trace, { step: 0, type: 'llm_thought', content: `User: ${userPrompt}` });
    while (true) {
        // Check tool call limit
        if (toolCallCount >= maxToolCalls) {
            const msg = `Reached tool call limit (${maxToolCalls}). Stopping.`;
            addTraceEntry(trace, { step: toolCallCount, type: 'llm_thought', content: msg });
            return { text: msg, trace, toolCallCount };
        }
        const response = await anthropicRequest(baseURL, apiKey, model, SYSTEM_PROMPT, messages, tools);
        const toolUseBlocks = response.content.filter((b) => b.type === 'tool_use');
        const textBlocks = response.content.filter((b) => b.type === 'text');
        // Record LLM response
        const llmText = textBlocks.map(b => b.text).join('\n');
        if (llmText) {
            addTraceEntry(trace, { step: toolCallCount, type: 'llm_thought', content: llmText });
        }
        // If no tool calls, we're done
        if (toolUseBlocks.length === 0) {
            return { text: llmText || 'No response from model.', trace, toolCallCount };
        }
        // Add assistant response to messages
        messages.push({ role: 'assistant', content: response.content });
        // Execute each tool call
        const toolResults = [];
        for (const block of toolUseBlocks) {
            toolCallCount++;
            const tool = tools.find(t => t.name === block.name);
            if (!tool) {
                const errMsg = `Unknown tool: ${block.name}`;
                addTraceEntry(trace, { step: toolCallCount, type: 'tool_call', content: errMsg });
                toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: errMsg });
                continue;
            }
            const args = block.input;
            addTraceEntry(trace, {
                step: toolCallCount,
                type: 'tool_call',
                content: `${tool.name}(${JSON.stringify(args)})`,
            });
            let result;
            try {
                result = await tool.execute(args);
            }
            catch (e) {
                result = { success: false, output: `Tool execution threw: ${e.message}` };
            }
            const resultStr = result.success
                ? `Success: ${result.output.slice(0, 2000)}`
                : `Error: ${result.output.slice(0, 2000)}`;
            addTraceEntry(trace, { step: toolCallCount, type: 'tool_result', content: resultStr });
            toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: resultStr });
        }
        messages.push({ role: 'user', content: toolResults });
    }
}
//# sourceMappingURL=runner.js.map