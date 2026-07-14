export const equalizer = {
    name: 'equalizer',
    description: 'Single-band parametric EQ. Boosts or cuts a frequency band.',
    domain: 'audio',
    params: [
        { key: 'frequency', description: 'Center frequency (Hz)',
            schema: { flag: 'frequency', min: 20, max: 20000, integer: true }, defaultValue: 1000 },
        { key: 'width', description: 'Bandwidth (Q-factor, lower = wider)',
            schema: { flag: 'width', min: 0.1, max: 10 }, defaultValue: 1 },
        { key: 'gain', description: 'Gain (dB, negative = cut, positive = boost)',
            schema: { flag: 'gain', min: -20, max: 20 }, defaultValue: 0 },
    ],
    paramSchemas() {
        return {
            'equalizer.frequency': this.params[0].schema,
            'equalizer.width': this.params[1].schema,
            'equalizer.gain': this.params[2].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'equalizer',
            inputs: [input],
            outputs: ['out'],
            params: {
                frequency: params['frequency'],
                width_type: 'q',
                width: params['width'],
                gain: params['gain'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=equalizer.js.map