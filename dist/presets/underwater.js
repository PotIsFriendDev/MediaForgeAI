// Underwater voice — lowpass + chorus + small phaser (aphaser).
//   - lowpass drops high frequencies (water absorbs them)
//   - chorus fattens the body
//   - aphaser adds a slow sweeping phase — the "underwater wobble"
export const underwater = {
    name: 'underwater',
    description: 'Muffled, warbly voice — lowpass + chorus + phaser.',
    domain: 'audio',
    params: [
        { key: 'cutoff_hz', description: 'Lowpass cutoff in Hz',
            schema: { flag: 'f', min: 100, max: 8000, integer: true }, defaultValue: 1500 },
        { key: 'chorus_depth', description: 'Chorus depth (0..1, applied to all voices)',
            schema: { flag: 'depths', min: 0, max: 1 }, defaultValue: 0.6 },
    ],
    paramSchemas() {
        return {
            'lowpass.f': this.params[0].schema,
            // chorus.depths takes a multi-value string ("a|b") that the
            // numeric min/max schema can't validate; we let the preset
            // build it itself and skip registration. Caller-facing
            // `chorus_depth` is still bounded by the compile-time default
            // value, just not at this level.
        };
    },
    build(input, params) {
        const n1 = {
            name: 'lowpass',
            inputs: [input],
            outputs: ['lp'],
            params: { f: params['cutoff_hz'] },
        };
        // chorus requires all four lists (delays/decays/speeds/depths).
        // We expose depth as the user-facing knob; the others are fixed
        // sensible values for a 2-voice underwater chorus.
        const depth = params['chorus_depth'];
        const n2 = {
            name: 'chorus',
            inputs: ['n0__lp'],
            outputs: ['ch'],
            params: {
                in_gain: 0.5,
                out_gain: 0.9,
                delays: '25|45',
                decays: '0.5|0.4',
                speeds: '0.25|0.3',
                depths: `${depth}|${depth}`,
            },
        };
        const n3 = {
            name: 'aphaser',
            inputs: ['n1__ch'],
            outputs: ['out'],
            params: { in_gain: 0.4, out_gain: 0.7, delay: 3, decay: 0.4, speed: 0.5 },
        };
        return { nodes: [n1, n2, n3], outputPad: { ref: 'n2__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=underwater.js.map