// Logo/watermark removal — `delogo` filter. Caller specifies a rect region
// to blur/interpolate away. We default to a soft interpolation; for harder
// removal the caller can chain a `boxblur` after delogo.
export const delogo = {
    name: 'delogo',
    description: 'Hide a rectangular region (e.g. a logo) by interpolation.',
    domain: 'video',
    params: [
        { key: 'x', description: 'Region x (px)',
            schema: { flag: 'x', min: 0, max: 16384, integer: true }, defaultValue: 10 },
        { key: 'y', description: 'Region y (px)',
            schema: { flag: 'y', min: 0, max: 16384, integer: true }, defaultValue: 10 },
        { key: 'w', description: 'Region width (px)',
            schema: { flag: 'w', min: 1, max: 16384, integer: true }, defaultValue: 100 },
        { key: 'h', description: 'Region height (px)',
            schema: { flag: 'h', min: 1, max: 16384, integer: true }, defaultValue: 30 },
        { key: 'show', description: 'If true, show the masked region (debug)',
            schema: { flag: 'show', min: 0, max: 1, integer: true }, defaultValue: 0 },
    ],
    paramSchemas() {
        return {
            'delogo.x': this.params[0].schema,
            'delogo.y': this.params[1].schema,
            'delogo.w': this.params[2].schema,
            'delogo.h': this.params[3].schema,
            'delogo.show': this.params[4].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'delogo',
            inputs: [input],
            outputs: ['out'],
            params: {
                x: params['x'],
                y: params['y'],
                w: params['w'],
                h: params['h'],
                show: params['show'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'video', label: 'out' } };
    },
};
//# sourceMappingURL=delogo.js.map