import { MediaInfo } from './types.js';
export type ProbeOptions = {
    /** Override the ffprobe binary (for tests). */
    ffprobePath?: string;
    /** If true, skip the disk cache. */
    noCache?: boolean;
};
export declare function probeMedia(inputPath: string, options?: ProbeOptions): Promise<MediaInfo>;
