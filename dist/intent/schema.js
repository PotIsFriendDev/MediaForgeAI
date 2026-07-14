// Intent JSON schema — the contract between the LLM layer and the rest of
// the toolchain. Nothing downstream reads anything not declared here.
//
// The schema mirrors the preset registry (Phase 2): every Effect.type
// must match a registered preset name. Param values are validated against
// the preset's own schema; we do not duplicate bounds in the Zod schema
// because the source of truth lives in src/presets/*.
import { z } from 'zod';
import { getPresetByName, presets } from '../presets/index.js';
import { IntentValidationError } from '../errors.js';
export const PRESET_NAMES = presets.map(p => p.name);
// Effect = one application of a preset. Params are typed loosely at the LLM
// boundary; we re-validate at compile time using the preset's schema.
const effectSchema = z.object({
    type: z.string().refine(n => PRESET_NAMES.includes(n), {
        message: `type must be one of [${PRESET_NAMES.join(', ')}]`,
    }),
    /** Param overrides keyed by preset param key. */
    params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).optional(),
    /** A free-text note from the LLM about this effect, e.g. "makes voice sound
     *  tinny, with mild cassette warble". Shown in the explanation layer. */
    note: z.string().optional(),
});
export const intentSchema = z.object({
    /** Natural-language restatement of the user's request. */
    interpretation: z.string(),
    /** Confidence in [0, 1]. Below 0.6 we surface a clarification prompt. */
    confidence: z.number().min(0).max(1),
    effects: z.array(effectSchema).min(1),
    /** Which stream(s) the user wants to affect. */
    targetStream: z.enum(['audio', 'video', 'both']),
    /** Optional clarifying questions for the user. If non-empty, the caller
     *  should pause and ask before compiling. */
    clarifyingQuestions: z.array(z.string()).optional(),
});
/** Throws IntentValidationError on failure. */
export function parseIntent(raw) {
    try {
        return intentSchema.parse(raw);
    }
    catch (e) {
        const err = e;
        const summary = err.issues.map(i => {
            // For issues inside the `effects[i].type` slot, surface the actual
            // value the LLM produced — much more useful for debugging than
            // "type must be one of [...]".
            const path = i.path.join('.');
            const val = raw;
            let actual = undefined;
            if (path === 'effects.0.type' && Array.isArray(val?.effects) && val.effects[0]) {
                actual = val.effects[0].type;
            }
            else {
                // try to read the value at the path
                let cursor = val;
                for (const seg of i.path) {
                    if (cursor == null)
                        break;
                    cursor = cursor[seg];
                }
                actual = cursor;
            }
            const suffix = actual !== undefined ? ` (got ${JSON.stringify(actual)})` : '';
            return `${path}: ${i.message}${suffix}`;
        }).join('; ');
        throw new IntentValidationError(summary, raw);
    }
}
// Re-export for callers that want to introspect a parsed intent.
export { getPresetByName };
//# sourceMappingURL=schema.js.map