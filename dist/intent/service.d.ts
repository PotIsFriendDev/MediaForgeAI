import { LlmAdapter } from './adapter.js';
import { Intent } from './schema.js';
import { FilterGraph } from '../filters/types.js';
export type Explanation = {
    /** One-line restatement of the user's request. */
    summary: string;
    /** Per-effect human-readable description. */
    effects: Array<{
        type: string;
        description: string;
    }>;
    /** Warnings (e.g. intent applies delogo but input has no video). */
    warnings: string[];
};
export type IntentResult = {
    kind: 'ready';
    intent: Intent;
    explanation: Explanation;
    graphs: FilterGraph[];
} | {
    kind: 'need_clarification';
    intent: Intent;
    questions: string[];
} | {
    kind: 'invalid';
    reason: string;
};
export declare class IntentService {
    private readonly llm;
    constructor(llm: LlmAdapter);
    /** Run the LLM to turn a user description into an Intent, then map to
     *  one or more FilterGraphs (one per effect). */
    fromUserDescription(userText: string, mediaInfo: {
        audio: boolean;
        video: boolean;
    }): Promise<IntentResult>;
}
/** Map an Intent to one or more FilterGraphs. One graph per effect;
 *  the user can chain them by feeding the output of graph N into the
 *  input of graph N+1. The exec layer (Phase 3) handles this today via
 *  passthrough, but in the future we can compile a single multi-effect
 *  filter_complex graph.
 */
export declare function intentToFilterGraphs(intent: Intent, _media: {
    audio: boolean;
    video: boolean;
}): FilterGraph[];
export declare function explainIntent(intent: Intent): Explanation;
export declare function validateAgainstMedia(intent: Intent, media: {
    audio: boolean;
    video: boolean;
}): string[];
