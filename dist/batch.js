import { applyPreset, getPresetByName } from './presets/index.js';
import { compileFilterGraph } from './filters/index.js';
import { runFfmpeg } from './exec/index.js';
export async function runBatchPreset(items, opts) {
    const spec = getPresetByName(opts.preset);
    if (!spec) {
        throw new Error(`Unknown preset: ${opts.preset}`);
    }
    const results = [];
    for (const item of items) {
        try {
            const graph = applyPreset(spec, {
                input: spec.domain === 'audio' ? '0:a' : '0:v',
                params: opts.params ?? {},
            });
            const compiled = compileFilterGraph(graph, spec.paramSchemas());
            const result = await runFfmpeg({
                input: item.input,
                output: item.output,
                filter: compiled,
                encoderArgs: opts.encoderArgs ?? (spec.domain === 'audio'
                    ? ['-c:a', 'pcm_s16le']
                    : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p']),
                dryRun: opts.dryRun,
            });
            opts.onProgress?.(item.input, result);
            results.push({ file: item.input, success: result.exitCode === 0, durationMs: result.durationMs });
        }
        catch (e) {
            results.push({ file: item.input, success: false, error: e.message });
        }
    }
    return results;
}
//# sourceMappingURL=batch.js.map