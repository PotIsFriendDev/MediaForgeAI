export type FilterParamValue = string | number | boolean;
export type FilterParamSchema = {
    /** ffmpeg flag name, e.g. "f" for -f. Use "" for positional first arg. */
    flag: string;
    /** If set, value is restricted to this set. */
    enum?: readonly string[];
    /** If set, value is parsed as a float and must be in [min, max]. */
    min?: number;
    max?: number;
    /** If true, integer values only. */
    integer?: boolean;
};
export type FilterNode = {
    /** ffmpeg filter name, e.g. "lowpass", "aecho", "amix". */
    name: string;
    /**
     * Input pad labels. Each must be either an ffmpeg input label ("0:a"),
     * a previously-emitted pad label ("a0", "a1", ...), or null for filter
     * generators that have no input (anullsrc, color, etc.).
     */
    inputs: Array<string | null>;
    /**
     * Names for the output pads of this node. The compiler produces labels of
     * the form "{nodeId}__{outputName}" so the caller can reference them
     * by short name in the next node's inputs.
     */
    outputs: string[];
    /**
     * Parameters to the filter. Map from flag name to value. Omitted flags
     * are not emitted. Values are validated against the schema at compile
     * time (FilterCompileError if violated).
     */
    params: Record<string, FilterParamValue>;
};
export type FilterGraph = {
    nodes: FilterNode[];
    /**
     * The pads the caller wants to bind to output streams. Each is
     * a node-output reference like "n2:out" plus a target stream type
     * telling the compiler whether it represents an audio or video pad.
     */
    outputs: Array<{
        ref: string;
        stream: 'audio' | 'video';
        label?: string;
    }>;
};
export declare function padLabel(graphNodeId: string, outputName: string): string;
export type GpuBackend = 'cuda' | 'vaapi' | 'amf';
export type CompileOptions = {
    gpu?: GpuBackend;
};
