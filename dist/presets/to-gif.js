export const toGif = {
    name: 'to_gif',
    description: 'Convert video to animated GIF. Uses palettegen+paletteuse for quality color quantization.',
    domain: 'video',
    params: [
        { key: 'fps', description: 'Output frame rate',
            schema: { flag: 'fps', min: 1, max: 30, integer: true }, defaultValue: 10 },
        { key: 'width', description: 'Output width in px (height auto-scaled)',
            schema: { flag: 'width', min: 16, max: 1920, integer: true }, defaultValue: 480 },
    ],
    encoderArgs(params) {
        return ['-c:v', 'gif', '-f', 'gif'];
    },
    paramSchemas() {
        return {
            'fps.fps': { flag: 'fps', min: 1, max: 30, integer: true },
            'scale.w': { flag: 'w', min: 16, max: 1920, integer: true },
        };
    },
    build(input, params) {
        const fps = params['fps'];
        const width = params['width'];
        const n1 = {
            name: 'fps',
            inputs: [input],
            outputs: ['mid1'],
            params: { fps },
        };
        const n2 = {
            name: 'scale',
            inputs: ['n0__mid1'],
            outputs: ['mid2'],
            params: { w: width, h: -1, flags: 'lanczos' },
        };
        const n3 = {
            name: 'split',
            inputs: ['n1__mid2'],
            outputs: ['sa', 'sb'],
            params: {},
        };
        const n4 = {
            name: 'palettegen',
            inputs: ['n2__sa'],
            outputs: ['p'],
            params: { max_colors: 256 },
        };
        const n5 = {
            name: 'paletteuse',
            inputs: ['n2__sb', 'n3__p'],
            outputs: ['out'],
            params: { dither: 'bayer' },
        };
        return {
            nodes: [n1, n2, n3, n4, n5],
            outputPad: { ref: 'n4__out', stream: 'video', label: 'out' },
        };
    },
};
//# sourceMappingURL=to-gif.js.map