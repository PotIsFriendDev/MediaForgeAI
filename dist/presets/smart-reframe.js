export const smartReframe = {
    name: 'smart_reframe',
    description: 'Crop to target aspect ratio following the primary subject (requires pre-computed crop params via smartCrop). Multi-step: run vision detect first, then compute crop via computeSmartCrop().',
    domain: 'video',
    params: [
        { key: 'crop_x', description: 'Crop X offset (px)',
            schema: { flag: 'x', min: 0, max: 8192, integer: true }, defaultValue: 0 },
        { key: 'crop_y', description: 'Crop Y offset (px)',
            schema: { flag: 'y', min: 0, max: 8192, integer: true }, defaultValue: 0 },
        { key: 'crop_w', description: 'Crop width (px)',
            schema: { flag: 'w', min: 16, max: 8192, integer: true }, defaultValue: 1920 },
        { key: 'crop_h', description: 'Crop height (px)',
            schema: { flag: 'h', min: 16, max: 8192, integer: true }, defaultValue: 1080 },
    ],
    paramSchemas() {
        return {
            'crop.x': { flag: 'x', min: 0, max: 8192, integer: true },
            'crop.y': { flag: 'y', min: 0, max: 8192, integer: true },
            'crop.w': { flag: 'w', min: 16, max: 8192, integer: true },
            'crop.h': { flag: 'h', min: 16, max: 8192, integer: true },
        };
    },
    build(input, params) {
        const x = params['crop_x'];
        const y = params['crop_y'];
        const w = params['crop_w'];
        const h = params['crop_h'];
        const n1 = {
            name: 'crop',
            inputs: [input],
            outputs: ['out'],
            params: { x, y, w, h },
        };
        return {
            nodes: [n1],
            outputPad: { ref: 'n0__out', stream: 'video', label: 'out' },
        };
    },
};
//# sourceMappingURL=smart-reframe.js.map