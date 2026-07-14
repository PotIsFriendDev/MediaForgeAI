import { ChildProcess } from 'node:child_process';
import { type CompiledFilter, type GpuBackend } from '../filters/index.js';
export type PipeFormat = {
    codec: string;
    sampleRate: number;
    channels: number;
};
export type RealtimeOptions = {
    filter: CompiledFilter;
    outputLabel?: string;
    inputFormat?: PipeFormat;
    outputFormat?: PipeFormat;
    inputArgs?: string[];
    outputArgs?: string[];
    ffmpegPath?: string;
    signal?: AbortSignal;
    onStderr?: (line: string) => void;
    gpu?: GpuBackend;
};
export type RealtimeHandle = {
    process: ChildProcess;
    kill: () => void;
};
export declare function createRealtimePipe(opts: RealtimeOptions): RealtimeHandle;
export type AudioDevice = {
    name: string;
    description: string;
};
export declare function listAudioDevices(ffmpegPath?: string): AudioDevice[];
export declare function buildDeviceInputArgs(deviceName: string): string[];
export declare function buildDeviceOutputArgs(): string[];
