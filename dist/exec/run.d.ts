import { CompiledFilter } from '../filters/index.js';
export type FfmpegProgress = {
    /** Latest frame= seen, or null. */
    frame: number | null;
    /** Latest time= HH:MM:SS.ms, parsed to seconds. */
    timeSec: number | null;
    /** Latest speed= Nx, as a number. */
    speed: number | null;
    /** Current bitrate in kbps if reported, else null. */
    bitrateKbps: number | null;
    /** Raw progress line. */
    raw: string;
};
export type RunOptions = {
    input: string;
    output: string;
    filter: CompiledFilter;
    /** Which output pad of the filter to bind to the output file.
     *  Defaults to "out" — the convention every preset in this repo uses. */
    outputLabel?: string;
    /** Optional: also map a pass-through stream from the input (e.g. "0:v"
     *  to keep video untouched while filtering audio). If omitted, the output
     *  is the filter pad only. */
    passthroughStreams?: string[];
    /** Extra args to append after -map. Use for encoder selection, bitrate, etc. */
    encoderArgs?: string[];
    /** If set, overrides the ffmpeg binary. */
    ffmpegPath?: string;
    /** Abort to cancel. */
    signal?: AbortSignal;
    /** Wall-clock timeout in ms. */
    timeoutMs?: number;
    /** Progress callback — invoked for every parsed `frame=...` line. */
    onProgress?: (p: FfmpegProgress) => void;
    /** If true, don't execute; just return the command. */
    dryRun?: boolean;
};
export type RunResult = {
    exitCode: number;
    /** All stderr captured. */
    stderr: string;
    /** Time elapsed, ms. */
    durationMs: number;
    /** Final progress (most recent parsed), if any. */
    finalProgress: FfmpegProgress | null;
    /** The command that was (or would have been) run. */
    command: string[];
};
export declare function parseProgressLine(line: string): FfmpegProgress | null;
export declare function buildCommand(opts: RunOptions): string[];
/**
 * Execute an ffmpeg command derived from a CompiledFilter.
 * Returns structured result on success, throws ExecError on failure.
 */
export declare function runFfmpeg(opts: RunOptions): Promise<RunResult>;
