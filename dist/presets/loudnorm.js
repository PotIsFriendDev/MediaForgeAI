export const loudnorm = {
    name: 'loudnorm',
    description: 'EBU R128 loudness normalization. Matches integrated loudness to a target.',
    domain: 'audio',
    params: [
        { key: 'I', description: 'Integrated loudness target (LUFS, -70 to -5)',
            schema: { flag: 'I', min: -70, max: -5 }, defaultValue: -24 },
        { key: 'LRA', description: 'Loudness range target (LU, 1-50)',
            schema: { flag: 'LRA', min: 1, max: 50, integer: true }, defaultValue: 7 },
        { key: 'tp', description: 'True-peak limit (dBTP, -9 to 0)',
            schema: { flag: 'tp', min: -9, max: 0 }, defaultValue: -2 },
    ],
    paramSchemas() {
        return {
            'loudnorm.I': this.params[0].schema,
            'loudnorm.LRA': this.params[1].schema,
            'loudnorm.tp': this.params[2].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'loudnorm',
            inputs: [input],
            outputs: ['out'],
            params: {
                I: params['I'],
                LRA: params['LRA'],
                tp: params['tp'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'audio', label: 'out' } };
    },
};
//# sourceMappingURL=loudnorm.js.map