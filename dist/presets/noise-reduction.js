export const noiseReduction = {
    name: 'noise_reduction',
    description: 'Adaptive noise reduction via afftdn. Reduces constant background noise.',
    domain: 'audio',
    params: [
        { key: 'nr', description: 'Noise reduction level (dB, 0-1)',
            schema: { flag: 'nr', min: 0, max: 1 }, defaultValue: 0.8 },
        { key: 'nf', description: 'Noise floor offset (dB, -80 to -20)',
            schema: { flag: 'nf', min: -80, max: -20 }, defaultValue: -50 },
    ],
    paramSchemas() {
        return {
            'afftdn.nr': this.params[0].schema,
            'afftdn.nf': this.params[1].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'afftdn',
            inputs: [input],
            outputs: ['out'],
            params: {
                nr: params['nr'],
                nf: params['nf'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=noise-reduction.js.map