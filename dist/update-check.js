import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = dirname(fileURLToPath(import.meta.url));
const GITHUB_API = 'https://api.github.com/repos/PotIsFriendDev/ffmpeg-toolchain/releases/latest';
const FETCH_TIMEOUT_MS = 5_000;
function loadLocalVersion() {
    try {
        const pkgPath = join(__dirname, '..', 'package.json');
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
        return pkg.version ?? '0.0.0';
    }
    catch {
        return '0.0.0';
    }
}
function parseTag(tag) {
    return tag.replace(/^v/, '');
}
function compareVersions(a, b) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const na = pa[i] ?? 0;
        const nb = pb[i] ?? 0;
        if (na > nb)
            return 1;
        if (na < nb)
            return -1;
    }
    return 0;
}
export async function checkForUpdate() {
    const currentVersion = loadLocalVersion();
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        const resp = await fetch(GITHUB_API, {
            headers: { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'ffmpeg-toolchain' },
            signal: controller.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
            return { hasUpdate: false, currentVersion, latestVersion: null, error: `GitHub API responded ${resp.status}` };
        }
        const data = (await resp.json());
        const latestTag = data.tag_name;
        if (!latestTag) {
            return { hasUpdate: false, currentVersion, latestVersion: null, error: 'No release tag found' };
        }
        const latestVersion = parseTag(latestTag);
        if (compareVersions(latestVersion, currentVersion) > 0) {
            return { hasUpdate: true, currentVersion, latestVersion };
        }
        return { hasUpdate: false, currentVersion, latestVersion };
    }
    catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return { hasUpdate: false, currentVersion, latestVersion: null, error: msg };
    }
}
export function formatUpdateMessage(result) {
    if (result.hasUpdate) {
        const msg = `  A new version is available: ${result.currentVersion} → ${result.latestVersion}`;
        const sep = '─'.repeat(Math.min(msg.length, 56));
        return `\n  ┌─${sep}─┐\n  │ ${msg} │\n  │ Run 'git pull' or download the latest release from GitHub. │\n  └─${sep}─┘\n`;
    }
    if ('error' in result && result.error) {
        return `  Update check skipped (${result.error})\n`;
    }
    return '';
}
export function _internals() {
    return { loadLocalVersion, compareVersions, parseTag };
}
//# sourceMappingURL=update-check.js.map