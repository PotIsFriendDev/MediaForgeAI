export type GpuBackend = 'cuda' | 'vaapi' | 'amf' | 'qsv' | 'vulkan';
export type GpuBackendInfo = {
    available: boolean;
    encoders: string[];
    decoders: string[];
    filters: string[];
};
export type GpuInfo = {
    backends: Record<GpuBackend, GpuBackendInfo>;
    hwaccelMethods: string[];
};
export declare function detectGpu(ffmpegPath?: string): GpuInfo;
