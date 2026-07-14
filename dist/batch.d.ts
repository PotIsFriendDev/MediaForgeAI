import { type RunResult } from './exec/index.js';
export type BatchItem = {
    input: string;
    output: string;
};
export type BatchFileResult = {
    file: string;
    success: boolean;
    durationMs?: number;
    error?: string;
};
export type BatchOptions = {
    preset: string;
    params?: Record<string, number | string | boolean>;
    dryRun?: boolean;
    encoderArgs?: string[];
    onProgress?: (file: string, result: RunResult) => void;
};
export declare function runBatchPreset(items: BatchItem[], opts: BatchOptions): Promise<BatchFileResult[]>;
