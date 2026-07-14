export function createTrace() {
    return { entries: [] };
}
export function addTraceEntry(trace, entry) {
    trace.entries.push({ ...entry, timestamp: Date.now() });
}
export function formatTrace(trace) {
    return trace.entries.map(e => {
        const prefix = `[step ${e.step}] ${e.type}:`;
        return `${prefix}\n${e.content}\n`;
    }).join('\n---\n');
}
//# sourceMappingURL=trace.js.map