export const wechatCompress = {
    name: 'wechat_compress',
    description: 'Compress video for WeChat sharing. Linked bitrate+resolution params to stay within size limits.',
    domain: 'video',
    params: [
        { key: 'bitrate_k', description: 'Target video bitrate (kbps)',
            schema: { flag: 'bitrate_k', min: 100, max: 50000, integer: true }, defaultValue: 2000 },
        { key: 'maxrate_k', description: 'Max bitrate (kbps, default = 1.5x bitrate_k)',
            schema: { flag: 'maxrate_k', min: 100, max: 75000, integer: true }, defaultValue: 3000 },
        { key: 'width', description: 'Output width (0 = keep original, minimal filter)',
            schema: { flag: 'width', min: 0, max: 3840, integer: true }, defaultValue: 1280 },
    ],
    encoderArgs(params) {
        const bitrateK = params['bitrate_k'];
        const maxrateK = params['maxrate_k'];
        return [
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
            '-b:v', `${bitrateK}k`,
            '-maxrate', `${maxrateK}k`,
            '-bufsize', `${(bitrateK * 2)}k`,
            '-profile:v', 'high', '-level', '4.0',
        ];
    },
    paramSchemas() {
        return {
            'scale.w': { flag: 'w', min: 0, max: 3840, integer: true },
        };
    },
    build(input, params) {
        const width = params['width'];
        if (width > 0) {
            const n1 = {
                name: 'scale',
                inputs: [input],
                outputs: ['out'],
                params: { w: width, h: -1, flags: 'lanczos' },
            };
            return {
                nodes: [n1],
                outputPad: { ref: 'n0__out', stream: 'video', label: 'out' },
            };
        }
        // Passthrough — format filter ensures yuv420p encoding compatibility.
        const n1 = {
            name: 'format',
            inputs: [input],
            outputs: ['out'],
            params: { pix_fmts: 'yuv420p' },
        };
        return {
            nodes: [n1],
            outputPad: { ref: 'n0__out', stream: 'video', label: 'out' },
        };
    },
};
//# sourceMappingURL=wechat-compress.js.map