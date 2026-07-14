import { LlmAdapter } from './adapter.js';
import { Intent, parseIntent } from './schema.js';
export type RetryAttempt = {
    attempt: number;
    intent: Intent;
    stderr: string;
    /** Whether this attempt succeeded. */
    succeeded: boolean;
    /** Failure reason if not succeeded. */
    failure?: string;
    /** Wall-clock duration. */
    durationMs: number;
};
export type RetryOptions = {
    /** Max retries after the first attempt. Default 2 (so 3 total tries). */
    maxRetries?: number;
    /** Path to a JSONL log of attempts (for few-shot mining). */
    logPath?: string;
    /** Abort to cancel. */
    signal?: AbortSignal;
    /** Per-attempt timeout. */
    attemptTimeoutMs?: number;
};
export type AttemptExecutor = (intent: Intent) => Promise<{
    stderr: string;
}>;
declare const REPAIR_TOOL: {
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
};
export declare class RetryService {
    private readonly llm;
    private readonly presetList;
    constructor(llm: LlmAdapter, presetList: string);
    /**
     * Run `executor(intent)` until it succeeds or `maxRetries` is exhausted.
     * The executor should throw ExecError on ffmpeg failure.
     */
    run(initial: Intent, executor: AttemptExecutor, options?: RetryOptions): Promise<{
        intent: Intent;
        attempts: RetryAttempt[];
    }>;
    private askForFix;
    private appendLog;
}
export { parseIntent, REPAIR_TOOL };
