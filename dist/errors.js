// Typed error hierarchy. Each layer throws its own kind so callers can react.
// Critically: never swallow ffmpeg stderr — the LLM recovery loop (Phase 5) needs it.
export class ToolchainError extends Error {
    code;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = this.constructor.name;
        this.code = code;
        this.details = details;
    }
}
export class ToolNotFoundError extends ToolchainError {
    constructor(binary) {
        super('TOOL_NOT_FOUND', `${binary} not found or too old.`);
    }
}
export class ProbeError extends ToolchainError {
    constructor(file, cause) {
        super('PROBE_FAILED', `ffprobe failed for ${file}: ${String(cause)}`, cause);
    }
}
export class FilterCompileError extends ToolchainError {
    constructor(reason, context) {
        super('FILTER_COMPILE_FAILED', reason, context);
    }
}
export class IntentValidationError extends ToolchainError {
    constructor(reason, raw) {
        super('INTENT_INVALID', reason, raw);
    }
}
export class ExecError extends ToolchainError {
    constructor(reason, stderr, exitCode) {
        super('EXEC_FAILED', reason, { stderr, exitCode });
    }
}
//# sourceMappingURL=errors.js.map