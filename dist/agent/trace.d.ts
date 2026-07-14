export type TraceEntry = {
    step: number;
    type: 'llm_thought' | 'tool_call' | 'tool_result';
    content: string;
    timestamp: number;
};
export type AgentTrace = {
    entries: TraceEntry[];
};
export declare function createTrace(): AgentTrace;
export declare function addTraceEntry(trace: AgentTrace, entry: Omit<TraceEntry, 'timestamp'>): void;
export declare function formatTrace(trace: AgentTrace): string;
