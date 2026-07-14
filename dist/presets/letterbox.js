export const letterbox = {
    name: 'letterbox',
    description: 'Scale + pad to target dimensions with bars. Default 1920x1080 black bars.',
    domain: 'video',
    params: [
        { key: 'width', description: 'Target output width (px)',
            schema: { flag: 'w', min: 16, max: 8192, integer: true }, defaultValue: 1920 },
        { key: 'height', description: 'Target output height (px)',
            schema: { flag: 'h', min: 16, max: 8192, integer: true }, defaultValue: 1080 },
        { key: 'color', description: 'Bar color (name or hex)',
            schema: { flag: 'color', enum: ['black', 'white', 'gray'] }, defaultValue: 'black' },
    ],
    paramSchemas() {
        return {
            'scale.w': this.params[0].schema,
            'scale.h': this.params[1].schema,
            'pad.color': this.params[2].schema,
        };
    },
    build(input, params) {
        const w = params['width'];
        const h = params['height'];
        const color = params['color'];
        const n1 = {
            name: 'scale',
            inputs: [input],
            outputs: ['scaled'],
            params: { w, h, force_original_aspect_ratio: 'decrease' },
        };
        const n2 = {
            name: 'pad',
            inputs: ['n0__scaled'],
            outputs: ['out'],
            params: {
                w,
                h,
                x: '(ow-iw)/2',
                y: '(oh-ih)/2',
                color,
            },
        };
        return { nodes: [n1, n2], outputPad: { ref: 'n1__out', stream: 'video', label: 'out' } };
    },
};
//# sourceMappingURL=letterbox.js.map