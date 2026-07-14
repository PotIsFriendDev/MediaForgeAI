// Filter graph DSL.
//
// A FilterNode is one step in an ffmpeg -filter_complex graph.
// A FilterGraph is a list of nodes that form an end-to-end graph plus the
// names of the final output pads the caller wants to consume.
//
// Design goals:
//   - Serialisable to plain data (no closures) so we can ship to a worker or
//     pretty-print for the LLM explanation layer.
//   - One input pad per node at most by default; for true multi-input filters
//     (amix, overlay) we accept an array of input labels.
//   - Parameter values are constrained at the type level so we don't accept
//     booleans for a numeric param, etc.
// Short input label emitted to ffmpeg. We use the literal "[label]" wrapping.
export function padLabel(graphNodeId, outputName) {
    return `${graphNodeId}__${outputName}`;
}
//# sourceMappingURL=types.js.map