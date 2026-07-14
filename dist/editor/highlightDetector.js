import { extractVolumeEnvelope } from './volumeEnvelope.js';
const DEFAULT_KEYWORDS = [
    'important', 'key', 'critical', 'amazing', 'wow', 'look', 'here',
    'this', 'yes', 'no', 'go', 'stop', 'welcome', 'hello', 'thank',
    'please', 'sorry', 'help', 'attention', 'break', 'new', 'start',
];
/** Compute a per-second score from volume envelope (0-1 normalized). */
function volumeScore(envelope) {
    const { perSecond } = envelope;
    if (perSecond.length === 0)
        return [];
    const max = Math.max(...perSecond, 1e-10);
    return perSecond.map(v => Math.min(v / max, 1));
}
/** Compute per-second keyword density from transcription segments. */
function keywordScore(segments, keywords, totalSec) {
    if (totalSec <= 0 || segments.length === 0)
        return [];
    const scores = new Array(Math.ceil(totalSec)).fill(0);
    const lowerKw = keywords.map(k => k.toLowerCase());
    for (const seg of segments) {
        const words = seg.text.toLowerCase().split(/\s+/);
        let hits = 0;
        for (const w of words) {
            if (lowerKw.includes(w))
                hits++;
        }
        if (hits === 0)
            continue;
        const density = hits / Math.max(seg.end - seg.start, 0.1);
        const startSec = Math.max(0, Math.floor(seg.start));
        const endSec = Math.min(Math.ceil(seg.end), scores.length);
        for (let s = startSec; s < endSec; s++) {
            scores[s] += density;
        }
    }
    const maxDensity = Math.max(...scores, 1e-10);
    return scores.map(v => Math.min(v / maxDensity, 1));
}
/** Compute per-second scene change score from detection frames. */
function sceneChangeScore(frames, totalSec) {
    if (totalSec <= 0 || frames.length < 2)
        return [];
    const scores = new Array(Math.ceil(totalSec)).fill(0);
    // Count unique objects per frame
    const objSets = frames.map(f => new Set(f.objects.map(o => o.label)));
    for (let i = 1; i < frames.length; i++) {
        const prev = objSets[i - 1];
        const curr = objSets[i];
        let diff = 0;
        for (const label of curr)
            if (!prev.has(label))
                diff++;
        for (const label of prev)
            if (!curr.has(label))
                diff++;
        const sec = Math.floor(frames[i].t);
        if (sec >= 0 && sec < scores.length)
            scores[sec] += diff;
    }
    const maxChange = Math.max(...scores, 1);
    return scores.map(v => Math.min(v / maxChange, 1));
}
/** Apply a simple moving-average smoothing. */
function smooth(data, windowSize) {
    const half = Math.floor(windowSize / 2);
    const out = [];
    for (let i = 0; i < data.length; i++) {
        let sum = 0;
        let count = 0;
        for (let j = Math.max(0, i - half); j <= Math.min(data.length - 1, i + half); j++) {
            sum += data[j];
            count++;
        }
        out.push(sum / count);
    }
    return out;
}
/**
 * Detect highlight candidates by combining volume, transcription keyword
 * density, and object/scene-change frequency.
 */
export async function detectHighlights(input, opts = {}) {
    const vw = opts.volumeWeight ?? 0.4;
    const kw = opts.keywordWeight ?? 0.35;
    const sw = opts.sceneWeight ?? 0.25;
    const threshold = opts.threshold ?? 0.5;
    const minDur = opts.minDurationSec ?? 1.0;
    const smoothWindow = opts.smoothWindow ?? 3;
    const keywords = input.keywords ?? DEFAULT_KEYWORDS;
    // Collect signals
    let envelope;
    if (input.audioPath) {
        envelope = await extractVolumeEnvelope(input.audioPath);
    }
    else {
        envelope = { perSecond: [], durationSec: 0 };
    }
    const totalSec = Math.max(envelope.durationSec, input.transcribe ? Math.ceil(input.transcribe.segments.reduce((m, s) => Math.max(m, s.end), 0)) : 0, input.detect ? Math.ceil(input.detect.frames.reduce((m, f) => Math.max(m, f.t), 0)) : 0);
    if (totalSec <= 0)
        return [];
    const vol = volumeScore(envelope);
    const trn = input.transcribe ? keywordScore(input.transcribe.segments, keywords, totalSec) : [];
    const scn = input.detect ? sceneChangeScore(input.detect.frames, totalSec) : [];
    // Combine signals
    const raw = [];
    for (let i = 0; i < totalSec; i++) {
        let score = 0;
        score += (vol[i] ?? 0) * vw;
        score += (trn[i] ?? 0) * kw;
        score += (scn[i] ?? 0) * sw;
        raw.push(score);
    }
    const smoothed = smooth(raw, smoothWindow);
    // Find intervals above threshold
    const candidates = [];
    let startSec = null;
    let peakScore = 0;
    const reasons = [];
    for (let i = 0; i < smoothed.length; i++) {
        const s = smoothed[i];
        if (s >= threshold) {
            if (startSec === null) {
                startSec = i;
                peakScore = s;
                reasons.length = 0;
            }
            else {
                if (s > peakScore)
                    peakScore = s;
            }
            // Collect reasons
            if (vol[i] !== undefined && vol[i] > 0.6 && !reasons.includes('loud audio'))
                reasons.push('loud audio');
            if (trn[i] !== undefined && trn[i] > 0.6 && !reasons.includes('keyword density'))
                reasons.push('keyword density');
            if (scn[i] !== undefined && scn[i] > 0.6 && !reasons.includes('scene change'))
                reasons.push('scene change');
        }
        else {
            if (startSec !== null) {
                const endSec = i;
                if (endSec - startSec >= minDur) {
                    candidates.push({
                        startSec,
                        endSec,
                        confidence: Math.round(peakScore * 100) / 100,
                        reasons: reasons.length > 0 ? reasons : ['combined signal'],
                    });
                }
                startSec = null;
            }
        }
    }
    // Handle trailing interval
    if (startSec !== null) {
        const endSec = smoothed.length;
        if (endSec - startSec >= minDur) {
            candidates.push({
                startSec,
                endSec,
                confidence: Math.round(peakScore * 100) / 100,
                reasons: reasons.length > 0 ? reasons : ['combined signal'],
            });
        }
    }
    return candidates;
}
//# sourceMappingURL=highlightDetector.js.map