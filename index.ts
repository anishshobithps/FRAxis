import { spawn } from "bun";
import { join } from "path";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const SIZE = 512;
const FPS = 25;
const DURATION = 2;
const FRAMES = FPS * DURATION;

const ROOT = process.cwd();

const PATHS = {
    assets: join(ROOT, "assets"),
    build: join(ROOT, ".build"),
    frames: join(ROOT, ".build/frames"),
    output: join(ROOT, "output"),
    logo: "logo.svg",
    palette: "palette.png"
} as const;

function timestamp() {
    const d = new Date();
    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0"),
        "_",
        String(d.getHours()).padStart(2, "0"),
        String(d.getMinutes()).padStart(2, "0"),
        String(d.getSeconds()).padStart(2, "0")
    ].join("");
}

async function rasterize(): Promise<Buffer> {
    return sharp(join(PATHS.assets, PATHS.logo))
        .resize(SIZE, SIZE, { fit: "contain", background: "black" })
        .flatten({ background: "black" })
        .png()
        .toBuffer();
}

async function glitchFrame(input: Buffer, frameIndex: number): Promise<Buffer> {
    const reuse = Math.random() < 0.25;
    if (reuse && frameIndex > 0) {
        return await sharp(join(PATHS.frames, `f_${frameIndex - 1}.png`)).toBuffer();
    }

    const shakeX = Math.floor(Math.random() * 5) - 2;
    const shakeY = Math.floor(Math.random() * 5) - 2;

    const rowNoise = Buffer.alloc(SIZE * SIZE * 3);

    for (let y = 0; y < SIZE; y++) {
        const flicker = Math.floor(Math.random() * 10);

        for (let x = 0; x < SIZE; x++) {
            const i = (y * SIZE + x) * 3;
            rowNoise[i] = flicker * 0.2;
            rowNoise[i + 1] = flicker * 0.6;
            rowNoise[i + 2] = flicker;
        }
    }

    const noise = await sharp(rowNoise, {
        raw: { width: SIZE, height: SIZE, channels: 3 }
    })
        .blur(0.35)
        .png()
        .toBuffer();

    const base = await sharp({
        create: {
            width: SIZE,
            height: SIZE,
            channels: 4,
            background: { r: 0, g: 8, b: 9, alpha: 1 }
        }
    })
        .composite([
            { input: noise, blend: "overlay" },
            { input, left: shakeX, top: shakeY }
        ])
        .png()
        .toBuffer();

    const doGlitch = Math.random() < 0.6;
    if (!doGlitch) return base;

    const overlays: sharp.OverlayOptions[] = [];
    const sliceCount = Math.floor(Math.random() * 3) + 1;

    for (let i = 0; i < sliceCount; i++) {
        const y = Math.floor(Math.random() * SIZE);
        const h = Math.min(Math.floor(Math.random() * 30) + 6, SIZE - y);
        const offset = (Math.random() > 0.5 ? 1 : -1) * (Math.floor(Math.random() * 25) + 5);

        const slice = await sharp(base)
            .extract({ left: 0, top: y, width: SIZE, height: h })
            .png()
            .toBuffer();

        overlays.push({
            input: slice,
            top: y,
            left: offset
        });
    }

    if (Math.random() < 0.2) {
        const y = Math.floor(Math.random() * SIZE);
        const h = Math.min(Math.floor(Math.random() * 10) + 3, SIZE - y);

        const slice = await sharp(base)
            .extract({ left: 0, top: y, width: SIZE, height: h })
            .png()
            .toBuffer();

        overlays.push({
            input: slice,
            top: y,
            left: Math.floor(Math.random() * 100) - 50
        });
    }

    return sharp(base)
        .composite(overlays)
        .png()
        .toBuffer();
}

async function generateFrames(base: Buffer) {
    await mkdir(PATHS.frames, { recursive: true });

    for (let i = 0; i < FRAMES; i++) {
        const frame = await glitchFrame(base, i);
        await Bun.write(join(PATHS.frames, `f_${i}.png`), frame);
    }
}

async function encodeGif(outputPath: string) {
    const palette = join(PATHS.assets, PATHS.palette);

    const ffmpeg = spawn([
        "ffmpeg",
        "-framerate", String(FPS),
        "-i", join(PATHS.frames, "f_%d.png"),
        "-i", palette,
        "-lavfi", "paletteuse=dither=bayer:bayer_scale=3",
        "-loop", "0",
        "-y",
        outputPath
    ], { stderr: "pipe" });

    const dec = new TextDecoder();
    for await (const chunk of ffmpeg.stderr) {
        process.stderr.write(dec.decode(chunk));
    }

    const code = await ffmpeg.exited;
    if (code !== 0) throw new Error("ffmpeg failed");
}

async function main() {
    await mkdir(PATHS.build, { recursive: true });
    await mkdir(PATHS.frames, { recursive: true });
    await mkdir(PATHS.output, { recursive: true });

    const base = await rasterize();
    await generateFrames(base);

    const outputFile = join(PATHS.output, `fraxis_${timestamp()}.gif`);
    await encodeGif(outputFile);
}

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
