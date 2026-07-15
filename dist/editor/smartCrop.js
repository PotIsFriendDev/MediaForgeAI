// Smart reframe / intelligent cropping.
// Uses YOLO detection results to compute crop windows that follow the primary
// subject, so that horizontal → vertical reframing keeps the subject in frame.
const DEFAULTS = {
    targetAspect: { w: 9, h: 16 },
    smoothingWindow: 1.0,
    maxJumpRatio: 0.3,
    padding: 0.15,
    confThreshold: 0.3,
};
// ── Subject selection ──────────────────────────────────────────────────────
function subjectArea(obj) {
    const [x1, y1, x2, y2] = obj.bbox;
    return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}
/** Score a detected object as candidate for primary subject. */
function subjectScore(obj) {
    return obj.conf * subjectArea(obj);
}
/**
 * Select the primary subject from a set of detections.
 *
 * Strategy:
 *  1. Filter by confidence threshold.
 *  2. Score = confidence × bounding-box area.
 *  3. Return the highest-scoring object, or null if nothing passes the
 *     threshold (subject lost).
 */
function selectPrimarySubject(objects, confThreshold) {
    let best = null;
    let bestScore = 0;
    for (const obj of objects) {
        if (obj.conf < confThreshold)
            continue;
        const score = subjectScore(obj);
        if (score > bestScore) {
            bestScore = score;
            best = obj;
        }
    }
    return best;
}
// ── Crop computation from bounding box ─────────────────────────────────────
function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(v, hi));
}
/**
 * Given a bounding box, source dimensions and target aspect ratio, compute
 * a crop rectangle that frames the subject with padding.
 */
