export type UpdateCheckResult = {
    hasUpdate: true;
    currentVersion: string;
    latestVersion: string;
} | {
    hasUpdate: false;
    currentVersion: string;
    latestVersion: string | null;
} | {
    hasUpdate: false;
    currentVersion: string;
    error: string;
    latestVersion: null;
};
declare function loadLocalVersion(): string;
declare function parseTag(tag: string): string;
declare function compareVersions(a: string, b: string): number;
export declare function checkForUpdate(): Promise<UpdateCheckResult>;
export declare function formatUpdateMessage(result: UpdateCheckResult): string;
export declare function _internals(): {
    loadLocalVersion: typeof loadLocalVersion;
    compareVersions: typeof compareVersions;
    parseTag: typeof parseTag;
};
export {};
