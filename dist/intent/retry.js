// Phase 5: retry loop + few-shot example store.
//
// When ffmpeg fails (Phase 3 throws ExecError), we feed the stderr plus the
// last attempt's intent back to the LLM and ask for a corrected intent. We
// re-validate via Zod and re-compile the filter graph on every retry. The
// loop has a hard cap (default 2 retries) and an exponential-ish timeout.
//
// We also persist every (intent, stderr, outcome) tuple to a JSONL file so
// future runs can use it as few-shot examples.
import { promises as fs } from 'node:fs';
import { dirname } from 'node:path';
import { parseIntent } from './schema.js';
const RETRY_SYSTEM_PROMPT = (presetList) => `You are an audio/video effect intent *corrector*. The user previously requested a filter chain, ffmpeg ran it, and it failed. Your job is to read the failure and produce a corrected intent JSON that should succeed.

Available presets:
${presetList}

Rules:
- Output a JSON object matching the emit_intent tool schema.
- The fix may be: (a) lower an out-of-range numeric param, (b) drop a param the filter doesn't accept, (c) swap to a different preset that produces a similar effect, (d) drop an effect that's impossible in this context.
- Do NOT add new effects — only correct the existing list.
- Do NOT change targetStream from what it was unless the new effects demand it.
- Never include ffmpeg flags, shell commands, or raw filter strings.`;
const REPAIR_TOOL = {
    name: 'emit_corrected_intent',
    description: 'Emit a corrected intent JSON after a failed ffmpeg run.',
    input_schema: {}, // populated lazily
};
export class RetryService {
    llm;
    presetList;
    constructor(llm, presetList) {
        this.llm = llm;
        this.presetList = presetList;
    }
    /**
     * Run `executor(intent)` until it succeeds or `maxRetries` is exhausted.
     * The executor should throw ExecError on ffmpeg failure.
     */
    async run(initial, executor, options = {}) {
        const maxRetries = options.maxRetries ?? 2;
        const logPath = options.logPath;
        const attempts = [];
        let current = initial;
        for (let i = 0; i <= maxRetries; i++) {
            const t0 = Date.now();
            let succeeded = false;
            let failure;
            let stderr = '';
            try {
                const out = await executor(current);
                stderr = out.stderr;
                succeeded = true;
            }
            catch (e) {
                failure = e.message;
                stderr = e.details
                    ? e.details.stderr
                    : '';
            }
            const attempt = {
                attempt: i,
                intent: current,
                stderr,
                succeeded,
                failure,
                durationMs: Date.now() - t0,
            };
            attempts.push(attempt);
            if (logPath) {
                await this.appendLog(logPath, attempt).catch(() => { });
            }
            if (succeeded)
                return { intent: current, attempts };
            if (i === maxRetries)
                break;
            if (options.signal?.aborted)
                break;
            // Ask the LLM to fix the intent.
            try {
                const fixed = await this.askForFix(current, stderr);
                // The LLM call may have raced with an abort that fired after
                // we checked above. Honour the abort before consuming the result.
                if (options.signal?.aborted)
                    break;
                current = fixed;
            }
            catch {
                // If the LLM fails to fix it, stop early
                break;
            }
        }
        throw new Error(`RetryService: exhausted ${maxRetries} retries; last failure: ${attempts[attempts.length - 1]?.failure ?? 'unknown'}`);
    }
    async askForFix(intent, stderr) {
        const userPrompt = `Original intent (JSON):
${JSON.stringify(intent, null, 2)}

ffmpeg stderr (last 1500 chars):
${stderr.slice(-1500)}

Produce a corrected intent.`;
        const resp = await this.llm.complete({
            system: RETRY_SYSTEM_PROMPT(this.presetList),
            user: userPrompt,
        });
        return parseIntent(JSON.parse(resp.text));
    }
    async appendLog(path, attempt) {
        await fs.mkdir(dirname(path), { recursive: true });
        await fs.appendFile(path, JSON.stringify(attempt) + '\n', 'utf8');
    }
}
// Re-export so callers don't need to import from schema.ts separately.
export { parseIntent, REPAIR_TOOL };
//# sourceMappingURL=retry.js.map