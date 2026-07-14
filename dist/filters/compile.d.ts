import { FilterGraph, FilterParamSchema, CompileOptions } from './types.js';
type ParamSchemas = Record<string, FilterParamSchema>;
export type CompiledFilter = {
    /** The argument to pass to -filter_complex. */
    filterComplex: string;
    /** Final output pads (without brackets) keyed by user-provided label. */
    outputLabels: Record<string, string>;
};
export declare function compileFilterGraph(graph: FilterGraph, schemas?: ParamSchemas, options?: CompileOptions): CompiledFilter;
export {};
