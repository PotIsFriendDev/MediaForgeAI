export const colorGrade = {
    name: 'color_grade',
    description: 'Adjust contrast, brightness, saturation, and gamma via eq filter.',
    domain: 'video',
    params: [
        { key: 'contrast', description: 'Contrast (0.0-2.0, 1.0 = normal)',
            schema: { flag: 'contrast', min: 0, max: 2.0 }, defaultValue: 1.0 },
        { key: 'brightness', description: 'Brightness (-1.0 to 1.0, 0.0 = normal)',
            schema: { flag: 'brightness', min: -1.0, max: 1.0 }, defaultValue: 0.0 },
        { key: 'saturation', description: 'Saturation (0.0-3.0, 1.0 = normal)',
            schema: { flag: 'saturation', min: 0, max: 3.0 }, defaultValue: 1.0 },
        { key: 'gamma', description: 'Gamma (0.1-10.0, 1.0 = normal)',
            schema: { flag: 'gamma', min: 0.1, max: 10.0 }, defaultValue: 1.0 },
    ],
    paramSchemas() {
        return {
            'eq.contrast': this.params[0].schema,
            'eq.brightness': this.params[1].schema,
            'eq.saturation': this.params[2].schema,
            'eq.gamma': this.params[3].schema,
        };
    },
    build(input, params) {
        const node = {
            name: 'eq',
            inputs: [input],
            outputs: ['out'],
            params: {
                contrast: params['contrast'],
                brightness: params['brightness'],
                saturation: params['saturation'],
                gamma: params['gamma'],
            },
        };
        return { nodes: [node], outputPad: { ref: 'n0__out', stream: 'video', label: 'out' } };
    },
};
//# sourceMappingURL=color-grade.js.map