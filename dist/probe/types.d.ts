export type StreamType = 'video' | 'audio' | 'subtitle' | 'data' | 'attachment' | 'unknown';
export type Rational = {
    num: number;
    den: number;
};
export type VideoStream = {
    kind: 'video';
    index: number;
    codec: string;
    codecLongName?: string;
    width: number;
    height: number;
    /** Frame rate, possibly estimated from avg_frame_rate. */
    frameRate: Rational | null;
    /** Number of frames, if reported. */
    frameCount: number | null;
    pixFmt: string | null;
    bitRate: number | null;
    durationSec: number | null;
    /** SAR/DAR sample/pixel aspect — recorded for letterbox/aspect logic in Phase 8. */
    sampleAspectRatio: Rational | null;
    displayAspectRatio: Rational | null;
};
export type AudioStream = {
    kind: 'audio';
    index: number;
    codec: string;
    codecLongName?: string;
    sampleRate: number;
    channels: number;
    channelLayout: string | null;
    bitRate: number | null;
    bitsPerSample: number | null;
    pixFmt?: never;
    durationSec: number | null;
};
export type SubtitleStream = {
    kind: 'subtitle';
    index: number;
    codec: string;
    language: string | null;
};
export type DataStream = {
    kind: 'data';
    index: number;
    codec: string;
};
export type OtherStream = {
    kind: 'attachment' | 'unknown';
    index: number;
    codec: string;
};
export type Stream = VideoStream | AudioStream | SubtitleStream | DataStream | OtherStream;
export type MediaInfo = {
    /** Path that was probed. */
    path: string;
    /** Container format short name (e.g. "mov,mp4,m4a,3gp,3g2,mj2"). */
    format: string;
    formatLongName: string;
    durationSec: number;
    bitRate: number | null;
    sizeBytes: number;
    /** Wall-clock time of probe — used by the cache to decide staleness. */
    probedAt: number;
    streams: Stream[];
    video: VideoStream[];
    audio: AudioStream[];
    subtitles: SubtitleStream[];
};
export declare function isVideoStream(s: Stream): s is VideoStream;
export declare function isAudioStream(s: Stream): s is AudioStream;
export declare function defaultAudioStream(info: MediaInfo): AudioStream | null;
export declare function defaultVideoStream(info: MediaInfo): VideoStream | null;
export declare function parseRational(s: string | undefined | null): Rational | null;
