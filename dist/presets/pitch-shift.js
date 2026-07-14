export const pitchShift = {
    name: 'pitch_shift',
    description: 'Pitch shift without tempo change. Uses asetrate+aresample+atempo chain for universal compatibility.',
    domain: 'audio',
    params: [
        { key: 'semitones', description: 'Pitch shift in semitones (-12..+12, 0 = no change)',
            schema: { flag: 'semitones', min: -12, max: 12, integer: true }, defaultValue: 0 },
    ],
    paramSchemas() {
        return {
            'asetrate.sample_rate': { flag: 'sample_rate', min: 8000, max: 192000, integer: true },
            'atempo.tempo': { flag: 'tempo', min: 0.5, max: 2 },
        };
    },
    build(input, params) {
        const semitones = params['semitones'];
        const ratio = Math.pow(2, semitones / 12);
        const originalRate = 44100;
        const shiftedRate = Math.round(originalRate * ratio);
        const n1 = {
            name: 'asetrate',
            inputs: [input],
            outputs: ['mid1'],
            params: { sample_rate: shiftedRate },
        };
        const n2 = {
            name: 'aresample',
            inputs: ['n0__mid1'],
            outputs: ['mid2'],
            params: { sample_rate: originalRate },
        };
        const n3 = {
            name: 'atempo',
            inputs: ['n1__mid2'],
            outputs: ['out'],
            params: { tempo: Number((1 / ratio).toFixed(4)) },
        };
        return {
            nodes: [n1, n2, n3],
            outputPad: { ref: 'n2__out', stream: 'audio', label: 'out' },
        };
    },
};
//# sourceMappingURL=pitch-shift.js.map