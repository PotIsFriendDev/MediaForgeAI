export type ToolExecuteResult = {
    success: boolean;
    output: string;
    data?: unknown;
};
export type AgentTool = {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    execute: (args: Record<string, unknown>) => Promise<ToolExecuteResult>;
};
export declare const probeTool: AgentTool;
export declare const applyPresetTool: AgentTool;
export declare const visionDetectTool: AgentTool;
export declare const visionStyleTool: AgentTool;
export declare const visionOcrTool: AgentTool;
export declare const highlightDetectTool: AgentTool;
export declare const allTools: AgentTool[];
