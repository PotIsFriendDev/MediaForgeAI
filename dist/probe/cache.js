// In-memory probe cache. One entry per absolute path. Evicts only by explicit clear().
// We intentionally avoid disk caching here: the probe is fast (sub-second) and disk
// would risk serving stale info if a file is overwritten.
import { resolve as pathResolve } from 'node:path';
import { probeMedia } from './probe.js';
const cache = new Map();
export async function probeMediaCached(inputPath, options = {}) {
    const absPath = pathResolve(inputPath);
    const bypass = options.bypass === true;
    const existing = cache.get(absPath);
    if (existing && !bypass) {
        if (existing.inFlight)
            return existing.inFlight;
        return existing.info;
    }
    const inFlight = probeMedia(absPath, options).then(info => {
        cache.set(absPath, { info });
        return info;
    });
    // Preserve the in-flight promise in the cache so concurrent callers de-dup.
    cache.set(absPath, { info: existing?.info, inFlight });
    return inFlight;
}
export function clearProbeCache() {
    cache.clear();
}
export function _cacheForTest() {
    return cache;
}
//# sourceMappingURL=cache.js.map