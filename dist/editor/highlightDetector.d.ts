export type TranscribeSegment = {
    start: number;
    end: number;
    text: string;
};
export type DetectFrame = {
    t: number;
    objects: Array<{
        label: string;
        conf: number;
        bbox?: number[];
    }>;
};
export type HighlightInput = {
    audioPath?: string;
    transcribe?: {
        segments: TranscribeSegment[];
    };
    detect?: {
        frames: DetectFrame[];
    };
    keywords?: string[];
};
export type HighlightCandidate = {
    startSec: number;
    endSec: number;
    confidence: number;
    reasons: string[];
};
export type HighlightDetectorOptions = {
    /** Weight for the volume signal (default: 0.4). */
    volumeWeight?: number;
    /** Weight for the keyword signal (default: 0.35). */
    keywordWeight?: number;
    /** Weight for the scene-change signal (default: 0.25). */
    sceneWeight?: number;
    /** Confidence threshold [0-1] for candidate selection (default: 0.5). */
    threshold?: number;
    /** Minimum candidate duration in seconds (default: 1.0). */
    minDurationSec?: number;
    /** Smoothing window size in seconds (default: 3). */
    smoothWindow?: number;
};
/**
 * Detect highlight candidates by combining volume, transcription keyword
 * density, and object/scene-change frequency.
 */
export declare function detectHighlights(input: HighlightInput, opts?: HighlightDetectorOptions): Promise<HighlightCandidate[]>;
