import { AgentTool } from './tool.js';
import { type AgentTrace } from './trace.js';
export type AgentOptions = {
    /** Anthropic API key. Falls back to ANTHROPIC_API_KEY env. */
    apiKey?: string;
    /** Model name (default: claude-sonnet-4-6). */
    model?: string;
    /** Maximum number of tool calls before stopping (default: 15). */
    maxToolCalls?: number;
    /** Base URL for the API (default: https://api.anthropic.com/v1). */
    baseURL?: string;
};
export type AgentResult = {
    /** The final text response from the LLM. */
    text: string;
    /** Execution trace for replay. */
    trace: AgentTrace;
    /** Number of tool calls made. */
    toolCallCount: number;
};
export declare function runAgent(userPrompt: string, tools: AgentTool[], opts?: AgentOptions): Promise<AgentResult>;
