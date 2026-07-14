// Preset registry — the single source of truth for the LLM layer (Phase 4)
// and the CLI's `preset list` command (Phase 6).
//
// We export a static list. Adding a preset = writing a file under presets/
// and registering it here.
import { lofiDegrade } from './lofi.js';
import { echo } from './echo.js';
import { underwater } from './underwater.js';
import { adpcm } from './adpcm.js';
import { delogo } from './delogo.js';
import { letterbox } from './letterbox.js';
import { colorGrade } from './color-grade.js';
import { noiseReduction } from './noise-reduction.js';
import { loudnorm } from './loudnorm.js';
import { highpass } from './highpass.js';
import { compressor } from './compressor.js';
import { equalizer } from './equalizer.js';
import { tremolo } from './tremolo.js';
import { vibrato } from './vibrato.js';
import { upscale } from './upscale.js';
export const presets = [lofiDegrade, echo, underwater, adpcm, delogo, letterbox, colorGrade, noiseReduction, loudnorm, highpass, compressor, equalizer, tremolo, vibrato, upscale];
export function getPresetByName(name) {
    return presets.find(p => p.name === name) ?? null;
}
export { applyPreset } from './base.js';
//# sourceMappingURL=index.js.map