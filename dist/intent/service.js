// Intent-to-filter-graph mapper + explanation layer + LLM orchestrator.
//
// The flow:
//   natural language -> LLM adapter -> raw JSON text -> Zod parse ->
//   Intent -> explanation (for user confirmation) -> FilterGraph ->
//   compile -> exec
import { parseIntent } from './schema.js';
import { applyPreset, getPresetByName, presets } from '../presets/index.js';
function buildSystemPrompt(media) {
    const lines = [
        'You are an audio/video effect intent extractor.',
        '',
        'The input is a media file. Apply the user\'s verbal description to a structured intent.',
        '',
        'Available presets:',
    ];
    for (const p of presets) {
        lines.push(`- ${p.name} (${p.domain}): ${p.description}`);
    }
    lines.push('');
    lines.push(`This file has: ${media.audio ? 'audio' : 'no audio'}${media.video ? ' + video' : ''}.`);
    lines.push('');
    lines.push('Rules:');
    lines.push('- Output a JSON object matching the emit_intent tool schema. No prose.');
    lines.push('- Never invent preset types.');
    lines.push('- If the user\'s request is ambiguous, set confidence < 0.6 and add clarifyingQuestions.');
    lines.push('- Never include ffmpeg flags, shell commands, or raw filter strings.');
    return lines.join('\n');
}
export class IntentService {
    llm;
    constructor(llm) {
        this.llm = llm;
    }
    /** Run the LLM to turn a user description into an Intent, then map to
     *  one or more FilterGraphs (one per effect). */
    async fromUserDescription(userText, mediaInfo) {
        const systemPrompt = buildSystemPrompt(mediaInfo);
        let raw;
        try {
            const resp = await this.llm.complete({ system: systemPrompt, user: userText, context: mediaInfo });
            raw = resp.text;
        }
        catch (e) {
            return { kind: 'invalid', reason: `LLM call failed: ${e.message}` };
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch (e) {
            return { kind: 'invalid', reason: `LLM returned non-JSON: ${raw.slice(0, 200)}` };
        }
        let intent;
        try {
            intent = parseIntent(parsed);
        }
        catch (e) {
            return { kind: 'invalid', reason: e.message };
        }
        if (intent.clarifyingQuestions && intent.clarifyingQuestions.length > 0) {
            return { kind: 'need_clarification', intent, questions: intent.clarifyingQuestions };
        }
        if (intent.confidence < 0.6) {
            return {
                kind: 'need_clarification',
                intent,
                questions: intent.clarifyingQuestions ?? ['Please describe the effect more specifically.'],
            };
        }
        if (intent.effects.length === 0) {
            return { kind: 'need_clarification', intent, questions: ['No effects matched your description.'] };
        }
        // Build one FilterGraph per effect. We compose them sequentially:
        // each subsequent effect takes the previous's output as input.
        const graphs = intentToFilterGraphs(intent, mediaInfo);
        const warnings = validateAgainstMedia(intent, mediaInfo);
        const explanation = { ...explainIntent(intent), warnings };
        return { kind: 'ready', intent, explanation, graphs };
    }
}
/** Map an Intent to one or more FilterGraphs. One graph per effect;
 *  the user can chain them by feeding the output of graph N into the
 *  input of graph N+1. The exec layer (Phase 3) handles this today via
 *  passthrough, but in the future we can compile a single multi-effect
 *  filter_complex graph.
 */
export function intentToFilterGraphs(intent, _media) {
    return intent.effects.map((eff) => intentToFilterGraph(eff, intent.targetStream));
}
function intentToFilterGraph(eff, _targetStream) {
    const spec = getPresetByName(eff.type);
    if (!spec) {
        // schema already validated the type, but defensively re-check.
        throw new Error(`unknown preset type "${eff.type}" — this should have been caught by the schema`);
    }
    const input = spec.domain === 'audio' ? '0:a' : '0:v';
    return applyPreset(spec, {
        input,
        params: (eff.params ?? {}),
    });
}
export function explainIntent(intent) {
    const effects = intent.effects.map((eff) => {
        const spec = getPresetByName(eff.type);
        return {
            type: eff.type,
            description: eff.note ?? spec?.description ?? '(unknown preset)',
        };
    });
    return {
        summary: intent.interpretation,
        effects,
        warnings: [],
    };
}
export function validateAgainstMedia(intent, media) {
    const warnings = [];
    for (const eff of intent.effects) {
        const spec = getPresetByName(eff.type);
        if (!spec)
            continue;
        if (spec.domain === 'video' && !media.video) {
            warnings.push(`Effect "${eff.type}" targets video but the file has no video stream.`);
        }
        if (spec.domain === 'audio' && !media.audio) {
            warnings.push(`Effect "${eff.type}" targets audio but the file has no audio stream.`);
        }
    }
    return warnings;
}
//# sourceMappingURL=service.js.map