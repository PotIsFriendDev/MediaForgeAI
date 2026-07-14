import { z } from 'zod';
import { getPresetByName } from '../presets/index.js';
export declare const PRESET_NAMES: string[];
declare const effectSchema: z.ZodObject<{
    type: z.ZodEffects<z.ZodString, string, string>;
    /** Param overrides keyed by preset param key. */
    params: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnion<[z.ZodNumber, z.ZodString, z.ZodBoolean]>>>;
    /** A free-text note from the LLM about this effect, e.g. "makes voice sound
     *  tinny, with mild cassette warble". Shown in the explanation layer. */
    note: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    type: string;
    params?: Record<string, string | number | boolean> | undefined;
    note?: string | undefined;
}, {
    type: string;
    params?: Record<string, string | number | boolean> | undefined;
    note?: string | undefined;
}>;
export declare const intentSchema: z.ZodObject<{
    /** Natural-language restatement of the user's request. */
    interpretation: z.ZodString;
    /** Confidence in [0, 1]. Below 0.6 we surface a clarification prompt. */
    confidence: z.ZodNumber;
    effects: z.ZodArray<z.ZodObject<{
        type: z.ZodEffects<z.ZodString, string, string>;
        /** Param overrides keyed by preset param key. */
        params: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnion<[z.ZodNumber, z.ZodString, z.ZodBoolean]>>>;
        /** A free-text note from the LLM about this effect, e.g. "makes voice sound
         *  tinny, with mild cassette warble". Shown in the explanation layer. */
        note: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        type: string;
        params?: Record<string, string | number | boolean> | undefined;
        note?: string | undefined;
    }, {
        type: string;
        params?: Record<string, string | number | boolean> | undefined;
        note?: string | undefined;
    }>, "many">;
    /** Which stream(s) the user wants to affect. */
    targetStream: z.ZodEnum<["audio", "video", "both"]>;
    /** Optional clarifying questions for the user. If non-empty, the caller
     *  should pause and ask before compiling. */
    clarifyingQuestions: z.ZodOptional<z.ZodArray<z.ZodString, "many">>;
}, "strip", z.ZodTypeAny, {
    interpretation: string;
    confidence: number;
    effects: {
        type: string;
        params?: Record<string, string | number | boolean> | undefined;
        note?: string | undefined;
    }[];
    targetStream: "audio" | "video" | "both";
    clarifyingQuestions?: string[] | undefined;
}, {
    interpretation: string;
    confidence: number;
    effects: {
        type: string;
        params?: Record<string, string | number | boolean> | undefined;
        note?: string | undefined;
    }[];
    targetStream: "audio" | "video" | "both";
    clarifyingQuestions?: string[] | undefined;
}>;
export type Intent = z.infer<typeof intentSchema>;
export type Effect = z.infer<typeof effectSchema>;
/** Throws IntentValidationError on failure. */
export declare function parseIntent(raw: unknown): Intent;
export { getPresetByName };
