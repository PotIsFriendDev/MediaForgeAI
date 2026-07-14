import { type MediaInfo } from '../../probe/index.js';
export type StoredFile = {
    id: string;
    originalName: string;
    filePath: string;
    size: number;
    mimeType: string;
    uploadedAt: number;
    mediaInfo?: MediaInfo;
};
export declare class FileManager {
    private files;
    private cleanupTimer;
    constructor();
    storeFile(buffer: Buffer, originalName: string): Promise<{
        file: StoredFile;
        error?: string;
    }>;
    getFile(id: string): StoredFile | undefined;
    getFilePath(id: string): string | undefined;
    private cleanup;
    destroy(): void;
}