function computeCropFromBbox(bbox, sourceWidth, sourceHeight, targetAspect, padding) {
    const [x1, y1, x2, y2] = bbox;
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    // Expand subject size with padding
    let w = (x2 - x1) * (1 + padding);
    let h = (y2 - y1) * (1 + padding);
    // Minimum size — never crop smaller than 10 % of source dimensions
    const minW = sourceWidth * 0.1;
    const minH = sourceHeight * 0.1;
    w = Math.max(w, minW);
    h = Math.max(h, minH);
    // Adjust to target aspect ratio: whichever side is proportionally larger
    // becomes the constraining dimension.
    const aspect = targetAspect.w / targetAspect.h;
    if (w / h > aspect) {
        h = w / aspect;
    }
    else {
        w = h * aspect;
    }
    // Clamp to source bounds
    const maxW = sourceWidth;
    const maxH = sourceHeight;
    w = Math.min(w, maxW);
    h = Math.min(h, maxH);
    // Centre on subject, then clamp so the window stays within source
    let x = clamp(cx - w / 2, 0, sourceWidth - w);
    let y = clamp(cy - h / 2, 0, sourceHeight - h);
    return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
/**
 * Apply moving-average temporal smoothing and jump limiting to a series of
 * per-frame crop parameters. Interpolates frames that have no detection data
 * (subject lost).
 */
function smoothCrop(frames, smoothingWindow, maxJumpRatio, sourceWidth, sourceHeight) {
    if (frames.length === 0)
        return [];
    // Forward fill nulls (subject lost → use last known crop)
    let last = frames.find(f => f.crop !== null)?.crop ?? { x: 0, y: 0, w: sourceWidth, h: sourceHeight };
    const filled = [];
    for (const f of frames) {
        if (f.crop !== null) {
            last = f.crop;
        }
        filled.push({ t: f.t, crop: last });
    }
    // Moving average for smoothing
    const halfWindow = smoothingWindow / 2;
    const result = [];
    for (let i = 0; i < filled.length; i++) {
        const { t, crop } = filled[i];
        // Collect neighbours within the smoothing window
        const neighbours = [crop];
        for (let j = i - 1; j >= 0 && (t - filled[j].t) <= halfWindow; j--) {
            neighbours.push(filled[j].crop);
        }
        for (let j = i + 1; j < filled.length && (filled[j].t - t) <= halfWindow; j++) {
            neighbours.push(filled[j].crop);
        }
        const avgX = neighbours.reduce((s, c) => s + c.x, 0) / neighbours.length;
        const avgY = neighbours.reduce((s, c) => s + c.y, 0) / neighbours.length;
        const avgW = neighbours.reduce((s, c) => s + c.w, 0) / neighbours.length;
        const avgH = neighbours.reduce((s, c) => s + c.h, 0) / neighbours.length;
        // Jump limiting against previous smoothed value
        if (result.length > 0) {
            const prev = result[result.length - 1];
            const maxDelta = Math.max(crop.w, crop.h) * maxJumpRatio * (t - prev.t);
            const dx = clamp(avgX - prev.x, -maxDelta, maxDelta);
            const dy = clamp(avgY - prev.y, -maxDelta, maxDelta);
            result.push({
                t,
                x: prev.x + dx,
                y: prev.y + dy,
                w: Math.round(clamp(avgW, 1, sourceWidth)),
                h: Math.round(clamp(avgH, 1, sourceHeight)),
            });
        }
        else {
            result.push({
                t,
                x: Math.round(clamp(avgX, 0, sourceWidth)),
                y: Math.round(clamp(avgY, 0, sourceHeight)),
                w: Math.round(clamp(avgW, 1, sourceWidth)),
                h: Math.round(clamp(avgH, 1, sourceHeight)),
            });
        }
    }
    return result;
}
// ── Segment merging ────────────────────────────────────────────────────────
/**
 * Merge consecutive smoothed crop frames into segments where the crop
 * parameters are approximately stable (within `mergeThreshold` ratio).
 */
function mergeIntoSegments(smoothed, mergeThreshold) {
    if (smoothed.length === 0)
        return [];
    const segments = [];
    let segStart = smoothed[0];
    let segSum = { x: 0, y: 0, w: 0, h: 0 };
    let segCount = 0;
    function flush(endT) {
        if (segCount === 0)
            return;
        segments.push({
            startSec: segStart.t,
            endSec: endT,
            x: Math.round(segSum.x / segCount),
            y: Math.round(segSum.y / segCount),
            w: Math.round(segSum.w / segCount),
            h: Math.round(segSum.h / segCount),
        });
    }
    for (const s of smoothed) {
        if (segCount === 0) {
            segStart = s;
            segSum = { x: 0, y: 0, w: 0, h: 0 };
            segCount = 0;
        }
        else {
            const avgX = segSum.x / segCount;
            const avgY = segSum.y / segCount;
            const avgW = segSum.w / segCount;
            const avgH = segSum.h / segCount;
            const maxDim = Math.max(avgW, avgH);
            const dx = Math.abs(s.x - avgX) / maxDim;
            const dy = Math.abs(s.y - avgY) / maxDim;
            if (dx > mergeThreshold || dy > mergeThreshold) {
                flush(s.t);
                segStart = s;
                segSum = { x: 0, y: 0, w: 0, h: 0 };
                segCount = 0;
            }
        }
        segSum.x += s.x;
        segSum.y += s.y;
        segSum.w += s.w;
        segSum.h += s.h;
        segCount++;
    }
    // Flush last segment
    const lastT = smoothed[smoothed.length - 1].t;
    flush(lastT);
    return segments;
}
// ── Public API ─────────────────────────────────────────────────────────────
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
export function computeSmartCrop(detectResult, opts) {
    const mergedOpts = {
        ...DEFAULTS,
        ...opts,
    };
    // 1. Per-frame crop computation
    const frameCrops = [];
    for (const frame of detectResult.frames) {
        const subject = selectPrimarySubject(frame.objects, mergedOpts.confThreshold);
        if (subject) {
            const crop = computeCropFromBbox(subject.bbox, opts.sourceWidth, opts.sourceHeight, mergedOpts.targetAspect, mergedOpts.padding);
            frameCrops.push({ t: frame.t, crop });
        }
        else {
            frameCrops.push({ t: frame.t, crop: null });
        }
    }
    // 2. Temporal smoothing + jump limiting
    const smoothed = smoothCrop(frameCrops, mergedOpts.smoothingWindow, mergedOpts.maxJumpRatio, opts.sourceWidth, opts.sourceHeight);
    // 3. Merge into stable segments (threshold = 5 % of crop dimension)
    return mergeIntoSegments(smoothed, 0.05);
}
//# sourceMappingURL=smartCrop.js.map