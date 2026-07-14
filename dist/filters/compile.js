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
export function compileFilterGraph(graph, schemas = {}, options) {
    if (options?.gpu) {
        graph = wrapGpu(graph, options.gpu);
    }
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
// ── GPU wrapping ──────────────────────────────────────────────────────────
//
// When the caller requests a GPU backend we rewrite the filter graph so that
// every video input passes through a hwupload filter before reaching the
// first user-supplied node, and every video output passes through a
// hwdownload,format=nv12 pair before being exposed to -map.
//
// Source filters (nodes that consume zero video inputs and produce video
// outputs) are left untouched — generated content runs on the CPU.
const GPU_UPLOAD = {
    cuda: 'hwupload_cuda',
    vaapi: 'hwupload_vaapi',
    amf: 'hwupload',
};
const GPU_SCALE_RENAME = {
    cuda: 'scale_cuda',
    vaapi: 'scale_vaapi',
    amf: undefined,
};
function wrapGpu(graph, backend) {
    const uploadName = GPU_UPLOAD[backend];
    const scaleRename = GPU_SCALE_RENAME[backend];
    // 1. Find video input labels ("0:v", "1:v", etc.) consumed by any node.
    const videoInputLabels = new Set();
    for (const node of graph.nodes) {
        for (let j = 0; j < node.inputs.length; j++) {
            const inp = node.inputs[j];
            if (inp && /^\d+:v$/i.test(inp))
                videoInputLabels.add(inp);
        }
    }
    // 2. Build the new node array.
    //    Upload nodes go first, then the original nodes (with input rewrites).
    const newNodes = [];
    // 2a. Insert one upload node per unique video input.
    //     Store the FULL padded label so subsequent node input rewrites match
    //     what serializeNode will emit via padLabel().
    const uploadPadded = new Map(); // video input → full padded label
    let uploadIdx = 0;
    for (const vl of videoInputLabels) {
        const outName = `up_${uploadIdx}`;
        const nodeId = `n${uploadIdx}`;
        const padded = padLabel(nodeId, outName);
        uploadPadded.set(vl, padded);
        newNodes.push({
            name: uploadName,
            inputs: [vl],
            outputs: [outName],
            params: {},
        });
        uploadIdx++;
    }
    const uploadCount = videoInputLabels.size;
    // 2b. Copy user nodes, rewriting video-input refs and optionally renaming
    //     scale filters.
    const oldToNew = new Map();
    for (let i = 0; i < graph.nodes.length; i++) {
        const node = graph.nodes[i];
        const inputs = node.inputs.map(inp => (inp ? (uploadPadded.get(inp) ?? inp) : inp));
        let name = node.name;
        if (scaleRename && name === 'scale')
            name = scaleRename;
        newNodes.push({ name, inputs, outputs: [...node.outputs], params: { ...node.params } });
        oldToNew.set(i, i + uploadCount);
    }
    // 2c. Remap intermediate labels that reference shifted original node indices.
    //     Skip labels that refer to upload nodes (n*__up_*) — those are already
    //     at their correct position.
    for (const node of newNodes) {
        for (let j = 0; j < node.inputs.length; j++) {
            const inp = node.inputs[j];
            if (!inp)
                continue;
            const m = inp.match(/^n(\d+)__(.+)/);
            if (m && !m[2].startsWith('up_')) {
                const oldIdx = parseInt(m[1], 10);
                if (oldToNew.has(oldIdx)) {
                    node.inputs[j] = `n${oldToNew.get(oldIdx)}__${m[2]}`;
                }
            }
        }
    }
    // 3. Rebuild outputs, inserting download nodes after video outputs.
    let downloadCounter = 0;
    const newOutputs = [];
    for (const out of graph.outputs) {
        // Remap output ref to new indices first.
        const m = out.ref.match(/^n(\d+)__(.+)/);
        const ref = m
            ? `n${oldToNew.get(parseInt(m[1], 10)) ?? m[1]}__${m[2]}`
            : out.ref;
        if (out.stream === 'video') {
            const dlName = `down_${downloadCounter++}`;
            newNodes.push({
                name: 'hwdownload',
                inputs: [ref],
                outputs: [dlName],
                params: {},
            });
            const dlNodeId = `n${newNodes.length - 1}`;
            newOutputs.push({ ...out, ref: padLabel(dlNodeId, dlName) });
        }
        else {
            newOutputs.push({ ...out, ref });
        }
    }
    return { nodes: newNodes, outputs: newOutputs };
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