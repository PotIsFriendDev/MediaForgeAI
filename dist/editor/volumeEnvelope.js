import { spawn } from 'node:child_process';
import { resolveTools } from '../config.js';
/**
 * Extract a per-second RMS volume envelope from an audio file.
 * Uses ffmpeg to decode audio to mono float32 PCM, then computes
 * RMS in 1-second windows.
 */
export async function extractVolumeEnvelope(filePath) {
    const { ffmpeg } = resolveTools();
    const sampleRate = 1000;
    const samplesPerWindow = sampleRate;
    return new Promise((resolve, reject) => {
        const child = spawn(ffmpeg, [
            '-i', filePath,
            '-ac', '1',
            '-ar', String(sampleRate),
            '-f', 'f32le',
            '-bitexact',
            'pipe:1',
        ], { stdio: ['ignore', 'pipe', 'pipe'] });
        const chunks = [];
        let stderr = '';
        child.stdout.on('data', (chunk) => chunks.push(chunk));
        child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8'); });
        child.on('error', (err) => reject(new Error(`ffmpeg spawn failed: ${err.message}`)));
        child.on('close', (code) => {
            if (code !== 0 && code !== null) {
                const tail = stderr.split('\n').filter(Boolean).slice(-5).join('\n');
                reject(new Error(`ffmpeg exited with code ${code}:\n${tail}`));
                return;
            }
            const buf = Buffer.concat(chunks);
            if (buf.byteLength < 4) {
                resolve({ perSecond: [], durationSec: 0 });
                return;
            }
            const samples = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
            const windows = [];
            for (let i = 0; i < samples.length; i += samplesPerWindow) {
                let sumSq = 0;
                const end = Math.min(i + samplesPerWindow, samples.length);
                for (let j = i; j < end; j++)
                    sumSq += samples[j] * samples[j];
                windows.push(Math.sqrt(sumSq / (end - i)));
            }
            resolve({ perSecond: windows, durationSec: windows.length });
        });
    });
}
//# sourceMappingURL=volumeEnvelope.js.map