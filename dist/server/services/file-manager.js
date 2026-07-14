import { mkdirSync, existsSync, writeFileSync, unlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { probeMedia } from '../../probe/index.js';
const STORAGE_DIR = join(tmpdir(), 'ffmpeg-web-ui');
const MAX_FILE_SIZE = 500 * 1024 * 1024;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
const FILE_TTL_MS = 60 * 60 * 1000;
const ALLOWED_EXTENSIONS = new Set([
    '.mp4', '.mkv', '.webm', '.avi', '.mov', '.wmv', '.flv', '.m4v',
    '.mpg', '.mpeg', '.ts', '.mts', '.m2ts', '.vob', '.3gp', '.ogv',
    '.rm', '.rmvb', '.asf', '.divx', '.xvid',
    '.mp3', '.wav', '.flac', '.ogg', '.aac', '.wma', '.m4a', '.opus',
    '.ape', '.dts', '.ac3', '.eac3', '.aiff', '.au', '.mid', '.midi',
    '.ra', '.voc', '.pcm',
    '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif', '.webp',
    '.svg', '.ico', '.heic', '.heif', '.avif',
    '.srt', '.ass', '.ssa', '.vtt', '.sup',
]);
const MAGIC_HINTS = [
    { ext: '.wav', magic: [0x52, 0x49, 0x46, 0x46], offset: 0 },
    { ext: '.flac', magic: [0x66, 0x4C, 0x61, 0x43], offset: 0 },
    { ext: '.ogg', magic: [0x4F, 0x67, 0x67, 0x53], offset: 0 },
    { ext: '.mkv', magic: [0x1A, 0x45, 0xDF, 0xA3], offset: 0 },
    { ext: '.webm', magic: [0x1A, 0x45, 0xDF, 0xA3], offset: 0 },
    { ext: '.jpg', magic: [0xFF, 0xD8, 0xFF], offset: 0 },
    { ext: '.png', magic: [0x89, 0x50, 0x4E, 0x47], offset: 0 },
    { ext: '.gif', magic: [0x49, 0x46], offset: 0 },
    { ext: '.mp3', magic: [0xFF, 0xFB], offset: 0 },
    { ext: '.mp3', magic: [0x49, 0x44, 0x33], offset: 0 },
    { ext: '.opus', magic: [0x4F, 0x70, 0x75, 0x73], offset: 0 },
    { ext: '.aac', magic: [0xFF, 0xF1], offset: 0 },
    { ext: '.avi', magic: [0x52, 0x49, 0x46, 0x46], offset: 0 },
    { ext: '.mp4', magic: [0x66, 0x74, 0x79, 0x70], offset: 4 },
    { ext: '.mov', magic: [0x66, 0x74, 0x79, 0x70], offset: 4 },
    { ext: '.heic', magic: [0x66, 0x74, 0x79, 0x70], offset: 4 },
];
export class FileManager {
    files = new Map();
    cleanupTimer;
    constructor() {
        if (!existsSync(STORAGE_DIR))
            mkdirSync(STORAGE_DIR, { recursive: true });
        this.cleanupTimer = setInterval(() => this.cleanup(), CLEANUP_INTERVAL_MS);
        this.cleanupTimer.unref();
    }
    async storeFile(buffer, originalName) {
        if (buffer.length > MAX_FILE_SIZE) {
            return { file: null, error: `File exceeds ${MAX_FILE_SIZE / 1024 / 1024}MB limit` };
        }
        const ext = originalName.includes('.')
            ? originalName.substring(originalName.lastIndexOf('.')).toLowerCase()
            : '';
        if (!ALLOWED_EXTENSIONS.has(ext)) {
            return { file: null, error: `File extension "${ext}" not allowed.` };
        }
        const id = randomUUID();
        const filePath = join(STORAGE_DIR, id);
        writeFileSync(filePath, buffer);
        let mediaInfo;
        try {
            mediaInfo = await probeMedia(filePath, { noCache: true });
        }
        catch {
            unlinkSync(filePath);
            return { file: null, error: 'File is not a valid media file (ffprobe rejected it)' };
        }
        const file = { id, originalName, filePath, size: buffer.length, mimeType: mediaInfo.format || 'application/octet-stream', uploadedAt: Date.now(), mediaInfo };
        this.files.set(id, file);
        return { file };
    }
    getFile(id) {
        return this.files.get(id);
    }
    getFilePath(id) {
        return this.files.get(id)?.filePath;
    }
    cleanup() {
        const now = Date.now();
        for (const [id, file] of this.files) {
            if (now - file.uploadedAt > FILE_TTL_MS) {
                try {
                    unlinkSync(file.filePath);
                }
                catch { /* ignore */ }
                this.files.delete(id);
            }
        }
    }
    destroy() {
        clearInterval(this.cleanupTimer);
        for (const id of this.files.keys()) {
            try {
                unlinkSync(this.files.get(id).filePath);
            }
            catch { /* ignore */ }
        }
        this.files.clear();
        try {
            rmSync(STORAGE_DIR, { recursive: true, force: true });
        }
        catch { /* ignore */ }
    }
}
//# sourceMappingURL=file-manager.js.map