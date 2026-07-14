import { LlmAdapter, LlmRequest, LlmResponse } from './adapter.js';
type Tool = {
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
};
export declare class AnthropicAdapter implements LlmAdapter {
    private readonly client;
    private readonly model;
    private readonly maxTokens;
    constructor(client: {
        messages: {
            create: (args: {
                model: string;
                max_tokens: number;
                system: string;
                tools: Tool[];
                tool_choice: {
                    type: 'tool';
                    name: string;
                };
                messages: Array<{
                    role: 'user';
                    content: string;
                }>;
            }) => Promise<{
                content: Array<{
                    type: 'text';
                    text: string;
                } | {
                    type: 'tool_use';
                    name: string;
                    input: unknown;
                }>;
                usage?: {
                    input_tokens: number;
                    output_tokens: number;
                };
            }>;
        };
    }, model?: string, maxTokens?: number);
    complete(request: LlmRequest): Promise<LlmResponse>;
}
export {};
