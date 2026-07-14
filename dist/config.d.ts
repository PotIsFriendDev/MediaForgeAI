export type ToolPaths = {
    ffmpeg: string;
    ffprobe: string;
};
declare function which(binary: string): string | null;
declare function parseMajor(versionOutput: string): number;
declare function probeVersion(binary: string): {
    path: string;
    major: number;
};
export declare function resolveTools(): ToolPaths;
export declare function _internalForTest(): {
    which: typeof which;
    parseMajor: typeof parseMajor;
    probeVersion: typeof probeVersion;
    MIN_FFMPEG_MAJOR: number;
    MIN_FFPROBE_MAJOR: number;
};
export {};
