export const xiaohongshu = {
    name: 'xiaohongshu',
    description: 'Xiaohongshu vertical 9:16 export. Scales input to fit 9:16 portrait frame with black bars.',
    domain: 'video',
    params: [
        { key: 'width', description: 'Output width in px (height = width * 16/9)',
            schema: { flag: 'width', min: 240, max: 2160, integer: true }, defaultValue: 1080 },
        { key: 'color', description: 'Letterbox color (black, white, grey)',
            schema: { flag: 'color', enum: ['black', 'white', 'grey'] }, defaultValue: 'black' },
    ],
    paramSchemas() {
        return {
            'scale.w': { flag: 'w', min: 240, max: 2160, integer: true },
            'pad.color': { flag: 'color', enum: ['black', 'white', 'grey'] },
        };
    },
    build(input, params) {
        const width = params['width'];
        const height = Math.round(width * 16 / 9);
        const color = params['color'];
        const n1 = {
            name: 'scale',
            inputs: [input],
            outputs: ['scaled'],
            params: { w: width, h: height, force_original_aspect_ratio: 'decrease' },
        };
        const n2 = {
            name: 'pad',
            inputs: ['n0__scaled'],
            outputs: ['out'],
            params: {
                w: width,
                h: height,
                x: '(ow-iw)/2',
                y: '(oh-ih)/2',
                color,
            },
        };
        return {
            nodes: [n1, n2],
            outputPad: { ref: 'n1__out', stream: 'video', label: 'out' },
        };
    },
};
//# sourceMappingURL=xiaohongshu.js.map