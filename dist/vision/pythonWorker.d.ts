export type PythonWorkerOptions = {
    /** Path to the Python interpreter. Defaults to 'python3' on non-Win32, 'python' on Win32. */
    pythonPath?: string;
    /** Wall-clock timeout in ms. Defaults to 120000. */
    timeoutMs?: number;
    /** Abort signal. */
    signal?: AbortSignal;
};
export type PythonWorkerResult<T> = {
    data: T;
    stderr: string;
    durationMs: number;
};
export declare class PythonWorkerError extends Error {
    readonly exitCode: number | null;
    readonly stderr: string;
    constructor(message: string, exitCode: number | null, stderr: string);
}
export declare function checkPythonEnvironment(pythonPath?: string): string[];
export declare function runVisionWorker<T>(scriptName: string, args: string[], opts?: PythonWorkerOptions): Promise<PythonWorkerResult<T>>;
