import { type LlmAdapter } from '../intent/index.js';
export type RunIo = {
    stdout: (chunk: string) => void;
    stderr: (chunk: string) => void;
    /** Live progress line writer — defaults to stdout (no newline). */
    progress: (chunk: string) => void;
};
export declare function run(argv: string[], io?: RunIo, llmAdapter?: LlmAdapter): Promise<number>;
