// Lo-fi / toy IC degrade — the "old cassette / 8-bit music box" sound.
//   1. Downsample to ~22k via aresample, then asetrate to stretch the
//      pitch, then aresample back to a clean rate. (Intentionally loses
//      high frequencies.)
//   2. Quantise to 8-bit via aformat=sample_fmts=u8 (the closest stock
//      ffmpeg approximation of bitcrush — it truncates to 8-bit PCM).
export const lofiDegrade = {
    name: 'lofi_degrade',
    description: 'Downsample + 8-bit quantisation. Cassette / 8-bit toy IC sound.',
    domain: 'audio',
    params: [
        { key: 'target_rate', description: 'Sample rate after downsample (Hz)',
            schema: { flag: 'sample_rate', min: 4000, max: 48000, integer: true },
            defaultValue: 22050 },
        { key: 'bits', description: 'Bit depth target (8 or 16)',
            schema: { flag: 'sample_fmts', enum: ['u8', 's16'] },
            // sample_fmts must be a string. We expose "8" and "16" via enum for LLM friendliness.
            defaultValue: 'u8' },
    ],
    paramSchemas() {
        return {
            'aresample.sample_rate': this.params[0].schema,
            'aformat.sample_fmts': this.params[1].schema,
        };
    },
    build(input, params) {
        const targetRate = params['target_rate'];
        const fmts = params['bits'];
        const n1 = {
            name: 'aresample',
            inputs: [input],
            outputs: ['mid'],
            params: { sample_rate: targetRate },
        };
        const n2 = {
            name: 'aformat',
            inputs: ['n0__mid'],
            outputs: ['out'],
            params: { sample_fmts: fmts },
        };
        return {
            nodes: [n1, n2],
            outputPad: { ref: 'n1__out', stream: 'audio', label: 'out' },
        };
    },
};
//# sourceMappingURL=lofi.js.map