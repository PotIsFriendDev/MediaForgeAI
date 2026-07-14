import { randomUUID } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
const MAX_CONCURRENT = 2;
const TASK_TIMEOUT_MS = 5 * 60 * 1000;
function resolveFfmpeg() {
    const envPath = process.env.FFMPEG_PATH;
    if (envPath)
        return envPath;
    try {
        const out = execFileSync('where', ['ffmpeg'], { stdio: ['ignore', 'pipe', 'ignore'] });
        const first = out.toString().split(/\r?\n/).map(s => s.trim()).find(Boolean);
        if (first)
            return first;
    }
    catch { /* ignore */ }
    return 'ffmpeg';
}
export class TaskQueue {
    pending = new Map();
    running = 0;
    queue = [];
    ffmpegPath;
    constructor() {
        this.ffmpegPath = resolveFfmpeg();
    }
    createTask(inputPath, outputPath, filter, onProgress) {
        const id = randomUUID();
        const task = {
            id, status: 'pending', inputPath, outputPath,
            progress: 0, createdAt: Date.now(),
        };
        const abort = new AbortController();
        const outputLabel = filter.outputLabels['out'] ?? Object.values(filter.outputLabels)[0];
        const args = ['-y', '-i', inputPath, '-filter_complex', filter.filterComplex, '-map', `[${outputLabel}]`, outputPath];
        const exec = async () => {
            task.status = 'running';
            const startMs = Date.now();
            let stderr = '';
            let timeout = null;
            try {
                const child = spawn(this.ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
                const onAbort = () => { try {
                    child.kill('SIGKILL');
                }
                catch { /* ignore */ } };
                abort.signal.addEventListener('abort', onAbort, { once: true });
                timeout = setTimeout(() => {
                    try {
                        child.kill('SIGKILL');
                    }
                    catch { /* ignore */ }
                }, TASK_TIMEOUT_MS);
                let inputDurationSec = 0;
                const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
                if (durMatch) {
                    inputDurationSec = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
                }
                child.stderr.on('data', (chunk) => {
                    const s = chunk.toString('utf8');
                    stderr += s;
                    const tm = s.match(/time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
                    if (tm && inputDurationSec > 0) {
                        const sec = Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3]);
                        task.progress = Math.min(99, Math.round((sec / inputDurationSec) * 100));
                        onProgress?.(task.progress);
                    }
                });
                const code = await new Promise((resolve, reject) => {
                    let resolved = false;
                    child.on('close', (c) => { if (!resolved) {
                        resolved = true;
                        resolve(c);
                    } });
                    child.on('error', (err) => { if (!resolved) {
                        resolved = true;
                        stderr += err.message;
                        resolve(null);
                    } });
                });
                if (timeout)
                    clearTimeout(timeout);
                abort.signal.removeEventListener('abort', onAbort);
                const stderrTail = stderr.slice(-1500);
                if (code === 0) {
                    task.status = 'done';
                    task.progress = 100;
                }
                else if (code === null) {
                    task.status = 'failed';
                    task.error = stderrTail;
                }
                else {
                    task.status = 'failed';
                    task.error = `${stderrTail}\n(exit code ${code})`;
                }
            }
            catch (e) {
                if (e instanceof Error && e.name === 'AbortError') {
                    task.status = 'cancelled';
                    task.error = 'Task was cancelled';
                }
                else {
                    task.status = 'failed';
                    task.error = e.message;
                }
            }
            finally {
                task.durationMs = Date.now() - startMs;
                task.completedAt = Date.now();
                this.running--;
                this.processQueue();
            }
        };
        const pendingTask = { task, exec, abort };
        this.pending.set(id, pendingTask);
        this.queue.push(id);
        this.processQueue();
        return task;
    }
    getTask(id) {
        return this.pending.get(id)?.task;
    }
    cancelTask(id) {
        const pt = this.pending.get(id);
        if (!pt || pt.task.status !== 'pending' && pt.task.status !== 'running')
            return false;
        pt.abort?.abort();
        pt.task.status = 'cancelled';
        return true;
    }
    processQueue() {
        while (this.running < MAX_CONCURRENT && this.queue.length > 0) {
            const nextId = this.queue.shift();
            const pt = this.pending.get(nextId);
            if (!pt || pt.task.status !== 'pending')
                continue;
            this.running++;
            pt.exec().catch(() => { });
        }
    }
}
//# sourceMappingURL=task-queue.js.map