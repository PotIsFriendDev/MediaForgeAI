import { FilterGraph, FilterNode, FilterParamSchema } from '../filters/types.js';
export type PresetParam = {
    key: string;
    description: string;
    schema: FilterParamSchema;
    /** Default value if caller omits. */
    defaultValue: number | string | boolean;
};
export type PresetSpec = {
    name: string;
    description: string;
    /** "audio" or "video" — used for the LLM intent target_stream check. */
    domain: 'audio' | 'video';
    params: PresetParam[];
    /** Optional custom ffmpeg encoder args. Receives resolved params, returns
     *  encoder argument array (e.g. ['-c:v', 'gif']). If not set, domain
     *  defaults are used (-c:a pcm_s16le for audio, -c:v libx264 -pix_fmt
     *  yuv420p for video). */
    encoderArgs?: (params: Record<string, number | string | boolean>) => string[];
    /** Per-param schemas keyed as `${nodeName}.${paramKey}`. */
    paramSchemas: () => Record<string, FilterParamSchema>;
    /**
     * Build the nodes for a single application of this preset. Receives the
     * input pad label (e.g. "[0:a]"-stripped "0:a") and the resolved param
     * values. Returns a list of nodes plus the label of the final output pad
     * (the last node's output, by convention "out").
     */
    build: (input: string, params: Record<string, number | string | boolean>) => {
        nodes: FilterNode[];
        outputPad: {
            ref: string;
            stream: 'audio' | 'video';
            label?: string;
        };
    };
};
export type ApplyPresetOptions = {
    /** ffmpeg input label to feed in, e.g. "0:a" or "0:v". */
    input: string;
    /** Resolved param values keyed by preset's param key. */
    params: Record<string, number | string | boolean>;
};
export declare function applyPreset(spec: PresetSpec, opts: ApplyPresetOptions): FilterGraph;
/** Resolve encoder args from a PresetSpec. Falls back to domain defaults
 *  if the spec does not declare custom encoderArgs. */
export declare function resolveEncoderArgs(spec: PresetSpec, params?: Record<string, number | string | boolean>): string[];
/** Aggregate every preset's param schemas into a single schemas map
 *  keyed by `${nodeName}.${paramKey}` for the compiler. */
export declare function collectSchemas(specs: PresetSpec[]): Record<string, FilterParamSchema>;
