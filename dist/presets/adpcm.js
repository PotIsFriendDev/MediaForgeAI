// ADPCM-ish — resample to a low rate and quantise to a small bit depth,
// emulating the muddy crunch of an early 90s voice recorder chip.
export const adpcm = {
    name: 'adpcm',
    description: 'Low-rate + 4-bit-ish quantisation. Vintage voice-recorder feel.',
    domain: 'audio',
    params: [
        { key: 'rate', description: 'Target sample rate (Hz)',
            schema: { flag: 'sample_rate', min: 4000, max: 32000, integer: true },
            defaultValue: 8000 },
        { key: 'bits', description: 'Bit depth (4 or 8)',
            schema: { flag: 'sample_fmts', enum: ['u8', 's16'] },
            // ffmpeg does not have u4 in stock aformat; 8-bit is the closest
            // stock quantisation. We expose "8" / "16" via enum; "4" is documented
            // as best-effort — it will fall back to 8-bit.
            defaultValue: 'u8' },
    ],
    paramSchemas() {
        return {
            'aresample.sample_rate': this.params[0].schema,
            'aformat.sample_fmts': this.params[1].schema,
        };
    },
    build(input, params) {
        const rate = params['rate'];
        const fmts = params['bits'];
        const n1 = {
            name: 'aresample',
            inputs: [input],
            outputs: ['mid'],
            params: { sample_rate: rate },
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
//# sourceMappingURL=adpcm.js.map