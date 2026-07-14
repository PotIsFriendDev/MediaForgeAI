export type LlmRequest = {
    /** System prompt — explains the JSON schema and output rules. */
    system: string;
    /** User prompt — natural language + any context. */
    user: string;
    /** Optional media info summary (probe results) so the LLM can decide
     *  what makes sense (e.g. don't apply delogo to an audio-only file). */
    context?: unknown;
};
export type LlmResponse = {
    /** The model's raw text. We always ask for JSON, so this is JSON. */
    text: string;
    /** Token usage if reported. */
    usage?: {
        input: number;
        output: number;
    };
};
export interface LlmAdapter {
    /** Translate natural language into structured intent JSON text. */
    complete(request: LlmRequest): Promise<LlmResponse>;
}
