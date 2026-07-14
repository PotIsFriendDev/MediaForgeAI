export type RealtimeCliIo = {
    stdout: (s: string) => void;
    stderr: (s: string) => void;
};
export declare function runRealtimeCli(argv: string[], io?: RealtimeCliIo): Promise<number>;
