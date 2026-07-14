import { LlmAdapter, LlmRequest, LlmResponse } from './adapter.js';
export type OpenAiAdapterOptions = {
    apiKey: string;
    /** Base URL for the OpenAI-compatible API. Default: https://api.openai.com/v1 */
    baseURL?: string;
    /** Model name. Default: gpt-4o */
    model?: string;
    /** Max tokens for the response. Default: 1024 */
    maxTokens?: number;
};
export declare class OpenAiAdapter implements LlmAdapter {
    private readonly baseURL;
    private readonly model;
    private readonly maxTokens;
    private readonly apiKey;
    constructor(opts: OpenAiAdapterOptions);
    complete(request: LlmRequest): Promise<LlmResponse>;
}
