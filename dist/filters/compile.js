// Filter graph compiler.
//
// Converts a FilterGraph into an ffmpeg -filter_complex argument plus a
// mapping of output pads to the labels the compiler emitted. The LLM layer
// (Phase 4) only ever emits a FilterGraph; this file owns the string assembly.
//
// Label convention:
//   - ffmpeg input labels are referenced as "[0:a]", "[0:v]" etc.
//   - We emit intermediate pads as "[n{nodeId}__{outputName}]" — the "n" prefix
//     avoids any collision with the reserved "[0..N]" / "[i]" forms.
//   - For -map we expose the final label without brackets, e.g. "n2__out".
import { FilterCompileError } from '../errors.js';
import { padLabel } from './types.js';
function escapeValueForFFmpeg(v) {
    if (typeof v === 'boolean')
        return v ? '1' : '0';
    if (typeof v === 'number') {
        if (!Number.isFinite(v)) {
            throw new FilterCompileError(`non-finite number value: ${v}`);
        }
        return String(v);
    }
    // String: no quoting needed because every string value we emit is a number
    // or an ffmpeg identifier (filter arg, codec name, etc.) — caller responsible
    // for not putting shell metas in here.
    return v;
}
function validateAndFormat(nodeName, paramKey, value, schema) {
    if (schema.enum) {
        if (typeof value !== 'string' || !schema.enum.includes(value)) {
            throw new FilterCompileError(`${nodeName}: param "${paramKey}" must be one of ${JSON.stringify(schema.enum)} (got ${JSON.stringify(value)})`);
        }
    }
    if (schema.min !== undefined || schema.max !== undefined) {
        const n = typeof value === 'number' ? value : Number(value);
        if (!Number.isFinite(n)) {
            throw new FilterCompileError(`${nodeName}: param "${paramKey}" must be numeric (got ${JSON.stringify(value)})`);
        }
        if (schema.min !== undefined && n < schema.min) {
            throw new FilterCompileError(`${nodeName}: param "${paramKey}" = ${n} below min ${schema.min}`);
        }
        if (schema.max !== undefined && n > schema.max) {
            throw new FilterCompileError(`${nodeName}: param "${paramKey}" = ${n} above max ${schema.max}`);
        }
        if (schema.integer && !Number.isInteger(n)) {
            throw new FilterCompileError(`${nodeName}: param "${paramKey}" must be integer (got ${n})`);
        }
    }
    return escapeValueForFFmpeg(value);
}
export function compileFilterGraph(graph, schemas = {}) {
    const emitted = new Set();
    const outputLabels = {};
    const segments = [];
    graph.nodes.forEach((node, idx) => {
        const nodeId = `n${idx}`;
        segments.push(serializeNode(node, nodeId, schemas));
        for (const outName of node.outputs) {
            const full = padLabel(nodeId, outName);
            emitted.add(full);
        }
    });
    // Bind output pads.
    for (const out of graph.outputs) {
        if (!emitted.has(out.ref)) {
            throw new FilterCompileError(`output ref "${out.ref}" is not produced by any node. Available: ${[...emitted].join(', ')}`);
        }
        const key = out.label ?? out.ref;
        if (outputLabels[key]) {
            throw new FilterCompileError(`duplicate output label "${key}"`);
        }
        outputLabels[key] = out.ref;
    }
    if (Object.keys(outputLabels).length === 0) {
        throw new FilterCompileError('graph has no output pads bound');
    }
    return {
        filterComplex: segments.join(';'),
        outputLabels,
    };
}
function serializeNode(node, nodeId, schemas) {
    if (node.outputs.length === 0) {
        throw new FilterCompileError(`node ${node.name} (${nodeId}) has no output pads declared`);
    }
    // Build input half: "[0:a][n0__out]nodename=...;..."
    const inputs = node.inputs.map(p => (p ? `[${p}]` : '')).join('');
    // Build arg list. The schemas map is keyed by `${nodeName}.${paramKey}`.
    const head = node.name;
    const positional = [];
    const flagParts = [];
    for (const [k, v] of Object.entries(node.params)) {
        const schemaKey = `${node.name}.${k}`;
        const schema = schemas[schemaKey];
        if (!schema) {
            // No schema registered — emit as a bare key=value. Internal presets
            // are validated by their own unit tests; this branch is the escape
            // hatch for cases that bypass the LLM path.
            flagParts.push(`${k}=${escapeValueForFFmpeg(v)}`);
            continue;
        }
        const formatted = validateAndFormat(node.name, k, v, schema);
        if (schema.flag === '') {
            positional.push(formatted);
        }
        else {
            flagParts.push(`${schema.flag}=${formatted}`);
        }
    }
    // ffmpeg filter syntax: name=arg1=arg2:flag1=val1:flag2=val2
    // Positional args (e.g. asplit's stream count) come first, joined by '='.
    // Flag args are joined by ':'. We merge with ':' between positional and flag groups.
    const positionalStr = positional.join('=');
    const filterExpr = flagParts.length > 0
        ? (positionalStr ? `${head}=${positionalStr}:${flagParts.join(':')}` : `${head}=${flagParts.join(':')}`)
        : (positionalStr ? `${head}=${positionalStr}` : head);
    const outputs = node.outputs.map(o => `[${padLabel(nodeId, o)}]`).join('');
    return `${inputs}${filterExpr}${outputs}`;
}
//# sourceMappingURL=compile.js.map