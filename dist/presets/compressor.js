export const compressor = {
    name: 'compressor',
    description: 'Dynamic range compressor. Levels loud peaks for consistent volume.',
    domain: 'audio',
    params: [
        { key: 'threshold', description: 'Threshold (linear amplitude, 0..1)',
            schema: { flag: 'threshold', min: 0.001, max: 1 }, defaultValue: 0.125 },
        { key: 'ratio', description: 'Compression ratio (1 = no compression)',
            schema: { flag: 'ratio', min: 1, max: 20 }, defaultValue: 4 },
        { key: 'attack', description: 'Attack time (ms)',
            schema: { flag: 'attack', min: 1, max: 200 }, defaultValue: 20 },
        { key: 'release', description: 'Release time (ms)',
            schema: { flag: 'release', min: 10, max: 1000 }, defaultValue: 100 },
        { key: 'makeup', description: 'Makeup gain (linear, 1 = no gain)',
            schema: { flag: 'makeup', min: 1, max: 10 }, defaultValue: 1 },
    ],
    paramSchemas() {
        return {
            'acompressor.threshold': this.params[0].schema,
            'acompressor.ratio': this.params[1].schema,
            'acompressor.attack': this.params[2].schema,
            'acompressor.release': this.params[3].schema,
            'acompressor.makeup': this.params[4].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'acompressor',
            inputs: [input],
            outputs: ['out'],
            params: {
                threshold: params['threshold'],
                ratio: params['ratio'],
                attack: params['attack'],
                release: params['release'],
                makeup: params['makeup'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=compressor.js.map