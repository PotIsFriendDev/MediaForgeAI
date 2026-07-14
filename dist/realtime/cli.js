import { compileFilterGraph } from '../filters/index.js';
import { getPresetByName, applyPreset, presets } from '../presets/index.js';
import { createRealtimePipe, listAudioDevices, buildDeviceInputArgs } from './pipe.js';
import { createBridge, setActivePreset } from './obs-bridge.js';
import { detectGpu } from './gpu.js';
const defaultIo = {
    stdout: (s) => process.stdout.write(s),
    stderr: (s) => process.stderr.write(s),
};
function printHelp(io) {
    io.stdout(`ffmpeg-toolchain realtime — realtime audio/video filter pipe

USAGE
  toolchain realtime preset <name> [options]
  toolchain realtime obs-bridge [options]
  toolchain realtime list-devices
  toolchain realtime list-gpu
  toolchain realtime help

OPTIONS (for preset subcommand)
  --param key=value         Set preset parameter (repeatable)
  --input-device <name>     Capture from audio device instead of stdin
  --output-device <name>    Play to audio device instead of stdout
  --format <codec>          PCM format (default: f32le)
  --sample-rate <hz>        Sample rate (default: 48000)
  --channels <n>            Channel count (default: 2)
  --gpu <backend>           Enable GPU acceleration (cuda, vaapi, amf)

OPTIONS (for obs-bridge subcommand)
  --port <n>                HTTP port (default: 9800)
  --preset <name>           Initial preset to load
  --param key=value         Initial preset parameter (repeatable)

EXAMPLES
  toolchain realtime list-devices
  toolchain realtime preset echo --param in_gain=0.8
  toolchain realtime preset echo --input-device "Microphone" --gpu cuda
  toolchain realtime obs-bridge --port 9800 --preset echo --param in_gain=0.8
`);
}
function parseParamArgs(args) {
    const params = {};
    for (const arg of args) {
        const eqIdx = arg.indexOf('=');
        if (eqIdx === -1)
            continue;
        const key = arg.slice(0, eqIdx);
        const raw = arg.slice(eqIdx + 1);
        if (raw === 'true') {
            params[key] = true;
        }
        else if (raw === 'false') {
            params[key] = false;
        }
        else {
            const num = Number(raw);
            params[key] = Number.isFinite(num) ? num : raw;
        }
    }
    return params;
}
export async function runRealtimeCli(argv, io = defaultIo) {
    const [subcommand, ...rest] = argv;
    if (!subcommand || subcommand === 'help' || subcommand === '--help') {
        printHelp(io);
        return 0;
    }
    if (subcommand === 'list-gpu') {
        const info = detectGpu();
        io.stdout('GPU backends:\n');
        for (const [name, b] of Object.entries(info.backends)) {
            const status = b.available ? 'available' : 'unavailable';
            io.stdout(`  ${name}: ${status}\n`);
            if (b.encoders.length > 0)
                io.stdout(`    encoders: ${b.encoders.join(', ')}\n`);
            if (b.decoders.length > 0)
                io.stdout(`    decoders: ${b.decoders.join(', ')}\n`);
            if (b.filters.length > 0)
                io.stdout(`    filters: ${b.filters.join(', ')}\n`);
        }
        io.stdout(`\nHWAccel methods: ${info.hwaccelMethods.join(', ')}\n`);
        return 0;
    }
    if (subcommand === 'list-devices') {
        const devices = listAudioDevices();
        if (devices.length === 0) {
            io.stdout('No audio devices found.\n');
        }
        else {
            io.stdout('Available audio devices:\n');
            for (const d of devices) {
                io.stdout(`  ${d.name}  — ${d.description}\n`);
            }
        }
        return 0;
    }
    if (subcommand === 'obs-bridge') {
        return runObsBridgeSubcommand(rest, io);
    }
    if (subcommand !== 'preset') {
        io.stderr(`Unknown realtime subcommand: ${subcommand}\n`);
        printHelp(io);
        return 1;
    }
    return runPresetSubcommand(rest, io);
}
async function runObsBridgeSubcommand(argv, io) {
    if (argv.includes('--help') || argv.includes('-h')) {
        io.stdout(`toolchain realtime obs-bridge — OBS external filter service

USAGE
  toolchain realtime obs-bridge [options]

OPTIONS
  --port <n>            HTTP port (default: 9800)
  --host <addr>         Bind address (default: 127.0.0.1)
  --preset <name>       Initial preset to load
  --param key=value     Initial preset parameter (repeatable)
  --sample-rate <hz>    PCM sample rate (default: 48000)
  --channels <n>        Channel count (default: 2)
  --format <codec>      PCM format (default: f32le)
`);
        return 0;
    }
    let port = 9800;
    let host = '127.0.0.1';
    let presetName = null;
    const paramArgs = [];
    let sampleRate = 48000;
    let channels = 2;
    let formatCodec = 'f32le';
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--port') {
            if (i + 1 < argv.length)
                port = Number(argv[++i]);
        }
        else if (a === '--host') {
            if (i + 1 < argv.length)
                host = argv[++i];
        }
        else if (a === '--preset') {
            if (i + 1 < argv.length)
                presetName = argv[++i];
        }
        else if (a === '--param' || a === '-p') {
            if (i + 1 < argv.length)
                paramArgs.push(argv[++i]);
        }
        else if (a === '--sample-rate') {
            if (i + 1 < argv.length)
                sampleRate = Number(argv[++i]);
        }
        else if (a === '--channels') {
            if (i + 1 < argv.length)
                channels = Number(argv[++i]);
        }
        else if (a === '--format') {
            if (i + 1 < argv.length)
                formatCodec = argv[++i];
        }
    }
    if (presetName) {
        const params = parseParamArgs(paramArgs);
        try {
            setActivePreset(presetName, params);
            io.stdout(`Initial preset: ${presetName} ${JSON.stringify(params)}\n`);
        }
        catch (e) {
            io.stderr(`Failed to load preset "${presetName}": ${e.message}\n`);
            return 1;
        }
    }
    const app = await createBridge({
        port,
        host,
        inputFormat: { codec: formatCodec, sampleRate, channels },
        outputFormat: { codec: formatCodec, sampleRate, channels },
    });
    io.stdout(`OBS Bridge listening on http://${host}:${port}\n`);
    io.stdout(`WebSocket at ws://${host}:${port}/ws\n`);
    const cleanup = async () => {
        await app.close();
        process.exit(0);
    };
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
    return new Promise(() => { });
}
async function runPresetSubcommand(argv, io) {
    const presetName = argv[0];
    if (!presetName) {
        io.stderr('Error: preset name is required.\n');
        printHelp(io);
        return 1;
    }
    const paramArgs = [];
    let inputDevice = null;
    let outputDevice = null;
    let formatCodec = 'f32le';
    let sampleRate = 48000;
    let channels = 2;
    let gpuBackend;
    for (let i = 1; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--param' || a === '-p') {
            if (i + 1 < argv.length) {
                paramArgs.push(argv[++i]);
            }
        }
        else if (a === '--input-device' || a === '-i') {
            if (i + 1 < argv.length) {
                inputDevice = argv[++i];
            }
        }
        else if (a === '--output-device' || a === '-o') {
            if (i + 1 < argv.length) {
                outputDevice = argv[++i];
            }
        }
        else if (a === '--format') {
            if (i + 1 < argv.length) {
                formatCodec = argv[++i];
            }
        }
        else if (a === '--sample-rate') {
            if (i + 1 < argv.length) {
                sampleRate = Number(argv[++i]);
            }
        }
        else if (a === '--channels') {
            if (i + 1 < argv.length) {
                channels = Number(argv[++i]);
            }
        }
        else if (a === '--gpu') {
            if (i + 1 < argv.length) {
                const val = argv[++i];
                if (val !== 'cuda' && val !== 'vaapi' && val !== 'amf') {
                    io.stderr(`Error: unsupported GPU backend "${val}". Supported: cuda, vaapi, amf\n`);
                    return 1;
                }
                gpuBackend = val;
            }
        }
    }
    const spec = getPresetByName(presetName);
    if (!spec) {
        io.stderr(`Error: preset "${presetName}" not found. Available: ${presets.map(p => p.name).join(', ')}\n`);
        return 1;
    }
    const inputLabel = spec.domain === 'audio' ? '0:a' : '0:v';
    const params = parseParamArgs(paramArgs);
    const graph = applyPreset(spec, { input: inputLabel, params });
    const compiled = compileFilterGraph(graph, spec.paramSchemas(), gpuBackend ? { gpu: gpuBackend } : undefined);
    const pipeFmt = { codec: formatCodec, sampleRate, channels };
    const inputArgs = inputDevice ? buildDeviceInputArgs(inputDevice) : undefined;
    let outputArgs = undefined;
    if (outputDevice) {
        const platform = process.platform;
        if (platform === 'win32') {
            outputArgs = ['-f', 'dshow'];
        }
        else if (platform === 'darwin') {
            outputArgs = ['-f', 'avfoundation'];
        }
        else {
            outputArgs = ['-f', 'alsa'];
        }
    }
    let stderrBuf = '';
    const handle = createRealtimePipe({
        filter: compiled,
        outputLabel: 'out',
        inputFormat: pipeFmt,
        outputFormat: pipeFmt,
        inputArgs,
        outputArgs,
        onStderr: (line) => { stderrBuf += line; },
        gpu: gpuBackend ?? undefined,
    });
    const isPipeMode = !inputDevice && !outputDevice;
    if (isPipeMode) {
        process.stdin.pipe(handle.process.stdin);
        handle.process.stdout.pipe(process.stdout);
    }
    else {
        handle.process.stdout?.pipe(process.stdout);
    }
    let killed = false;
    const cleanup = () => {
        if (killed)
            return;
        killed = true;
        handle.kill();
        setTimeout(() => process.exit(0), 500);
    };
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
    process.on('SIGHUP', cleanup);
    if (isPipeMode) {
        process.stdin.on('error', cleanup);
        process.stdin.on('close', cleanup);
    }
    return new Promise((resolve) => {
        handle.process.on('close', (code) => {
            if (killed)
                return;
            if (code !== 0 && code !== null) {
                const tail = stderrBuf.slice(-500);
                io.stderr(`\nffmpeg exited with code ${code}. Stderr tail:\n${tail}\n`);
            }
            resolve(code ?? 0);
        });
        handle.process.on('error', (err) => {
            io.stderr(`ffmpeg process error: ${err.message}\n`);
            resolve(1);
        });
    });
}
//# sourceMappingURL=cli.js.map