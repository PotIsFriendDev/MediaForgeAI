export declare class ToolchainError extends Error {
    readonly code: string;
    readonly details?: unknown;
    constructor(code: string, message: string, details?: unknown);
}
export declare class ToolNotFoundError extends ToolchainError {
    constructor(binary: string);
}
export declare class ProbeError extends ToolchainError {
    constructor(file: string, cause: unknown);
}
export declare class FilterCompileError extends ToolchainError {
    constructor(reason: string, context?: unknown);
}
export declare class IntentValidationError extends ToolchainError {
    constructor(reason: string, raw?: unknown);
}
export declare class ExecError extends ToolchainError {
    constructor(reason: string, stderr: string, exitCode: number | null);
}
