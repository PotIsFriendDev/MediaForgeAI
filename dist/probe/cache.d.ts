import { ProbeOptions } from './probe.js';
import { MediaInfo } from './types.js';
type Entry = {
    info: MediaInfo;
    inFlight?: Promise<MediaInfo>;
};
export type CachedProbeOptions = ProbeOptions & {
    /** If true, refresh even if cached. */
    bypass?: boolean;
};
export declare function probeMediaCached(inputPath: string, options?: CachedProbeOptions): Promise<MediaInfo>;
export declare function clearProbeCache(): void;
export declare function _cacheForTest(): Map<string, Entry>;
export {};
