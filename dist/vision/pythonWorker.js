import { spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const WORKERS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'workers', 'vision');
export class PythonWorkerError extends Error {
    exitCode;
    stderr;
    constructor(message, exitCode, stderr) {
        super(message);
        this.name = 'PythonWorkerError';
        this.exitCode = exitCode;
        this.stderr = stderr;
    }
}
function defaultPython() {
    return process.platform === 'win32' ? 'python' : 'python3';
}
function scriptPath(scriptName) {
    return join(WORKERS_DIR, scriptName);
}
export function checkPythonEnvironment(pythonPath) {
    const py = pythonPath ?? defaultPython();
    const issues = [];
    try {
        accessSync(WORKERS_DIR, constants.R_OK);
    }
    catch {
        issues.push(`Workers directory not found: ${WORKERS_DIR}`);
        return issues;
    }
    try {
        accessSync(scriptPath('detect.py'), constants.R_OK);
    }
    catch {
        issues.push('detect.py not found in workers/vision/');
    }
    try {
        accessSync(scriptPath('style.py'), constants.R_OK);
    }
    catch {
        issues.push('style.py not found in workers/vision/');
    }
    try {
        accessSync(scriptPath('ocr.py'), constants.R_OK);
    }
    catch {
        issues.push('ocr.py not found in workers/vision/');
    }
    return issues;
}
export async function runVisionWorker(scriptName, args, opts) {
    const py = opts?.pythonPath ?? defaultPython();
    const script = scriptPath(scriptName);
    const timeoutMs = opts?.timeoutMs ?? 120_000;
    const allArgs = [script, ...args];
    return new Promise((resolve, reject) => {
        const child = spawn(py, allArgs, {
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        let killed = false;
        const start = Date.now();
        const onAbort = () => {
            if (killed)
                return;
            killed = true;
            try {
                child.kill('SIGKILL');
            }
            catch { /* ignore */ }
        };
        if (opts?.signal)
            opts.signal.addEventListener('abort', onAbort, { once: true });
        const timeout = setTimeout(() => {
            if (killed)
                return;
            killed = true;
            try {
                child.kill('SIGKILL');
            }
            catch { /* ignore */ }
        }, timeoutMs);
        child.stdout?.on('data', (chunk) => { stdout += chunk.toString('utf8'); });
        child.stderr?.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
        child.on('error', (err) => {
            clearTimeout(timeout);
            if (opts?.signal)
                opts.signal.removeEventListener('abort', onAbort);
            reject(new PythonWorkerError(`Python spawn failed: ${err.message}`, null, stderr));
        });
        child.on('close', (code) => {
            clearTimeout(timeout);
            if (opts?.signal)
                opts.signal.removeEventListener('abort', onAbort);
            const durationMs = Date.now() - start;
            if (killed) {
                reject(new PythonWorkerError(`Python worker killed (timeout/abort)`, code, stderr));
                return;
            }
            if (code !== 0) {
                const summary = stderr.split('\n').filter(Boolean).slice(-5).join('\n');
                reject(new PythonWorkerError(`Python worker exited with code ${code}. Last stderr:\n${summary}`, code, stderr));
                return;
            }
            // Try JSON parse
            let parsed;
            try {
                parsed = JSON.parse(stdout);
            }
            catch {
                const preview = stdout.slice(0, 500);
                reject(new PythonWorkerError(`Python worker produced non-JSON output. First 500 chars:\n${preview}`, code, stderr));
                return;
            }
            resolve({ data: parsed, stderr, durationMs });
        });
    });
}
//# sourceMappingURL=pythonWorker.js.map