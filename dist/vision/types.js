import { z } from 'zod';
export const DetectObjectSchema = z.object({
    label: z.string(),
    conf: z.number().min(0).max(1),
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
});
export const DetectFrameSchema = z.object({
    t: z.number(),
    objects: z.array(DetectObjectSchema),
});
export const DetectResultSchema = z.object({
    frames: z.array(DetectFrameSchema),
});
export const StyleFrameSchema = z.object({
    t: z.number(),
    scores: z.record(z.string(), z.number()),
});
export const StyleResultSchema = z.object({
    labels: z.record(z.string(), z.number()),
    per_frame: z.array(StyleFrameSchema),
});
export const OcrTextSchema = z.object({
    text: z.string(),
    conf: z.number().min(0).max(1),
    bbox: z.array(z.tuple([z.number(), z.number()])),
});
export const OcrFrameSchema = z.object({
    t: z.number(),
    texts: z.array(OcrTextSchema),
});
export const OcrResultSchema = z.object({
    frames: z.array(OcrFrameSchema),
});
//# sourceMappingURL=types.js.map