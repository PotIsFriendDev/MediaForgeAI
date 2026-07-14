export type VolumeEnvelope = {
    /** RMS value per second (0 = silence, higher = louder). */
    perSecond: number[];
    /** Total duration of the audio analyzed, in seconds. */
    durationSec: number;
};
/**
 * Extract a per-second RMS volume envelope from an audio file.
 * Uses ffmpeg to decode audio to mono float32 PCM, then computes
 * RMS in 1-second windows.
 */
export declare function extractVolumeEnvelope(filePath: string): Promise<VolumeEnvelope>;
