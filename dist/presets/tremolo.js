export const tremolo = {
    name: 'tremolo',
    description: 'Tremolo effect. Oscillates the volume at a given frequency and depth.',
    domain: 'audio',
    params: [
        { key: 'frequency', description: 'Modulation frequency (Hz)',
            schema: { flag: 'f', min: 0.1, max: 20 }, defaultValue: 5 },
        { key: 'depth', description: 'Modulation depth (0..1)',
            schema: { flag: 'd', min: 0, max: 1 }, defaultValue: 0.5 },
    ],
    paramSchemas() {
        return {
            'tremolo.f': this.params[0].schema,
            'tremolo.d': this.params[1].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'tremolo',
            inputs: [input],
            outputs: ['out'],
            params: {
                f: params['frequency'],
                d: params['depth'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=tremolo.js.map