import { type CompiledFilter } from '../../filters/index.js';
export type TaskStatus = 'pending' | 'running' | 'done' | 'failed' | 'timeout' | 'cancelled';
export type ApplyPresetTask = {
    id: string;
    status: TaskStatus;
    inputPath: string;
    outputPath: string;
    progress: number;
    error?: string;
    durationMs?: number;
    createdAt: number;
    completedAt?: number;
};
export declare class TaskQueue {
    private pending;
    private running;
    private queue;
    private ffmpegPath;
    constructor();
    createTask(inputPath: string, outputPath: string, filter: CompiledFilter, onProgress?: (pct: number) => void): ApplyPresetTask;
    getTask(id: string): ApplyPresetTask | undefined;
    cancelTask(id: string): boolean;
    private processQueue;
}
