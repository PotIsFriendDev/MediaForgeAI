// MediaInfo — the canonical, strongly-typed view of an input file.
// Everything downstream (LLM intent hints, filter compiler, exec) reads from this.
// Mirrors the relevant subset of `ffprobe -show_format -show_streams` JSON.
// Helpers used by the filter compiler (Phase 2) and exec layer (Phase 3).
export function isVideoStream(s) {
    return s.kind === 'video';
}
export function isAudioStream(s) {
    return s.kind === 'audio';
}
export function defaultAudioStream(info) {
    return info.audio[0] ?? null;
}
export function defaultVideoStream(info) {
    return info.video[0] ?? null;
}
export function parseRational(s) {
    if (!s)
        return null;
    if (s === '0/0')
        return null;
    const m = s.match(/^(\d+)\/(\d+)$/);
    if (!m)
        return null;
    const den = Number(m[2]);
    if (den === 0)
        return null;
    return { num: Number(m[1]), den };
}
//# sourceMappingURL=types.js.map