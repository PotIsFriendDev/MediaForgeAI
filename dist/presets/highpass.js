export const highpass = {
    name: 'highpass',
    description: 'High-pass filter. Removes low-frequency rumble/hum. Default 80 Hz.',
    domain: 'audio',
    params: [
        { key: 'frequency', description: 'Cutoff frequency (Hz)',
            schema: { flag: 'f', min: 20, max: 500, integer: true }, defaultValue: 80 },
    ],
    paramSchemas() {
        return { 'highpass.f': this.params[0].schema };
    },
    build(input, params) {
        const node = {
            name: 'highpass',
            inputs: [input],
            outputs: ['out'],
            params: { f: params['frequency'] },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=highpass.js.map