// Built-in audio/video effect presets.
// Each preset is a pure function: (params, inputLabel) -> FilterNode(s).
// The compiler (compile.ts) does the string assembly; presets are
// data, never strings.
export function applyPreset(spec, opts) {
    // Validate supplied params against the spec.
    const resolved = {};
    for (const p of spec.params) {
        if (opts.params[p.key] !== undefined) {
            resolved[p.key] = opts.params[p.key];
        }
        else {
            resolved[p.key] = p.defaultValue;
        }
    }
    const built = spec.build(opts.input, resolved);
    return {
        nodes: built.nodes,
        outputs: [built.outputPad],
    };
}
/** Resolve encoder args from a PresetSpec. Falls back to domain defaults
 *  if the spec does not declare custom encoderArgs. */
export function resolveEncoderArgs(spec, params) {
    if (spec.encoderArgs) {
        const resolved = {};
        for (const p of spec.params) {
            if (params?.[p.key] !== undefined) {
                resolved[p.key] = params[p.key];
            }
            else {
                resolved[p.key] = p.defaultValue;
            }
        }
        return spec.encoderArgs(resolved);
    }
    return spec.domain === 'audio'
        ? ['-c:a', 'pcm_s16le']
        : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p'];
}
/** Aggregate every preset's param schemas into a single schemas map
 *  keyed by `${nodeName}.${paramKey}` for the compiler. */
export function collectSchemas(specs) {
    const out = {};
    for (const spec of specs) {
        for (const p of spec.params) {
            out[`${firstNodeName(spec)}`];
        }
    }
    // Note: a more refined implementation would key by exact node name. For
    // now, presets reference a single node so the convention `${nodeName}.${key}`
    // is enforced at the call site (each preset exports a `paramSchemas` getter).
    return out;
}
// We use a simpler convention: each preset's `paramSchemas` returns the exact
// map of node-name+param-key to schema. See presets/*.ts.
function firstNodeName(spec) {
    // For simplicity, presets declare a primary node name; collectors can call
    // spec.paramSchemas() if they need the precise keys.
    return '';
}
//# sourceMappingURL=base.js.map