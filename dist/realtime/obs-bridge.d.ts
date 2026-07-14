import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import type { PresetSpec } from '../presets/base.js';
import type { CompiledFilter } from '../filters/index.js';
import type { PipeFormat } from './pipe.js';
export type BridgeConfig = {
    port: number;
    host?: string;
    prefix?: string;
    inputFormat?: PipeFormat;
    outputFormat?: PipeFormat;
    ffmpegPath?: string;
};
export type ActiveFilter = {
    preset: string;
    params: Record<string, string | number | boolean>;
    compiled: CompiledFilter;
    spec: PresetSpec;
};
export declare function setActivePreset(presetName: string, params: Record<string, string | number | boolean>): ActiveFilter;
export declare function getActiveFilter(): ActiveFilter | null;
export declare function registerObsBridgeRoutes(app: FastifyInstance, cfg?: {
    prefix?: string;
    inputFormat?: PipeFormat;
    outputFormat?: PipeFormat;
    ffmpegPath?: string;
}): void;
export declare function createBridge(cfg: BridgeConfig): Promise<ReturnType<typeof Fastify>>;
