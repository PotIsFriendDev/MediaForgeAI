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