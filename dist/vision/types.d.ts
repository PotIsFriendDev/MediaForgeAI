import { z } from 'zod';
export declare const DetectObjectSchema: z.ZodObject<{
    label: z.ZodString;
    conf: z.ZodNumber;
    bbox: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
}, "strip", z.ZodTypeAny, {
    label: string;
    conf: number;
    bbox: [number, number, number, number];
}, {
    label: string;
    conf: number;
    bbox: [number, number, number, number];
}>;
export type DetectObject = z.infer<typeof DetectObjectSchema>;
export declare const DetectFrameSchema: z.ZodObject<{
    t: z.ZodNumber;
    objects: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        conf: z.ZodNumber;
        bbox: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
    }, "strip", z.ZodTypeAny, {
        label: string;
        conf: number;
        bbox: [number, number, number, number];
    }, {
        label: string;
        conf: number;
        bbox: [number, number, number, number];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    t: number;
    objects: {
        label: string;
        conf: number;
        bbox: [number, number, number, number];
    }[];
}, {
    t: number;
    objects: {
        label: string;
        conf: number;
        bbox: [number, number, number, number];
    }[];
}>;
export type DetectFrame = z.infer<typeof DetectFrameSchema>;
export declare const DetectResultSchema: z.ZodObject<{
    frames: z.ZodArray<z.ZodObject<{
        t: z.ZodNumber;
        objects: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            conf: z.ZodNumber;
            bbox: z.ZodTuple<[z.ZodNumber, z.ZodNumber, z.ZodNumber, z.ZodNumber], null>;
        }, "strip", z.ZodTypeAny, {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }, {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        t: number;
        objects: {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }[];
    }, {
        t: number;
        objects: {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    frames: {
        t: number;
        objects: {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }[];
    }[];
}, {
    frames: {
        t: number;
        objects: {
            label: string;
            conf: number;
            bbox: [number, number, number, number];
        }[];
    }[];
}>;
export type DetectResult = z.infer<typeof DetectResultSchema>;
export declare const StyleFrameSchema: z.ZodObject<{
    t: z.ZodNumber;
    scores: z.ZodRecord<z.ZodString, z.ZodNumber>;
}, "strip", z.ZodTypeAny, {
    t: number;
    scores: Record<string, number>;
}, {
    t: number;
    scores: Record<string, number>;
}>;
export type StyleFrame = z.infer<typeof StyleFrameSchema>;
export declare const StyleResultSchema: z.ZodObject<{
    labels: z.ZodRecord<z.ZodString, z.ZodNumber>;
    per_frame: z.ZodArray<z.ZodObject<{
        t: z.ZodNumber;
        scores: z.ZodRecord<z.ZodString, z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        t: number;
        scores: Record<string, number>;
    }, {
        t: number;
        scores: Record<string, number>;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    labels: Record<string, number>;
    per_frame: {
        t: number;
        scores: Record<string, number>;
    }[];
}, {
    labels: Record<string, number>;
    per_frame: {
        t: number;
        scores: Record<string, number>;
    }[];
}>;
export type StyleResult = z.infer<typeof StyleResultSchema>;
export declare const OcrTextSchema: z.ZodObject<{
    text: z.ZodString;
    conf: z.ZodNumber;
    bbox: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>, "many">;
}, "strip", z.ZodTypeAny, {
    conf: number;
    bbox: [number, number][];
    text: string;
}, {
    conf: number;
    bbox: [number, number][];
    text: string;
}>;
export type OcrText = z.infer<typeof OcrTextSchema>;
export declare const OcrFrameSchema: z.ZodObject<{
    t: z.ZodNumber;
    texts: z.ZodArray<z.ZodObject<{
        text: z.ZodString;
        conf: z.ZodNumber;
        bbox: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>, "many">;
    }, "strip", z.ZodTypeAny, {
        conf: number;
        bbox: [number, number][];
        text: string;
    }, {
        conf: number;
        bbox: [number, number][];
        text: string;
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    t: number;
    texts: {
        conf: number;
        bbox: [number, number][];
        text: string;
    }[];
}, {
    t: number;
    texts: {
        conf: number;
        bbox: [number, number][];
        text: string;
    }[];
}>;
export type OcrFrame = z.infer<typeof OcrFrameSchema>;
export declare const OcrResultSchema: z.ZodObject<{
    frames: z.ZodArray<z.ZodObject<{
        t: z.ZodNumber;
        texts: z.ZodArray<z.ZodObject<{
            text: z.ZodString;
            conf: z.ZodNumber;
            bbox: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>, "many">;
        }, "strip", z.ZodTypeAny, {
            conf: number;
            bbox: [number, number][];
            text: string;
        }, {
            conf: number;
            bbox: [number, number][];
            text: string;
        }>, "many">;
    }, "strip", z.ZodTypeAny, {
        t: number;
        texts: {
            conf: number;
            bbox: [number, number][];
            text: string;
        }[];
    }, {
        t: number;
        texts: {
            conf: number;
            bbox: [number, number][];
            text: string;
        }[];
    }>, "many">;
}, "strip", z.ZodTypeAny, {
    frames: {
        t: number;
        texts: {
            conf: number;
            bbox: [number, number][];
            text: string;
        }[];
    }[];
}, {
    frames: {
        t: number;
        texts: {
            conf: number;
            bbox: [number, number][];
            text: string;
        }[];
    }[];
}>;
export type OcrResult = z.infer<typeof OcrResultSchema>;
