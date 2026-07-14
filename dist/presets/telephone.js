export const telephone = {
    name: 'telephone',
    description: 'Telephone voice effect. Bandpass 300-3400 Hz with mild gain boost for tinny handset sound.',
    domain: 'audio',
    params: [
        { key: 'low_hz', description: 'Low cutoff frequency (Hz)',
            schema: { flag: 'low_hz', min: 100, max: 1000, integer: true }, defaultValue: 300 },
        { key: 'high_hz', description: 'High cutoff frequency (Hz)',
            schema: { flag: 'high_hz', min: 2000, max: 8000, integer: true }, defaultValue: 3400 },
        { key: 'volume_gain', description: 'Output gain boost (dB)',
            schema: { flag: 'volume_gain', min: 0, max: 20 }, defaultValue: 2 },
    ],
    paramSchemas() {
        return {
            'highpass.f': { flag: 'f', min: 20, max: 1000, integer: true },
            'lowpass.f': { flag: 'f', min: 20, max: 8000, integer: true },
            // volume value includes "dB" suffix; validated as user-facing volume_gain param.
        };
    },
    build(input, params) {
        const lowHz = params['low_hz'];
        const highHz = params['high_hz'];
        const volGain = params['volume_gain'];
        const n1 = {
            name: 'highpass',
            inputs: [input],
            outputs: ['mid1'],
            params: { f: lowHz },
        };
        const n2 = {
            name: 'lowpass',
            inputs: ['n0__mid1'],
            outputs: ['mid2'],
            params: { f: highHz },
        };
        const n3 = {
            name: 'volume',
            inputs: ['n1__mid2'],
            outputs: ['out'],
            params: { volume: `${volGain}dB` },
        };
        return {
            nodes: [n1, n2, n3],
            outputPad: { ref: 'n2__out', stream: 'audio', label: 'out' },
        };
    },
};
//# sourceMappingURL=telephone.js.map