export const reverb = {
    name: 'reverb',
    description: 'Room reverb via multi-tap aecho. Short delays create diffuse space rather than discrete echo.',
    domain: 'audio',
    params: [
        { key: 'room_size', description: 'Perceived room size (0..1)',
            schema: { flag: 'room_size', min: 0, max: 1 }, defaultValue: 0.5 },
        { key: 'decay', description: 'Reverb decay (0..1)',
            schema: { flag: 'decay', min: 0, max: 1 }, defaultValue: 0.5 },
        { key: 'wet', description: 'Wet/dry mix (0..1)',
            schema: { flag: 'wet', min: 0, max: 1 }, defaultValue: 0.3 },
    ],
    paramSchemas() {
        return {
            'aecho.in_gain': { flag: 'in_gain', min: 0, max: 1 },
            'aecho.out_gain': { flag: 'out_gain', min: 0, max: 1 },
            // delays and decays are compound strings computed internally; no schema.
        };
    },
    build(input, params) {
        const roomSize = params['room_size'];
        const decay = params['decay'];
        const wet = params['wet'];
        const d1 = 20 + roomSize * 30;
        const d2 = 40 + roomSize * 60;
        const d3 = 60 + roomSize * 100;
        const delays = `${d1.toFixed(0)}|${d2.toFixed(0)}|${d3.toFixed(0)}`;
        const c1 = decay * 0.5;
        const c2 = decay * 0.3;
        const c3 = decay * 0.15;
        const decays = `${c1.toFixed(2)}|${c2.toFixed(2)}|${c3.toFixed(2)}`;
        const inGain = 1 - wet;
        const outGain = 0.5 + wet * 0.5;
        const node = {
            name: 'aecho',
            inputs: [input],
            outputs: ['out'],
            params: {
                in_gain: Number(inGain.toFixed(2)),
                out_gain: Number(outGain.toFixed(2)),
                delays,
                decays,
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=reverb.js.map