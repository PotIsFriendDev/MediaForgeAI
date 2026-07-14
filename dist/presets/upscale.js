export const upscale = {
    name: 'upscale',
    description: 'Scale video to target resolution. Use with --gpu cuda for GPU-accelerated scale_cuda.',
    domain: 'video',
    params: [
        { key: 'width', description: 'Target output width (px)',
            schema: { flag: 'w', min: 16, max: 8192, integer: true }, defaultValue: 1920 },
        { key: 'height', description: 'Target output height (px)',
            schema: { flag: 'h', min: 16, max: 8192, integer: true }, defaultValue: 1080 },
    ],
    paramSchemas() {
        return {
            'scale.w': this.params[0].schema,
            'scale.h': this.params[1].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'scale',
            inputs: [input],
            outputs: ['out'],
            params: { w: params['width'], h: params['height'] },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'video', label: 'out' } };
    },
};
//# sourceMappingURL=upscale.js.map