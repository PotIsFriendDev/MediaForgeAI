import type { PresetSpec } from './base.js';
export declare const presets: PresetSpec[];
export declare function getPresetByName(name: string): PresetSpec | null;
export { applyPreset, resolveEncoderArgs } from './base.js';
export type { PresetSpec, ApplyPresetOptions, PresetParam } from './base.js';
