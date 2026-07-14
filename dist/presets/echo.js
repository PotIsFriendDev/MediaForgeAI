// aecho — single-stage echo with optional stereo separation.
export const echo = {
    name: 'echo',
    description: 'Audio echo (aecho). delay_ms / decay are the user-facing knobs.',
    domain: 'audio',
    params: [
        { key: 'in_gain', description: 'Input gain (linear, 0..1)',
            schema: { flag: 'in_gain', min: 0, max: 1 }, defaultValue: 0.6 },
        { key: 'out_gain', description: 'Output gain (linear, 0..1)',
            schema: { flag: 'out_gain', min: 0, max: 1 }, defaultValue: 0.9 },
        { key: 'delays_ms', description: 'Comma-separated delay taps in ms',
            schema: { flag: 'delays', min: 1, max: 5000 }, defaultValue: 300 },
        { key: 'decays', description: 'Comma-separated decay per tap (0..1)',
            schema: { flag: 'decays', min: 0, max: 1 }, defaultValue: 0.4 },
    ],
    paramSchemas() {
        return { 'aecho.in_gain': this.params[0].schema,
            'aecho.out_gain': this.params[1].schema,
            'aecho.delays': this.params[2].schema,
            'aecho.decays': this.params[3].schema };
    },
    build(input, params) {
        const node = {
            name: 'aecho',
            inputs: [input],
            outputs: ['out'],
            params: {
                in_gain: params['in_gain'],
                out_gain: params['out_gain'],
                delays: String(params['delays_ms']),
                decays: String(params['decays']),
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=echo.js.map