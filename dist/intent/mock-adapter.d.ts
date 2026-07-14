import { LlmAdapter, LlmRequest, LlmResponse } from './adapter.js';
export type MockResponseMap = Record<string, string>;
export declare class MockLlmAdapter implements LlmAdapter {
    private responses;
    /** Every call recorded, in order. */
    readonly calls: LlmRequest[];
    constructor(responses?: MockResponseMap);
    complete(request: LlmRequest): Promise<LlmResponse>;
}
