import { DetectResult } from '../vision/types.js';
export type CropParam = {
    /** Top-left X of the crop window (pixels). */
    x: number;
    /** Top-left Y of the crop window (pixels). */
    y: number;
    /** Crop width (pixels). */
    w: number;
    /** Crop height (pixels). */
    h: number;
};
export type CropSegment = CropParam & {
    /** Start time in seconds. */
    startSec: number;
    /** End time in seconds. */
    endSec: number;
};
export type SmartCropOptions = {
    /** Target aspect ratio as {w, h}. Default {9, 16} (vertical/portrait). */
    targetAspect?: {
        w: number;
        h: number;
    };
    /** Temporal smoothing window in seconds. Default 1.0. */
    smoothingWindow?: number;
    /** Max crop-centre jump ratio relative to crop size per second (0-1). Default 0.3. */
    maxJumpRatio?: number;
    /** Extra padding ratio around the subject bounding box. Default 0.15. */
    padding?: number;
    /** Confidence threshold for detection. Default 0.3. */
    confThreshold?: number;
    /** Source video width in pixels (required). */
    sourceWidth: number;
    /** Source video height in pixels (required). */
    sourceHeight: number;
};
/**
 * Compute smart-crop segments from YOLO detection results.
 *
 * This is the core algorithm for section 15.2a:
 *  1. Select primary subject per frame (highest confidence × area).
 *  2. Compute target crop window centred on the subject.
 *  3. Apply temporal smoothing + jump limiting to avoid jitter.
 *  4. Merge similar consecutive frames into stable crop segments.
 *
 * @param detectResult  Output from `vision detect` (DetectResult).
 * @param opts          Source dimensions + tuning parameters.
 * @returns             Array of stable crop segments. Each segment's crop
 *                      parameters can be passed to an ffmpeg `crop` filter.
 */
export declare function computeSmartCrop(detectResult: DetectResult, opts: SmartCropOptions): CropSegment[];
